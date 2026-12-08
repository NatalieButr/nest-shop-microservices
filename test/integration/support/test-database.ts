import { postgresOptions, ServiceDatabase } from '@app/common';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';

const env = (key: string) => process.env[key];

function adminDataSource() {
  return new DataSource({
    type: 'postgres',
    host: env('POSTGRES_HOST') ?? 'localhost',
    port: Number(env('POSTGRES_PORT') ?? 5432),
    username: env('POSTGRES_USER') ?? 'shop',
    password: env('POSTGRES_PASSWORD') ?? 'shop',
    database: 'postgres',
  });
}

export interface TestDatabase {
  dataSource: DataSource;
  drop(): Promise<void>;
}

/**
 * A fresh, uniquely named database with the service's migrations applied (not synchronize):
 * tests run against the same schema production gets.
 */
export async function createTestDatabase(db: ServiceDatabase): Promise<TestDatabase> {
  const name = `test_${db.defaultName}_${randomUUID().slice(0, 8)}`;
  const admin = await adminDataSource().initialize();
  await admin.query(`CREATE DATABASE "${name}"`);

  const dataSource = new DataSource({
    ...postgresOptions(env, db),
    database: name,
    migrationsRun: false,
  });
  await dataSource.initialize();
  await dataSource.runMigrations();

  return {
    dataSource,
    async drop() {
      await dataSource.destroy();
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.destroy();
    },
  };
}
