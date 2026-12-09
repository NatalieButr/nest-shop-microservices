import { ProductCategory } from '@app/common';
import { randomUUID } from 'crypto';
import { ORDERS_DATABASE } from '../../apps/orders/src/database/database';
import { CATALOG, LEGACY_SEED } from '../fixtures/catalog';
import { createTestDatabase, TestDatabase } from './support/test-database';

/** The last migration before the catalog work: everything after it belongs to this feature. */
const BEFORE_CATALOG = 'MakeOrderItemOrderRequired1796730985020';

const byPrice = <T extends { price: number }>(rows: T[]) =>
  [...rows].sort((a, b) => a.price - b.price);

/**
 * The catalog is reference data owned by migrations (specs/000-product, "Catalog"):
 * no app bootstrap seed, the same products in every environment.
 */
describe('orders catalog (migrations)', () => {
  let db: TestDatabase;

  const products = () =>
    db.dataSource.query<Record<string, unknown>[]>(
      'SELECT id, name, category, description, price FROM products ORDER BY price',
    );

  const lastMigration = async () =>
    (
      await db.dataSource.query<{ name: string }[]>(
        'SELECT name FROM migrations ORDER BY id DESC LIMIT 1',
      )
    )[0]?.name;

  beforeAll(async () => {
    db = await createTestDatabase(ORDERS_DATABASE);
  });

  afterAll(() => db.drop());

  it('creates exactly the catalog from the spec', async () => {
    expect(await products()).toEqual(byPrice(CATALOG));
  });

  /** Runs inserts in a transaction that is always rolled back, so the catalog stays untouched. */
  const insertAndRollBack = async (sql: string) => {
    const runner = db.dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      await runner.query(sql, [randomUUID()]);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  };

  it.each(Object.values(ProductCategory))('accepts the category %s', async (category) => {
    await expect(
      insertAndRollBack(
        `INSERT INTO products (id, name, category, description, price)
         VALUES ($1, 'Test product', '${category}', 'Test', 100)`,
      ),
    ).resolves.toBeUndefined();
  });

  it('rejects a category outside the list', async () => {
    await expect(
      insertAndRollBack(
        `INSERT INTO products (id, name, category, description, price)
         VALUES ($1, 'Mystery box', 'HARDWARE', 'Not a digital product', 100)`,
      ),
    ).rejects.toThrow(/invalid input value for enum|violates check constraint/);
  });

  it('requires a description', async () => {
    await expect(
      insertAndRollBack(
        `INSERT INTO products (id, name, category, price) VALUES ($1, 'No text', 'COURSE', 100)`,
      ),
    ).rejects.toThrow(/null value in column "description"/);
  });

  it('upgrades a dev database that still has the old seeded products', async () => {
    let last: string | undefined;
    while ((last = await lastMigration()) !== BEFORE_CATALOG) {
      if (!last) throw new Error(`${BEFORE_CATALOG} is not among the applied migrations`);
      await db.dataSource.undoLastMigration();
    }
    for (const { id, name, price } of LEGACY_SEED) {
      await db.dataSource.query('INSERT INTO products (id, name, price) VALUES ($1, $2, $3)', [
        id,
        name,
        price,
      ]);
    }

    await db.dataSource.runMigrations();

    expect(await products()).toEqual(byPrice(CATALOG));
  });
});
