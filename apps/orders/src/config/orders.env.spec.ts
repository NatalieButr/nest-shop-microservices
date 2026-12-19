import { DATABASE_REQUIRED, describeEnvSchema } from '@app/common/testing/env-schema';
import { OrdersEnv } from './orders.env';

describe('OrdersEnv', () => {
  describeEnvSchema(OrdersEnv, DATABASE_REQUIRED);
});
