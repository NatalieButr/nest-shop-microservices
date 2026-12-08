import { ServiceDatabase } from '@app/common';
import { NOTIFICATIONS_DATABASE } from '../../apps/notifications/src/database/database';
import { ORDERS_DATABASE } from '../../apps/orders/src/database/database';
import { PAYMENTS_DATABASE } from '../../apps/payments/src/database/database';
import { USERS_DATABASE } from '../../apps/users/src/database/database';
import { createTestDatabase, TestDatabase } from './support/test-database';

const SERVICES: [string, ServiceDatabase][] = [
  ['users', USERS_DATABASE],
  ['orders', ORDERS_DATABASE],
  ['payments', PAYMENTS_DATABASE],
  ['notifications', NOTIFICATIONS_DATABASE],
];

/** What `npm run migration -- <svc> check` would generate: the diff between entities and the DB. */
async function pendingSchemaChanges(db: TestDatabase): Promise<string[]> {
  const sql = await db.dataSource.driver.createSchemaBuilder().log();
  return sql.upQueries.map((query) => query.query);
}

describe.each(SERVICES)('%s migrations', (_name, serviceDatabase) => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(serviceDatabase);
  });

  afterAll(() => db.drop());

  it('produce exactly the schema the entities describe', async () => {
    expect(await pendingSchemaChanges(db)).toEqual([]);
  });

  it('can be reverted down to an empty schema and applied again', async () => {
    for (let i = 0; i < serviceDatabase.migrations.length; i++) {
      await db.dataSource.undoLastMigration();
    }
    await db.dataSource.runMigrations();

    expect(await pendingSchemaChanges(db)).toEqual([]);
  });
});
