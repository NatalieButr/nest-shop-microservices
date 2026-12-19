import { EnvDatabaseName, EnvPort, EnvPositiveInt, OutboxEnv } from '@app/common';

/** Checked at startup by ConfigModule (validateEnv). */
export class OrdersEnv extends OutboxEnv {
  @EnvPort()
  ORDERS_PORT?: number;

  @EnvDatabaseName()
  ORDERS_DB?: string;

  @EnvPositiveInt()
  ORDER_PAYMENT_TIMEOUT_MS?: number;

  @EnvPositiveInt()
  ORDER_TIMEOUT_CHECK_MS?: number;

  @EnvPositiveInt()
  ORDER_TIMEOUT_BATCH_SIZE?: number;
}
