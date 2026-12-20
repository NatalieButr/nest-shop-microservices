import { BaseEnv, EnvFlag, EnvJwtSecret, EnvPort, EnvPositiveInt, EnvUrl } from '@app/common';
import { IsOptional, IsString, Matches } from 'class-validator';

/** Checked at startup by ConfigModule (validateEnv). */
export class GatewayEnv extends BaseEnv {
  @EnvPort()
  GATEWAY_PORT?: number;

  @EnvJwtSecret()
  JWT_SECRET: string;

  @EnvPositiveInt()
  JWT_EXPIRES_IN_SECONDS?: number;

  @EnvPositiveInt()
  REFRESH_TOKEN_TTL_SECONDS?: number;

  @EnvFlag()
  SESSION_COOKIE_SECURE?: string;

  @IsOptional()
  @EnvUrl(['http', 'https'])
  USERS_SERVICE_URL?: string;

  @IsOptional()
  @EnvUrl(['http', 'https'])
  ORDERS_SERVICE_URL?: string;

  @IsOptional()
  @Matches(/^https?:\/\/[^\s,]+(\s*,\s*https?:\/\/[^\s,]+)*$/, {
    message: 'CORS_ORIGINS must be a comma-separated list of http(s) origins',
  })
  CORS_ORIGINS?: string;

  /** Express `trust proxy`: hops (1), true, or address names/ranges (`uniquelocal`). */
  @IsOptional()
  @IsString()
  TRUST_PROXY?: string;

  @EnvPositiveInt()
  AUTH_THROTTLE_LIMIT?: number;

  @EnvPositiveInt()
  AUTH_THROTTLE_TTL_MS?: number;

  /** Swagger UI at /api/docs; default: on, except NODE_ENV=production. */
  @EnvFlag()
  SWAGGER_ENABLED?: string;
}
