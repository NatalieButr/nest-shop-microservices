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

  it('retries the refund while the charge is in progress, then refunds it', async () => {
    let cancelDuringCharge: Promise<unknown> = Promise.resolve();
    const charge = gateway.charge.bind(gateway);
    jest.spyOn(gateway, 'charge').mockImplementationOnce(async (...args) => {
      cancelDuringCharge = service.refundCancelledOrder(cancelled()).then(
        () => 'refunded',
        (error: Error) => error.message,
      );
      return charge(...args);
    });

    await service.processOrder(created());
    expect(await cancelDuringCharge).toMatch(/in progress/);

    await service.refundCancelledOrder(cancelled()); // the retry
    expect((await payment()).status).toBe(PaymentStatus.REFUNDED);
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
