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

describe('money CHECK constraints', () => {
  let orders: TestDatabase;
  let payments: TestDatabase;

  beforeAll(async () => {
    [orders, payments] = await Promise.all([
      createTestDatabase(ORDERS_DATABASE),
      createTestDatabase(PAYMENTS_DATABASE),
    ]);
  });

  afterAll(() => Promise.all([orders.drop(), payments.drop()]));

  const violation = (db: TestDatabase, sql: string) =>
    db.dataSource.query(sql).then(
      () => 'accepted',
      (error: { driverError?: { code?: string; constraint?: string } }) =>
        `${error.driverError?.code} ${error.driverError?.constraint}`,
    );

  it('refuses a zero or negative total, quantity, price and payment amount (23514)', async () => {
    const user = '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f';

    expect(
      await violation(orders, `INSERT INTO orders (user_id, total_amount) VALUES ('${user}', 0)`),
    ).toBe('23514 chk_orders_total_amount_positive');
    const [{ id }] = await orders.dataSource.query<{ id: string }[]>(
      `INSERT INTO orders (user_id, total_amount) VALUES ('${user}', 100) RETURNING id`,
    );
    expect(
      await violation(
        orders,
        `INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ('${id}', '${user}', 0, 100)`,
      ),
    ).toBe('23514 chk_order_items_quantity_positive');
    expect(
      await violation(
        orders,
        `INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ('${id}', '${user}', 1, -1)`,
      ),
    ).toBe('23514 chk_order_items_unit_price_positive');
    expect(await violation(orders, `UPDATE products SET price = 0`)).toBe(
      '23514 chk_products_price_positive',
    );
    expect(
      await violation(
        payments,
        `INSERT INTO payments (order_id, user_id, amount, status) VALUES ('${id}', '${user}', 0, 'PROCESSING')`,
      ),
    ).toBe('23514 chk_payments_amount_positive');
  });
});
