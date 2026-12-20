import { ServiceDatabase } from '@app/common';
import { NOTIFICATIONS_DATABASE } from '../../apps/notifications/src/database/database';
import { ORDERS_DATABASE } from '../../apps/orders/src/database/database';
import { PAYMENTS_DATABASE } from '../../apps/payments/src/database/database';
import { USERS_DATABASE } from '../../apps/users/src/database/database';
import { OrderOutboxBySeq1797627243585 } from '../../apps/users/src/database/migrations/1797627243585-OrderOutboxBySeq';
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

describe('OrderOutboxBySeq migration', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(USERS_DATABASE);
  });

  afterAll(() => db.drop());

  it('numbers rows already in the outbox by created_at, and new rows after them', async () => {
    // Back to the state before OrderOutboxBySeq (later migrations first).
    const index = USERS_DATABASE.migrations.indexOf(OrderOutboxBySeq1797627243585);
    for (let i = USERS_DATABASE.migrations.length - 1; i >= index; i--) {
      await db.dataSource.undoLastMigration();
    }
    // Inserted newest first: the physical order is the opposite of created_at.
    for (const [id, minutesAgo] of [
      ['00000000-0000-4000-8000-000000000003', 1],
      ['00000000-0000-4000-8000-000000000002', 2],
      ['00000000-0000-4000-8000-000000000001', 3],
    ] as const) {
      await db.dataSource.query(
        `INSERT INTO outbox (id, event_name, payload, created_at)
         VALUES ($1, 'user.registered', '{}', now() - make_interval(mins => $2))`,
        [id, minutesAgo],
      );
    }

    await db.dataSource.runMigrations();
    await db.dataSource.query(
      `INSERT INTO outbox (id, event_name, payload) VALUES ('00000000-0000-4000-8000-000000000004', 'user.registered', '{}')`,
    );

    const rows = await db.dataSource.query<{ id: string }[]>(`SELECT id FROM outbox ORDER BY seq`);
    expect(rows.map((row) => row.id.slice(-1))).toEqual(['1', '2', '3', '4']);
  });
});
