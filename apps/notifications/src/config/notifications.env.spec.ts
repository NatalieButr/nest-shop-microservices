import { DATABASE_REQUIRED, describeEnvSchema } from '@app/common/testing/env-schema';
import { NotificationsEnv } from './notifications.env';

describe('NotificationsEnv', () => {
  describeEnvSchema(NotificationsEnv, DATABASE_REQUIRED);
});
