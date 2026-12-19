import {
  EVENTS,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OrderStatus,
  OutboxService,
  ProductCategory,
} from '@app/common';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { FindOperator, Repository } from 'typeorm';
import { FakeOutbox } from '@app/common/testing/fake-outbox';
import { Product } from '../products/product.entity';
import { ProductsService } from '../products/products.service';
import { Order } from './order.entity';
import { OrdersService, PAYMENT_TIMEOUT_REASON } from './orders.service';

const ALICE = 'a1a1a1a1-0000-4000-8000-000000000001';
const BOB = 'b2b2b2b2-0000-4000-8000-000000000002';

const CONF_PASS: Product = {
  id: '10000000-0000-4000-8000-000000000006',
  name: 'Frontend Live 2027 — online pass',
  category: ProductCategory.TICKET,
  description: 'Two days of talks, recordings included',
  price: 12900,
};
const COURSE: Product = {
  id: '10000000-0000-4000-8000-000000000003',
  name: 'Angular from Zero to Signals',
  category: ProductCategory.COURSE,
  description: 'Self-paced video course, 6 hours',
  price: 3900,
};
const UNKNOWN_PRODUCT = '99999999-9999-4999-8999-999999999999';

/**
 * Minimal in-memory stand-in for Repository<Order>: supports create/save/update and
 * find/findOne/findBy/findOneBy with equality or LessThan in `where`, `order` and `take`,
 * so any of those query styles works (also through tx.manager).
 */
class InMemoryOrders {
  rows: Order[] = [];

  create = jest.fn((data: Partial<Order>) => ({ ...data }) as Order);

  save = jest.fn(async (entity: Partial<Order>) => {
    const order = entity as Order;
    order.id ??= randomUUID();
    order.status ??= OrderStatus.PENDING; // DB column default
    order.cancelReason ??= null;
    order.createdAt ??= new Date();
    order.updatedAt = new Date();
    // Like TypeORM with cascade: saved items get generated ids.
    order.items?.forEach((item) => (item.id ??= randomUUID()));
    if (!this.rows.includes(order)) this.rows.push(order);
    return order;
  });

  findBy = jest.fn(async (where: Where) => this.rows.filter((row) => matches(row, where)));
  find = jest.fn(async (options: FindOptions = {}) =>
    sortRows(await this.findBy(options.where ?? {}), options.order).slice(0, options.take),
  );
  findOneBy = jest.fn(async (where: Where) => (await this.findBy(where))[0] ?? null);
  findOne = jest.fn(async (options: { where: Where }) => this.findOneBy(options.where));

  update = jest.fn(async (where: Where, changes: Partial<Order>) => {
    const rows = await this.findBy(where);
    rows.forEach((row) => Object.assign(row, changes));
    return { affected: rows.length, raw: [], generatedMaps: [] };
  });

  seed(overrides: Partial<Order>): Order {
    const order = {
      id: randomUUID(),
      userId: ALICE,
      status: OrderStatus.PENDING,
      totalAmount: 12900,
      cancelReason: null,
      items: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    };
    this.rows.push(order);
    return order;
  }
}

type Where = { [K in keyof Order]?: Order[K] | FindOperator<Order[K]> };
type FindOptions = { where?: Where; order?: Record<string, unknown>; take?: number };

const SORTABLE = ['createdAt', 'id'] as const;

/**
 * Like `order` in TypeORM's find(): keys in order, the next one breaks ties.
 * Only createdAt and id: anything else fails loudly instead of being ignored.
 */
function sortRows(rows: Order[], order: FindOptions['order']): Order[] {
  if (!order) return rows;
  const unknown = Object.keys(order).filter(
    (key) => !(SORTABLE as readonly string[]).includes(key),
  );
  if (unknown.length) throw new Error(`InMemoryOrders: order by ${unknown.join()}`);
  const keys = Object.entries(order).map(([key, dir]) => ({
    key: key as (typeof SORTABLE)[number],
    sign: String(dir).toUpperCase() === 'DESC' || dir === -1 ? -1 : 1,
  }));
  const value = (row: Order, key: (typeof SORTABLE)[number]) =>
    key === 'createdAt' ? row.createdAt.getTime() : row.id;
  return [...rows].sort((a, b) => {
    for (const { key, sign } of keys) {
      const [x, y] = [value(a, key), value(b, key)];
      if (x !== y) return x < y ? -sign : sign;
    }
    return 0;
  });
}

function matches(row: Order, where: Where): boolean {
  return Object.entries(where).every(([key, expected]) => {
    const actual = row[key as keyof Order];
    if (!(expected instanceof FindOperator)) return actual === expected;
    if (expected.type !== 'lessThan') {
      throw new Error(`InMemoryOrders: where ${key} ${expected.type} is not supported`);
    }
    const bound: unknown = expected.value;
    return actual instanceof Date && bound instanceof Date
      ? actual.getTime() < bound.getTime()
      : (actual as number) < (bound as number);
  });
}

describe('OrdersService', () => {
  let service: OrdersService;
  let orders: InMemoryOrders;
  let products: { findByIds: jest.Mock };
  let outbox: FakeOutbox;

  beforeEach(() => {
    orders = new InMemoryOrders();
    products = {
      findByIds: jest.fn(async (ids: string[]) =>
        [CONF_PASS, COURSE].filter((p) => ids.includes(p.id)),
      ),
    };
    outbox = new FakeOutbox().register(Order, orders);
    service = new OrdersService(
      orders as unknown as Repository<Order>,
      products as unknown as ProductsService,
      outbox as unknown as OutboxService,
    );
  });

  const createFor = (userId: string, items = [{ productId: CONF_PASS.id, quantity: 1 }]) =>
    service.create(userId, { items });

  describe('create', () => {
    it('saves a PENDING order owned by the user', async () => {
      const order = await createFor(ALICE);

      expect(orders.rows).toHaveLength(1);
      expect(order).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          userId: ALICE,
          status: OrderStatus.PENDING,
        }),
      );
    });

    it('takes unit prices from the catalog, not from the client', async () => {
      const order = await createFor(ALICE, [
        { productId: CONF_PASS.id, quantity: 1 },
        { productId: COURSE.id, quantity: 2 },
      ]);

      expect(order.items).toEqual(
        expect.arrayContaining([
          { productId: CONF_PASS.id, quantity: 1, unitPrice: 12900 },
          { productId: COURSE.id, quantity: 2, unitPrice: 3900 },
        ]),
      );
    });

    it('calculates totalAmount in cents as sum of unitPrice * quantity', async () => {
      const order = await createFor(ALICE, [
        { productId: CONF_PASS.id, quantity: 1 },
        { productId: COURSE.id, quantity: 3 },
      ]);

      expect(order.totalAmount).toBe(12900 + 3 * 3900);
      expect(orders.rows[0].totalAmount).toBe(12900 + 3 * 3900);
    });

    it('throws BadRequestException for an unknown product and saves nothing', async () => {
      await expect(
        createFor(ALICE, [
          { productId: CONF_PASS.id, quantity: 1 },
          { productId: UNKNOWN_PRODUCT, quantity: 1 },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(orders.save).not.toHaveBeenCalled();
      expect(outbox.stored).toEqual([]);
    });

    it('throws BadRequestException when the same product appears twice', async () => {
      await expect(
        createFor(ALICE, [
          { productId: CONF_PASS.id, quantity: 1 },
          { productId: CONF_PASS.id, quantity: 2 },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(orders.save).not.toHaveBeenCalled();
    });

    it('stores order.created in the outbox, matching the contract', async () => {
      const order = await createFor(ALICE, [{ productId: COURSE.id, quantity: 2 }]);

      expect(outbox.stored).toHaveLength(1);
      const [payload] = outbox.storedEvents(EVENTS.ORDER_CREATED) as OrderCreatedEvent[];
      expect(payload).toEqual({
        orderId: order.id,
        userId: ALICE,
        items: [{ productId: COURSE.id, quantity: 2, unitPrice: 3900 }],
        totalAmount: 7800,
        occurredAt: expect.any(String),
      });
      expect(new Date(payload.occurredAt).toISOString()).toBe(payload.occurredAt);
    });

    it('saves the order and the event in one transaction (through tx.manager)', async () => {
      await createFor(ALICE);

      expect(outbox.transaction).toHaveBeenCalledTimes(1);
      expect(outbox.writesOf(Order)).toHaveLength(1);
    });

    it('stores no event when saving the order fails', async () => {
      orders.save.mockRejectedValueOnce(new Error('db is down'));

      await expect(createFor(ALICE)).rejects.toThrow('db is down');
      expect(outbox.stored).toEqual([]);
    });

    it('rolls back the order when the event cannot be stored', async () => {
      outbox.failNextPublish();

      await expect(createFor(ALICE)).rejects.toThrow('outbox insert failed');
      expect(orders.rows).toEqual([]);
      expect(outbox.stored).toEqual([]);
    });
  });

  describe('findAllForUser', () => {
    it("returns only the user's own orders", async () => {
      await createFor(ALICE);
      await createFor(BOB);
      await createFor(ALICE);

      const result = await service.findAllForUser(ALICE);

      expect(result).toHaveLength(2);
      expect(result.every((order) => order.userId === ALICE)).toBe(true);
    });

    // 005 AC-1.1. Without ORDER BY, Postgres returns rows in no defined order.
    it('returns the newest orders first', async () => {
      const middle = orders.seed({ createdAt: new Date('2026-12-16T10:00:00.000Z') });
      const oldest = orders.seed({ createdAt: new Date('2026-12-15T10:00:00.000Z') });
      const newest = orders.seed({ createdAt: new Date('2026-12-17T10:00:00.000Z') });

      const result = await service.findAllForUser(ALICE);

      expect(result.map((order) => order.id)).toEqual([newest.id, middle.id, oldest.id]);
    });

    // Two orders in the same microsecond: the id decides, so the order is the same on every request.
    it('breaks ties on createdAt by id, so the order is stable', async () => {
      const at = new Date('2026-12-17T10:00:00.000Z');
      const low = orders.seed({ id: '10000000-0000-4000-8000-00000000000a', createdAt: at });
      const high = orders.seed({ id: 'f0000000-0000-4000-8000-00000000000b', createdAt: at });

      const result = await service.findAllForUser(ALICE);

      expect(result.map((order) => order.id)).toEqual([high.id, low.id]);
    });

    it('returns an empty list when the user has no orders', async () => {
      await expect(service.findAllForUser(ALICE)).resolves.toEqual([]);
    });
  });

  describe('findOneForUser', () => {
    it('returns the order when it belongs to the user', async () => {
      const created = await createFor(ALICE);

      const order = await service.findOneForUser(ALICE, created.id);

      expect(order).toEqual(expect.objectContaining({ id: created.id, userId: ALICE }));
    });

    it("throws NotFoundException for someone else's order", async () => {
      const bobsOrder = await createFor(BOB);

      await expect(service.findOneForUser(ALICE, bobsOrder.id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("gives the same error for a missing order and someone else's order", async () => {
      const bobsOrder = await createFor(BOB);

      const foreign = await service.findOneForUser(ALICE, bobsOrder.id).catch((e: Error) => e);
      const missing = await service.findOneForUser(ALICE, randomUUID()).catch((e: Error) => e);

      expect(foreign).toBeInstanceOf(NotFoundException);
      expect(missing).toBeInstanceOf(NotFoundException);
      expect((foreign as Error).message).toBe((missing as Error).message);
    });
  });

  describe('markPaid', () => {
    it('moves a PENDING order to PAID', async () => {
      const order = orders.seed({ status: OrderStatus.PENDING });

      await service.markPaid(order.id);

      expect(orders.rows[0].status).toBe(OrderStatus.PAID);
    });

    it('is a no-op for an already PAID order (duplicate event delivery)', async () => {
      const order = orders.seed({ status: OrderStatus.PAID });

      await expect(service.markPaid(order.id)).resolves.toBeUndefined();
      expect(orders.rows[0].status).toBe(OrderStatus.PAID);
    });

    it('does not resurrect a CANCELLED order', async () => {
      const order = orders.seed({ status: OrderStatus.CANCELLED, cancelReason: 'Card declined' });

      await expect(service.markPaid(order.id)).resolves.toBeUndefined();
      expect(orders.rows[0].status).toBe(OrderStatus.CANCELLED);
    });

    it('does not throw for an unknown order', async () => {
      await expect(service.markPaid(randomUUID())).resolves.toBeUndefined();
    });
  });

  describe('cancel', () => {
    it('moves a PENDING order to CANCELLED and stores the reason', async () => {
      const order = orders.seed({ status: OrderStatus.PENDING });

      await service.cancel(order.id, 'Card declined');

      expect(orders.rows[0].status).toBe(OrderStatus.CANCELLED);
      expect(orders.rows[0].cancelReason).toBe('Card declined');
    });

    it('does not cancel an already PAID order', async () => {
      const order = orders.seed({ status: OrderStatus.PAID });

      await expect(service.cancel(order.id, 'Card declined')).resolves.toBeUndefined();
      expect(orders.rows[0].status).toBe(OrderStatus.PAID);
      expect(orders.rows[0].cancelReason).toBeNull();
    });

    it('keeps the original reason when cancelled twice', async () => {
      const order = orders.seed({ status: OrderStatus.CANCELLED, cancelReason: 'Card declined' });

      await service.cancel(order.id, 'Another reason');

      expect(orders.rows[0].cancelReason).toBe('Card declined');
    });

    it('does not throw for an unknown order', async () => {
      await expect(service.cancel(randomUUID(), 'Card declined')).resolves.toBeUndefined();
    });
  });

  describe('cancelExpired', () => {
    const CUTOFF = new Date('2026-12-19T11:55:00.000Z');
    const minutes = (n: number) => new Date(CUTOFF.getTime() + n * 60_000);
    const cancelledEvents = () =>
      outbox.storedEvents(EVENTS.ORDER_CANCELLED) as OrderCancelledEvent[];

    it('cancels a PENDING order created before the cutoff, with the timeout reason', async () => {
      const expired = orders.seed({ createdAt: minutes(-10) });

      expect(await service.cancelExpired(CUTOFF, 100)).toBe(1);
      expect(expired).toMatchObject({
        status: OrderStatus.CANCELLED,
        cancelReason: PAYMENT_TIMEOUT_REASON,
      });
    });

    it('leaves orders created at or after the cutoff PENDING', async () => {
      const atCutoff = orders.seed({ createdAt: minutes(0) });
      const fresh = orders.seed({ createdAt: minutes(3) });

      expect(await service.cancelExpired(CUTOFF, 100)).toBe(0);
      expect([atCutoff.status, fresh.status]).toEqual([OrderStatus.PENDING, OrderStatus.PENDING]);
    });

    it('does not touch PAID or CANCELLED orders, however old they are', async () => {
      const paid = orders.seed({ createdAt: minutes(-60), status: OrderStatus.PAID });
      const declined = orders.seed({
        createdAt: minutes(-60),
        status: OrderStatus.CANCELLED,
        cancelReason: 'Card declined',
      });

      expect(await service.cancelExpired(CUTOFF, 100)).toBe(0);
      expect(paid.status).toBe(OrderStatus.PAID);
      expect(declined.cancelReason).toBe('Card declined');
      expect(cancelledEvents()).toEqual([]);
    });

    it('stores order.cancelled for every cancelled order, matching the contract', async () => {
      const alice = orders.seed({ userId: ALICE, createdAt: minutes(-20) });
      const bob = orders.seed({ userId: BOB, createdAt: minutes(-10) });

      await service.cancelExpired(CUTOFF, 100);

      expect(cancelledEvents()).toEqual([
        {
          orderId: alice.id,
          userId: ALICE,
          totalAmount: 12900,
          reason: PAYMENT_TIMEOUT_REASON,
          occurredAt: expect.any(String),
        },
        {
          orderId: bob.id,
          userId: BOB,
          totalAmount: 12900,
          reason: PAYMENT_TIMEOUT_REASON,
          occurredAt: expect.any(String),
        },
      ]);
      expect(new Date(cancelledEvents()[0].occurredAt).toISOString()).toBe(
        cancelledEvents()[0].occurredAt,
      );
    });

    it('cancels at most `limit` orders, the oldest first', async () => {
      const oldest = orders.seed({ createdAt: minutes(-30) });
      const older = orders.seed({ createdAt: minutes(-20) });
      const old = orders.seed({ createdAt: minutes(-10) });

      expect(await service.cancelExpired(CUTOFF, 2)).toBe(2);
      expect([oldest.status, older.status, old.status]).toEqual([
        OrderStatus.CANCELLED,
        OrderStatus.CANCELLED,
        OrderStatus.PENDING,
      ]);
    });

    it('leaves an order alone when its payment succeeds while the timeout runs', async () => {
      const racing = orders.seed({ createdAt: minutes(-10) });
      // payment.succeeded is handled right after the expired orders were read.
      const readRows = orders.findBy.getMockImplementation()!;
      orders.findBy.mockImplementationOnce(async (where) => {
        const rows = await readRows(where);
        rows.forEach((row) => (row.status = OrderStatus.PAID));
        return rows;
      });

      expect(await service.cancelExpired(CUTOFF, 100)).toBe(0);
      expect(racing).toMatchObject({ status: OrderStatus.PAID, cancelReason: null });
      expect(cancelledEvents()).toEqual([]);
    });

    it('writes the cancel through the transaction (tx.manager), together with its event', async () => {
      orders.seed({ createdAt: minutes(-10) });

      await service.cancelExpired(CUTOFF, 100);

      expect(outbox.writesOf(Order)).toEqual([
        expect.objectContaining({ status: OrderStatus.CANCELLED }),
      ]);
    });

    it('keeps the order PENDING when its event cannot be stored', async () => {
      const expired = orders.seed({ createdAt: minutes(-10) });
      outbox.failNextPublish();

      await expect(service.cancelExpired(CUTOFF, 100)).rejects.toThrow('outbox insert failed');
      expect(expired).toMatchObject({ status: OrderStatus.PENDING, cancelReason: null });
      expect(cancelledEvents()).toEqual([]);
    });

    it('returns 0 and stores nothing when no order has expired', async () => {
      expect(await service.cancelExpired(CUTOFF, 100)).toBe(0);
      expect(outbox.stored).toEqual([]);
    });
  });
});
