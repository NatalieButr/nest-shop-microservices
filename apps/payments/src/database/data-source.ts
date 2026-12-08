import { postgresOptions } from '@app/common';
import { DataSource } from 'typeorm';
import { PAYMENTS_DATABASE } from './database';

/** Used only by the TypeORM CLI (npm run migration:*). The app itself is configured in app.module.ts. */
export default new DataSource({
  ...postgresOptions((key) => process.env[key], PAYMENTS_DATABASE),
  migrationsRun: false,
});
