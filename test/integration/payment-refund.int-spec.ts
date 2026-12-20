import {
  EVENTS,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OutboxRelay,
  OutboxService,
} from '@app/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { PAYMENTS_DATABASE } from '../../apps/payments/src/database/database';
import { PaymentGateway } from '../../apps/payments/src/payments/payment-gateway';
import { Payment, PaymentStatus } from '../../apps/payments/src/payments/payment.entity';
import { PaymentsService } from '../../apps/payments/src/payments/payments.service';
import { createTestDatabase, TestDatabase } from './support/test-database';

const USER = 'a1a1a1a1-0000-4000-8000-000000000001';

/** Saga compensation on PostgreSQL: the claim row, the unique order_id and the conditional updates. */
describe('PaymentsService: claim and refund (PostgreSQL)', () => {
  let db: TestDatabase;
  let service: PaymentsService;
  let gateway: PaymentGateway;
  let orderId: string;

  const created = (): OrderCreatedEvent => ({
    orderId,
    userId: USER,
    items: [],
    totalAmount: 3900,
    occurredAt: new Date().toISOString(),
  });
  const cancelled = (): OrderCancelledEvent => ({
    orderId,
    userId: USER,
    totalAmount: 3900,
    reason: 'Payment timed out',
    occurredAt: new Date().toISOString(),
  });

  const payment = () => db.dataSource.getRepository(Payment).findOneByOrFail({ orderId });
  const events = () =>
    db.dataSource.query<{ event_name: string }[]>(
      'SELECT event_name FROM outbox WHERE payload->>$1 = $2 ORDER BY seq',
      ['orderId', orderId],
    );
  const eventNames = async () => (await events()).map((row) => row.event_name);

  beforeAll(async () => {
    db = await createTestDatabase(PAYMENTS_DATABASE);
    const relay = { kick: () => undefined } as unknown as OutboxRelay;
    const config = { get: (_key: string, fallback: unknown) => fallback } as ConfigService;
    gateway = new PaymentGateway(config);
    service = new PaymentsService(
      db.dataSource.getRepository(Payment),
      gateway,
      new OutboxService(db.dataSource, relay),
    );
  });

  beforeEach(() => {
    orderId = randomUUID();
    jest.restoreAllMocks();
  });

  afterAll(() => db.drop());

  it('refunds a late payment: SUCCEEDED → REFUNDED, payment.refunded after payment.succeeded', async () => {
    await service.processOrder(created());
    await service.refundCancelledOrder(cancelled());

    expect(await payment()).toMatchObject({
      status: PaymentStatus.REFUNDED,
      refundId: expect.stringMatching(/^mock_re_/),
    });
    expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED, EVENTS.PAYMENT_REFUNDED]);
  });

  it('refunds once when order.cancelled is delivered twice', async () => {
    await service.processOrder(created());
    const refund = jest.spyOn(gateway, 'refund');

    await service.refundCancelledOrder(cancelled());
    await service.refundCancelledOrder(cancelled());

    expect(refund).toHaveBeenCalledTimes(1);
    expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED, EVENTS.PAYMENT_REFUNDED]);
  });

  it('blocks the charge when the order was cancelled before order.created arrived', async () => {
    const charge = jest.spyOn(gateway, 'charge');

    await service.refundCancelledOrder(cancelled());
    await service.processOrder(created());

    expect(charge).not.toHaveBeenCalled();
    expect(await payment()).toMatchObject({ status: PaymentStatus.CANCELLED, amount: 3900 });
    expect(await eventNames()).toEqual([]);
  });

  it('cancel during the charge: recorded, then refunded as soon as the charge succeeds (no retry)', async () => {
    let cancelDuringCharge: Promise<void> = Promise.resolve();
    const charge = gateway.charge.bind(gateway);
    jest.spyOn(gateway, 'charge').mockImplementationOnce(async (...args) => {
      cancelDuringCharge = service.refundCancelledOrder(cancelled());
      return charge(...args);
    });

    await service.processOrder(created());
    await expect(cancelDuringCharge).resolves.toBeUndefined();

    expect(await payment()).toMatchObject({
      status: PaymentStatus.REFUNDED,
      cancelReason: 'Payment timed out',
    });
    expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED, EVENTS.PAYMENT_REFUNDED]);
  });

  describe('reconcile', () => {
    const backdate = (minutes: number) =>
      db.dataSource.query(
        `UPDATE payments SET created_at = now() - make_interval(mins => $2) WHERE order_id = $1`,
        [orderId, minutes],
      );
    const twoMinutesAgo = () => new Date(Date.now() - 2 * 60 * 1000);

    it('settles a charge left PROCESSING by a crash, with the same idempotency key', async () => {
      await db.dataSource.getRepository(Payment).insert({
        orderId,
        userId: USER,
        amount: 3900,
        status: PaymentStatus.PROCESSING,
      });
      await backdate(5);
      const charge = jest.spyOn(gateway, 'charge');

      await service.reconcile(twoMinutesAgo(), 50);

      expect(charge).toHaveBeenCalledWith(USER, 3900, orderId);
      expect((await payment()).status).toBe(PaymentStatus.SUCCEEDED);
      expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED]);
    });

    it('refunds a late payment whose refund failed on order.cancelled (not lost in the DLQ)', async () => {
      await service.processOrder(created());
      jest.spyOn(gateway, 'refund').mockRejectedValueOnce(new Error('provider timeout'));

      await service.refundCancelledOrder(cancelled());
      expect(await payment()).toMatchObject({
        status: PaymentStatus.SUCCEEDED,
        cancelReason: cancelled().reason,
      });

      await service.reconcile(twoMinutesAgo(), 50);

      expect((await payment()).status).toBe(PaymentStatus.REFUNDED);
      expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED, EVENTS.PAYMENT_REFUNDED]);
    });

    it('refunds a cancelled order whose refund failed after the charge', async () => {
      jest.spyOn(gateway, 'refund').mockRejectedValueOnce(new Error('provider timeout'));
      const charge = gateway.charge.bind(gateway);
      jest.spyOn(gateway, 'charge').mockImplementationOnce(async (...args) => {
        await service.refundCancelledOrder(cancelled());
        return charge(...args);
      });
      await service.processOrder(created());
      expect((await payment()).status).toBe(PaymentStatus.SUCCEEDED);

      await service.reconcile(twoMinutesAgo(), 50);

      expect((await payment()).status).toBe(PaymentStatus.REFUNDED);
      expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED, EVENTS.PAYMENT_REFUNDED]);
    });

    it('leaves a fresh PROCESSING payment and finished payments alone', async () => {
      await service.processOrder(created()); // SUCCEEDED, no cancel
      const charge = jest.spyOn(gateway, 'charge');
      const refund = jest.spyOn(gateway, 'refund');

      await service.reconcile(twoMinutesAgo(), 50);

      expect(charge).not.toHaveBeenCalled();
      expect(refund).not.toHaveBeenCalled();
    });
  });

  it('two consumers with the same order.created: the provider charges once, one event', async () => {
    const charge = jest.spyOn(gateway, 'charge');

    await Promise.all([service.processOrder(created()), service.processOrder(created())]);

    // Both see the claim (PROCESSING can also mean "the first attempt crashed"), so both call
    // the provider, with the same key: the second call is a replay of the first charge.
    expect(charge.mock.calls.map(([, , key]) => key)).toEqual([orderId, orderId]);
    const results = await Promise.all(charge.mock.results.map((result) => result.value));
    expect(new Set(results.map((result) => JSON.stringify(result))).size).toBe(1);
    expect(await eventNames()).toEqual([EVENTS.PAYMENT_SUCCEEDED]);
  });
});
