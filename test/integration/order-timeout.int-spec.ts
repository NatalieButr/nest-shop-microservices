import { EVENTS, OrderStatus, OutboxRelay, OutboxService } from '@app/common';
import { randomUUID } from 'crypto';
import { ORDERS_DATABASE } from '../../apps/orders/src/database/database';
import { Order } from '../../apps/orders/src/orders/order.entity';
import { OrdersService, PAYMENT_TIMEOUT_REASON } from '../../apps/orders/src/orders/orders.service';
import { ProductsService } from '../../apps/orders/src/products/products.service';
import { createTestDatabase, TestDatabase } from './support/test-database';

const USER = 'a1a1a1a1-0000-4000-8000-000000000001';

/** Saga timeout on PostgreSQL: LessThan on timestamptz, the conditional UPDATE and the outbox row. */
describe('OrdersService.cancelExpired (PostgreSQL)', () => {
  let db: TestDatabase;
  let service: OrdersService;
  const cutoff = new Date(Date.now() - 5 * 60 * 1000);

  async function order(status: OrderStatus, minutesAgo: number): Promise<string> {
    const id = randomUUID();
    await db.dataSource.query(
      `INSERT INTO orders (id, user_id, status, total_amount, created_at)
       VALUES ($1, $2, $3, 1000, now() - make_interval(mins => $4))`,
      [id, USER, status, minutesAgo],
    );
    return id;
  }

  const statusOf = async (id: string) =>
    (await db.dataSource.getRepository(Order).findOneByOrFail({ id })).status;

  const cancelledEvents = () =>
    db.dataSource.query<{ payload: { orderId: string; reason: string } }[]>(
      `SELECT payload FROM outbox WHERE event_name = $1 ORDER BY seq`,
      [EVENTS.ORDER_CANCELLED],
    );

  beforeAll(async () => {
    db = await createTestDatabase(ORDERS_DATABASE);
    const relay = { kick: () => undefined } as unknown as OutboxRelay;
    service = new OrdersService(
      db.dataSource.getRepository(Order),
      undefined as unknown as ProductsService,
      new OutboxService(db.dataSource, relay),
    );
  });

  beforeEach(() => db.dataSource.query('TRUNCATE orders, outbox CASCADE'));

  afterAll(() => db.drop());

  it('cancels only PENDING orders older than the cutoff and stores order.cancelled for each', async () => {
    const expired = await order(OrderStatus.PENDING, 10);
    const fresh = await order(OrderStatus.PENDING, 1);
    const paid = await order(OrderStatus.PAID, 60);

    expect(await service.cancelExpired(cutoff, 100)).toBe(1);

    expect(await statusOf(expired)).toBe(OrderStatus.CANCELLED);
    expect(await statusOf(fresh)).toBe(OrderStatus.PENDING);
    expect(await statusOf(paid)).toBe(OrderStatus.PAID);
    expect(await cancelledEvents()).toEqual([
      { payload: expect.objectContaining({ orderId: expired, reason: PAYMENT_TIMEOUT_REASON }) },
    ]);
  });

  it('is safe to run twice (second replica, next tick): nothing cancelled, no extra event', async () => {
    await order(OrderStatus.PENDING, 10);

    await service.cancelExpired(cutoff, 100);
    expect(await service.cancelExpired(cutoff, 100)).toBe(0);

    expect(await cancelledEvents()).toHaveLength(1);
  });

  it('does not cancel an order paid between the read and the update', async () => {
    const racing = await order(OrderStatus.PENDING, 10);
    const repository = db.dataSource.getRepository(Order);
    const find = repository.find.bind(repository);
    jest.spyOn(repository, 'find').mockImplementationOnce(async (options) => {
      const rows = await find(options);
      await service.markPaid(racing, randomUUID()); // payment.succeeded handled right now
      return rows;
    });

    expect(await service.cancelExpired(cutoff, 100)).toBe(0);
    expect(await statusOf(racing)).toBe(OrderStatus.PAID);
    expect(await cancelledEvents()).toEqual([]);
  });
});
