import { VALID_JWT_SECRET, describeEnvSchema } from '@app/common/testing/env-schema';
import { GatewayEnv } from './gateway.env';

describe('GatewayEnv', () => {
  describeEnvSchema(GatewayEnv, { JWT_SECRET: VALID_JWT_SECRET });
});
