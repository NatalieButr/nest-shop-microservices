import {
  DATABASE_REQUIRED,
  VALID_JWT_SECRET,
  describeEnvSchema,
} from '@app/common/testing/env-schema';
import { UsersEnv } from './users.env';

describe('UsersEnv', () => {
  describeEnvSchema(UsersEnv, { ...DATABASE_REQUIRED, JWT_SECRET: VALID_JWT_SECRET });
});
