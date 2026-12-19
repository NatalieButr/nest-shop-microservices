import { DatabaseEnv, EnvDatabaseName, EnvPort } from '@app/common';
import { IsOptional, IsString } from 'class-validator';

/** Checked at startup by ConfigModule (validateEnv). Empty MAIL_HOST/MAIL_USER = dry-run logging. */
export class NotificationsEnv extends DatabaseEnv {
  @EnvPort()
  NOTIFICATIONS_PORT?: number;

  @EnvDatabaseName()
  NOTIFICATIONS_DB?: string;

  @IsOptional()
  @IsString()
  MAIL_HOST?: string;

  @EnvPort()
  MAIL_PORT?: number;

  @IsOptional()
  @IsString()
  MAIL_USER?: string;

  @IsOptional()
  @IsString()
  MAIL_PASS?: string;

  @IsOptional()
  @IsString()
  MAIL_FROM?: string;
}
