import { EnvDatabaseName, EnvNonNegativeInt, EnvPort, OutboxEnv } from '@app/common';

/** Checked at startup by ConfigModule (validateEnv). */
export class PaymentsEnv extends OutboxEnv {
  @EnvPort()
  PAYMENTS_PORT?: number;

  @EnvDatabaseName()
  PAYMENTS_DB?: string;

  @EnvNonNegativeInt()
  PAYMENT_DECLINE_ABOVE_CENTS?: number;
}
