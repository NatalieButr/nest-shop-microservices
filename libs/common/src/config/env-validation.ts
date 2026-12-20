import { applyDecorators } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsIP,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  registerDecorator,
  ValidationError,
  validateSync,
} from 'class-validator';

type EnvSchema = new () => object;

/**
 * ConfigModule `validate` hook: checks the environment against `schema` at startup and stops the
 * app with every problem listed, instead of failing later on the first request that reads a bad value.
 *
 * - An empty value (`KEY=`) counts as unset: the code falls back to its default, as before.
 * - The config is returned unchanged: the app keeps reading strings (`'false'`, `'3000'`), so
 *   adding validation changes no behaviour. Values are never printed (secrets).
 */
export function validateEnv(schema: EnvSchema) {
  return (config: Record<string, unknown>): Record<string, unknown> => {
    const present = Object.fromEntries(Object.entries(config).filter(([, value]) => value !== ''));
    const instance = plainToInstance(schema, present, { enableImplicitConversion: true });
    const problems = validateSync(instance).flatMap(describe);

    if (problems.length > 0) {
      throw new Error(`Invalid environment:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    }
    return config;
  };
}

function describe(error: ValidationError): string[] {
  return Object.values(error.constraints ?? {});
}

const ENV_FLAG = ['true', 'false'];

/** `true` or `false`; the code reads these as strings (`!== 'false'`). */
export const EnvFlag = () => applyDecorators(IsOptional(), IsIn(ENV_FLAG));

export const EnvPort = () => applyDecorators(IsOptional(), IsInt(), Min(1), Max(65535));

export const EnvPositiveInt = () => applyDecorators(IsOptional(), IsInt(), Min(1));

export const EnvNonNegativeInt = () => applyDecorators(IsOptional(), IsInt(), Min(0));

/** Docker service names (`http://users:3001`, `amqp://rabbitmq`) have no TLD. */
export const EnvUrl = (protocols: string[]) =>
  IsUrl({ protocols, require_protocol: true, require_tld: false });

export const EnvDatabaseName = () => applyDecorators(IsOptional(), Matches(/^[a-z_][a-z0-9_]*$/));

export const JWT_SECRET_PLACEHOLDER = 'change-me-to-a-long-random-string';

/** The shared JWT secret: long enough to resist brute force, never the example value in production. */
export const EnvJwtSecret = () =>
  applyDecorators(
    IsString(),
    MinLength(32, { message: 'JWT_SECRET must be at least 32 characters' }),
    NotPlaceholderInProduction(),
  );

function NotPlaceholderInProduction(): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'notPlaceholderInProduction',
      target: target.constructor,
      propertyName: propertyName as string,
      validator: {
        validate: (value, args) =>
          (args?.object as { NODE_ENV?: string }).NODE_ENV !== 'production' ||
          value !== JWT_SECRET_PLACEHOLDER,
        defaultMessage: (args) =>
          `${args?.property} still has the value from .env.example (not allowed in production)`,
      },
    });
}

/** Every service. */
export class BaseEnv {
  @IsOptional()
  @IsIn(['development', 'production', 'test'])
  NODE_ENV?: string;

  @IsOptional()
  @IsIn(['text', 'json'])
  LOG_FORMAT?: string;

  /** Listen address; unset = 127.0.0.1. */
  @IsOptional()
  @IsIP()
  LISTEN_ADDRESS?: string;
}

/** Services connected to RabbitMQ (publishers via the outbox, consumers via the retry policy). */
export class MessagingEnv extends BaseEnv {
  @EnvUrl(['amqp', 'amqps'])
  RABBITMQ_URL: string;

  @EnvNonNegativeInt()
  EVENT_MAX_RETRIES?: number;

  @EnvPositiveInt()
  EVENT_RETRY_DELAY_MS?: number;

  @EnvPositiveInt()
  DLQ_CHECK_MS?: number;
}

/** Services with their own PostgreSQL database (all of them also use RabbitMQ). */
export class DatabaseEnv extends MessagingEnv {
  @IsOptional()
  @IsString()
  POSTGRES_HOST?: string;

  @EnvPort()
  POSTGRES_PORT?: number;

  @IsString()
  POSTGRES_USER: string;

  @IsString()
  POSTGRES_PASSWORD: string;

  @EnvFlag()
  DB_MIGRATIONS_RUN?: string;
}

/** Services that publish events through the transactional outbox. */
export class OutboxEnv extends DatabaseEnv {
  @EnvPositiveInt()
  OUTBOX_POLL_MS?: number;

  @EnvPositiveInt()
  OUTBOX_BATCH_SIZE?: number;

  @EnvPositiveInt()
  OUTBOX_RETENTION_DAYS?: number;

  @EnvPositiveInt()
  OUTBOX_CLEANUP_MS?: number;

  @EnvPositiveInt()
  OUTBOX_CLEANUP_BATCH_SIZE?: number;
}
