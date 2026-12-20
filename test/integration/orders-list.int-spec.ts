import { OrderStatus, OutboxService } from '@app/common';
import { randomUUID } from 'crypto';
import { ORDERS_DATABASE } from '../../apps/orders/src/database/database';
import { Order } from '../../apps/orders/src/orders/order.entity';
import { OrdersService } from '../../apps/orders/src/orders/orders.service';
import { ProductsService } from '../../apps/orders/src/products/products.service';
import { createTestDatabase, TestDatabase } from './support/test-database';

const ALICE = '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f';
const BOB = '9e8d7c6b-5a49-4382-a716-151413121110';

/** GET /orders: keyset pagination on a real PostgreSQL (row comparison, microsecond timestamps). */
describe('OrdersService.findAllForUser (PostgreSQL)', () => {
  let db: TestDatabase;
  let service: OrdersService;

  /** Inserts an order with an exact created_at (microseconds kept: it's a Postgres literal). */
  const insert = async (userId: string, createdAt: string, id: string = randomUUID()) => {
    await db.dataSource.query(
      `INSERT INTO orders (id, user_id, status, total_amount, created_at)
       VALUES ($1, $2, $3, 100, $4::timestamptz)`,
      [id, userId, OrderStatus.PENDING, createdAt],
    );
    return id;
  };
  const allPages = async (userId: string, limit: number) => {
    const pages: string[][] = [];
    let cursor: string | undefined;
    do {
      const page = await service.findAllForUser(userId, { limit, cursor });
      pages.push(page.items.map((order) => order.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return pages;
  };

  beforeAll(async () => {
    db = await createTestDatabase(ORDERS_DATABASE);
    service = new OrdersService(
      db.dataSource.getRepository(Order),
      {} as ProductsService,
      {} as OutboxService,
    );
  });

  beforeEach(() => db.dataSource.query('TRUNCATE orders CASCADE'));

  afterAll(() => db.drop());

  it("returns only the user's own orders, newest first, with their items", async () => {
    const older = await insert(ALICE, '2026-12-15 10:00:00+00');
    await insert(BOB, '2026-12-16 10:00:00+00');
    const newer = await insert(ALICE, '2026-12-17 10:00:00+00');
    await db.dataSource.query(
      `INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, 1, 100)`,
      [newer, randomUUID()],
    );

    const page = await service.findAllForUser(ALICE);

    expect(page.items.map((order) => order.id)).toEqual([newer, older]);
    expect(page.items[0].items).toHaveLength(1);
    expect(page.nextCursor).toBeNull();
  });

  it('walks all pages without gaps or repeats, ties on created_at broken by id', async () => {
    const sameMoment = '2026-12-17 10:00:00.123456+00';
    const expected = [
      await insert(ALICE, '2026-12-18 10:00:00+00'),
      await insert(ALICE, sameMoment, 'f0000000-0000-4000-8000-000000000003'),
      await insert(ALICE, sameMoment, 'a0000000-0000-4000-8000-000000000002'),
      await insert(ALICE, sameMoment, '10000000-0000-4000-8000-000000000001'),
      await insert(ALICE, '2026-12-16 10:00:00+00'),
    ];

    const pages = await allPages(ALICE, 2);

    expect(pages).toEqual([expected.slice(0, 2), expected.slice(2, 4), expected.slice(4)]);
  });

  it('keeps microseconds: two orders 1 µs apart on a page boundary are both returned', async () => {
    const later = await insert(ALICE, '2026-12-17 10:00:00.000002+00');
    const earlier = await insert(ALICE, '2026-12-17 10:00:00.000001+00');

    expect(await allPages(ALICE, 1)).toEqual([[later], [earlier]]);
  });

  it('a new order placed while paging does not shift the next page', async () => {
    const ids = [
      await insert(ALICE, '2026-12-17 12:00:00+00'),
      await insert(ALICE, '2026-12-17 11:00:00+00'),
      await insert(ALICE, '2026-12-17 10:00:00+00'),
    ];
    const first = await service.findAllForUser(ALICE, { limit: 2 });

    await insert(ALICE, '2026-12-18 10:00:00+00');
    const second = await service.findAllForUser(ALICE, { limit: 2, cursor: first.nextCursor! });

    expect(second.items.map((order) => order.id)).toEqual([ids[2]]);
    expect(second.nextCursor).toBeNull();
  });

  it("someone else's order as a cursor gives an empty page, not their data", async () => {
    await insert(ALICE, '2026-12-17 10:00:00+00');
    const bobs = await insert(BOB, '2026-12-18 10:00:00+00');

    await expect(service.findAllForUser(ALICE, { cursor: bobs })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it('defaults to 20 per page', async () => {
    for (let i = 0; i < 21; i++) {
      await insert(ALICE, `2026-12-17 10:00:${String(i).padStart(2, '0')}+00`);
    }

    const page = await service.findAllForUser(ALICE);

    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).toBe(page.items[19].id);
  });
});
