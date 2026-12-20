import { EnvDatabaseName, EnvJwtSecret, EnvPort, EnvPositiveInt, OutboxEnv } from '@app/common';

/** Checked at startup by ConfigModule (validateEnv). */
export class UsersEnv extends OutboxEnv {
  @EnvPort()
  USERS_PORT?: number;

  @EnvDatabaseName()
  USERS_DB?: string;

  @EnvJwtSecret()
  JWT_SECRET: string;

  @EnvPositiveInt()
  JWT_EXPIRES_IN_SECONDS?: number;

  @EnvPositiveInt()
  REFRESH_TOKEN_TTL_SECONDS?: number;

  @EnvPositiveInt()
  REFRESH_TOKEN_CLEANUP_MS?: number;

  @EnvPositiveInt()
  REFRESH_TOKEN_CLEANUP_BATCH_SIZE?: number;
}
