import {
  EnvDatabaseName,
  EnvNonNegativeInt,
  EnvPort,
  EnvPositiveInt,
  OutboxEnv,
} from '@app/common';

/** Checked at startup by ConfigModule (validateEnv). */
export class PaymentsEnv extends OutboxEnv {
  @EnvPort()
  PAYMENTS_PORT?: number;

  @EnvDatabaseName()
  PAYMENTS_DB?: string;

  @EnvNonNegativeInt()
  PAYMENT_DECLINE_ABOVE_CENTS?: number;

  @EnvPositiveInt()
  PAYMENT_RECONCILE_MS?: number;

  @EnvPositiveInt()
  PAYMENT_STALE_AFTER_MS?: number;

  @EnvPositiveInt()
  PAYMENT_RECONCILE_BATCH_SIZE?: number;
}
