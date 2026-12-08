import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { postgresOptions, ServiceDatabase } from './postgres-options';

export const MIGRATE_FLAG = '--migrate';

/**
 * Applies pending migrations and returns, without starting the app.
 * Used as a separate deploy step (`node main.js --migrate`) so that replicas started with
 * DB_MIGRATIONS_RUN=false never migrate concurrently.
 */
export async function runMigrations(db: ServiceDatabase): Promise<void> {
  const logger = new Logger('Migrations');
  const dataSource = new DataSource({
    ...postgresOptions((key) => process.env[key], db),
    migrationsRun: false,
  });

  await dataSource.initialize();
  try {
    const applied = await dataSource.runMigrations();
    logger.log(
      applied.length
        ? `Applied: ${applied.map((m) => m.name).join(', ')}`
        : 'Database is up to date',
    );
  } finally {
    await dataSource.destroy();
  }
}
