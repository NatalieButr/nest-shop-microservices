import {
  DatabaseEnv,
  EnvJwtSecret,
  EnvPositiveInt,
  JWT_SECRET_PLACEHOLDER,
  validateEnv,
} from './env-validation';
import { DATABASE_REQUIRED, VALID_JWT_SECRET } from '../testing/env-schema';

class SecretEnv {
  @EnvJwtSecret()
  JWT_SECRET: string;

  NODE_ENV?: string;
}

class IntervalEnv {
  @EnvPositiveInt()
  INTERVAL_MS?: number;
}

describe('validateEnv', () => {
  it('returns the config unchanged: values stay strings, as the code reads them', () => {
    const config = { ...DATABASE_REQUIRED, DB_MIGRATIONS_RUN: 'false', POSTGRES_PORT: '5433' };

    expect(validateEnv(DatabaseEnv)(config)).toBe(config);
    expect(config.DB_MIGRATIONS_RUN).toBe('false');
  });

  it('lists every problem at once, not only the first one', () => {
    const run = () =>
      validateEnv(DatabaseEnv)({ RABBITMQ_URL: 'localhost', POSTGRES_PORT: '99999' });

    expect(run).toThrow(/Invalid environment/);
    expect(run).toThrow(/RABBITMQ_URL/);
    expect(run).toThrow(/POSTGRES_PORT/);
    expect(run).toThrow(/POSTGRES_USER/);
    expect(run).toThrow(/POSTGRES_PASSWORD/);
  });

  it('treats an empty value as unset (KEY= in .env falls back to the default)', () => {
    expect(() => validateEnv(IntervalEnv)({ INTERVAL_MS: '' })).not.toThrow();
  });

  it.each(['abc', '0', '-5', '1.5'])('rejects %p as a positive integer', (value) => {
    expect(() => validateEnv(IntervalEnv)({ INTERVAL_MS: value })).toThrow('INTERVAL_MS');
  });

  it.each(['yes', '1', 'False'])('rejects %p as a flag (only true or false)', (value) => {
    expect(() =>
      validateEnv(DatabaseEnv)({ ...DATABASE_REQUIRED, DB_MIGRATIONS_RUN: value }),
    ).toThrow('DB_MIGRATIONS_RUN');
  });

  it('accepts Docker service names in URLs (no TLD)', () => {
    expect(() =>
      validateEnv(DatabaseEnv)({
        ...DATABASE_REQUIRED,
        RABBITMQ_URL: 'amqp://shop:shop@rabbitmq:5672',
      }),
    ).not.toThrow();
  });

  describe('JWT_SECRET', () => {
    it('must be at least 32 characters', () => {
      expect(() => validateEnv(SecretEnv)({ JWT_SECRET: 'short' })).toThrow(/at least 32/);
      expect(() => validateEnv(SecretEnv)({ JWT_SECRET: VALID_JWT_SECRET })).not.toThrow();
    });

    it('may keep the .env.example value in development, never in production', () => {
      expect(() =>
        validateEnv(SecretEnv)({ JWT_SECRET: JWT_SECRET_PLACEHOLDER, NODE_ENV: 'development' }),
      ).not.toThrow();
      expect(() =>
        validateEnv(SecretEnv)({ JWT_SECRET: JWT_SECRET_PLACEHOLDER, NODE_ENV: 'production' }),
      ).toThrow(/\.env\.example/);
    });

    it('never prints the secret itself', () => {
      expect(() => validateEnv(SecretEnv)({ JWT_SECRET: 'tiny-secret' })).toThrow(
        expect.objectContaining({ message: expect.not.stringContaining('tiny-secret') }),
      );
    });
  });
});
