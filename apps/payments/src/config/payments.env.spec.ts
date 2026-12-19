import { DATABASE_REQUIRED, describeEnvSchema } from '@app/common/testing/env-schema';
import { PaymentsEnv } from './payments.env';

describe('PaymentsEnv', () => {
  describeEnvSchema(PaymentsEnv, DATABASE_REQUIRED);
});
