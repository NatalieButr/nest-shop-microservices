import {
  EVENTS,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OutboxService,
  PaymentFailedEvent,
  PaymentRefundedEvent,
  PaymentSucceededEvent,
} from '@app/common';
import { FakeOutbox } from '@app/common/testing/fake-outbox';
import { randomUUID } from 'crypto';
import { FindOperator, Repository } from 'typeorm';
import { ChargeResult, PaymentGateway, RefundResult } from './payment-gateway';
import { Payment, PaymentStatus } from './payment.entity';
import { PaymentsService } from './payments.service';

const ORDER_CREATED: OrderCreatedEvent = {
  orderId: 'c3c3c3c3-0000-4000-8000-000000000003',
  userId: 'a1a1a1a1-0000-4000-8000-000000000001',
  items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 2, unitPrice: 4950 }],
  totalAmount: 9900,
  occurredAt: '2026-12-07T10:00:00.000Z',
};

const ORDER_CANCELLED: OrderCancelledEvent = {
  orderId: ORDER_CREATED.orderId,
  userId: ORDER_CREATED.userId,
  totalAmount: 9900,
  reason: 'Payment timed out',
  occurredAt: '2026-12-07T10:05:00.000Z',
};

const duplicateKey = () =>
  Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });

class InMemoryPayments {
  rows: Payment[] = [];

  create = jest.fn((data: Partial<Payment>) => ({ ...data }) as Payment);

  save = jest.fn(async (entity: Partial<Payment>) => {
    const payment = entity as Payment;
    payment.id ??= randomUUID();
    payment.transactionId ??= null;
    payment.failureReason ??= null;
    payment.createdAt ??= new Date();
    // Like the unique index on order_id.
    if (this.rows.some((row) => row !== payment && row.orderId === payment.orderId)) {
      throw duplicateKey();
    }
    if (!this.rows.includes(payment)) this.rows.push(payment);
    return payment;
  });

  /** Like INSERT: column defaults, and the unique index on order_id. */
  insert = jest.fn(async (data: Partial<Payment>) => {
    if (this.rows.some((row) => row.orderId === data.orderId)) throw duplicateKey();
    this.rows.push({
      id: randomUUID(),
      transactionId: null,
      failureReason: null,
      refundId: null,
      cancelReason: null,
      createdAt: new Date(),
      ...data,
    } as Payment);
    return { identifiers: [], generatedMaps: [], raw: [] };
  });

  update = jest.fn(async (where: Where, changes: Partial<Payment>) => {
    const rows = this.rows.filter((row) => matches(row, where));
    rows.forEach((row) => Object.assign(row, changes));
    return { affected: rows.length, raw: [], generatedMaps: [] };
  });

  find = jest.fn(async (options: { where: Where; take?: number } = { where: {} }) =>
    this.rows
      .filter((row) => matches(row, options.where))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, options.take),
  );

  findOneBy = jest.fn(async (where: Where) => this.rows.find((row) => matches(row, where)) ?? null);
  findOne = jest.fn(async (options: { where: Partial<Payment> }) => this.findOneBy(options.where));
  existsBy = jest.fn(async (where: Partial<Payment>) =>
    this.rows.some((row) => matches(row, where)),
  );

  seed(overrides: Partial<Payment>): Payment {
    const payment = {
      id: randomUUID(),
      orderId: ORDER_CREATED.orderId,
      userId: ORDER_CREATED.userId,
      amount: ORDER_CREATED.totalAmount,
      status: PaymentStatus.SUCCEEDED,
      transactionId: 'mock_tx_first',
      failureReason: null,
      refundId: null,
      cancelReason: null,
      createdAt: new Date(),
      ...overrides,
    };
    this.rows.push(payment);
    return payment;
  }
}

type Where = { [K in keyof Payment]?: Payment[K] | FindOperator<unknown> };

function matches(row: Payment, where: Where): boolean {
  return Object.entries(where).every(([key, expected]) => {
    const actual = row[key as keyof Payment];
    if (!(expected instanceof FindOperator)) return actual === expected;
    if (expected.type === 'lessThan') return (actual as Date) < (expected.value as Date);
    if (expected.type === 'isNull') return actual == null;
    if (expected.type === 'not' && expected.child?.type === 'isNull') return actual != null;
    throw new Error(`InMemoryPayments: unsupported operator ${expected.type}`);
  });
}

describe('PaymentsService', () => {
  let service: PaymentsService;
  let payments: InMemoryPayments;
  let gateway: {
    charge: jest.Mock<Promise<ChargeResult>, [string, number, string]>;
    refund: jest.Mock<Promise<RefundResult>, [string, number, string]>;
  };
  let outbox: FakeOutbox;

  beforeEach(() => {
    payments = new InMemoryPayments();
    gateway = {
      charge: jest.fn().mockResolvedValue({ success: true, transactionId: 'mock_tx_1' }),
      refund: jest.fn().mockResolvedValue({ refundId: 'mock_re_1' }),
    };
    outbox = new FakeOutbox().register(Payment, payments);
    service = new PaymentsService(
      payments as unknown as Repository<Payment>,
      gateway as unknown as PaymentGateway,
      outbox as unknown as OutboxService,
    );
  });

  const decline = () =>
    gateway.charge.mockResolvedValue({ success: false, reason: 'Card declined' });

  it("charges the order's totalAmount for its user", async () => {
    await service.processOrder(ORDER_CREATED);

    expect(gateway.charge).toHaveBeenCalledWith(ORDER_CREATED.userId, 9900, expect.any(String));
  });

  describe('when the charge succeeds', () => {
    it('saves a SUCCEEDED payment with the transaction id', async () => {
      await service.processOrder(ORDER_CREATED);

      expect(payments.rows).toHaveLength(1);
      expect(payments.rows[0]).toEqual(
        expect.objectContaining({
          orderId: ORDER_CREATED.orderId,
          userId: ORDER_CREATED.userId,
          amount: 9900,
          status: PaymentStatus.SUCCEEDED,
          transactionId: 'mock_tx_1',
          failureReason: null,
        }),
      );
    });

    it('stores payment.succeeded in the outbox, matching the contract', async () => {
      await service.processOrder(ORDER_CREATED);

      expect(outbox.stored).toHaveLength(1);
      const [payload] = outbox.storedEvents(EVENTS.PAYMENT_SUCCEEDED) as PaymentSucceededEvent[];
      expect(payload).toEqual({
        paymentId: payments.rows[0].id,
        orderId: ORDER_CREATED.orderId,
        userId: ORDER_CREATED.userId,
        amount: 9900,
        occurredAt: expect.any(String),
      });
      expect(new Date(payload.occurredAt).toISOString()).toBe(payload.occurredAt);
    });
  });

  describe('when the charge is declined', () => {
    it('saves a FAILED payment with the reason', async () => {
      decline();

      await service.processOrder(ORDER_CREATED);

      expect(payments.rows).toHaveLength(1);
      expect(payments.rows[0]).toEqual(
        expect.objectContaining({
          orderId: ORDER_CREATED.orderId,
          amount: 9900,
          status: PaymentStatus.FAILED,
          transactionId: null,
          failureReason: 'Card declined',
        }),
      );
    });

    it('stores payment.failed in the outbox, matching the contract', async () => {
      decline();

      await service.processOrder(ORDER_CREATED);

      expect(outbox.stored).toHaveLength(1);
      const [payload] = outbox.storedEvents(EVENTS.PAYMENT_FAILED) as PaymentFailedEvent[];
      expect(payload).toEqual({
        orderId: ORDER_CREATED.orderId,
        userId: ORDER_CREATED.userId,
        reason: 'Card declined',
        occurredAt: expect.any(String),
      });
    });
  });

  it('saves the payment and the event in one transaction (through tx.manager)', async () => {
    await service.processOrder(ORDER_CREATED);

    expect(outbox.transaction).toHaveBeenCalledTimes(1);
    expect(outbox.writesOf(Payment)).toHaveLength(1);
  });

  it('stores no event when recording the result fails', async () => {
    payments.update.mockRejectedValueOnce(new Error('db is down'));

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('db is down');
    expect(outbox.stored).toEqual([]);
  });

  it('keeps the payment PROCESSING when the event cannot be stored; the retry finishes it', async () => {
    outbox.failNextPublish();

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('outbox insert failed');
    expect(payments.rows[0].status).toBe(PaymentStatus.PROCESSING);
    expect(outbox.stored).toEqual([]);

    await service.processOrder(ORDER_CREATED);
    expect(payments.rows[0].status).toBe(PaymentStatus.SUCCEEDED);
    expect(outbox.storedEvents(EVENTS.PAYMENT_SUCCEEDED)).toHaveLength(1);
  });

  it('stores no event when the provider is unreachable; the retry charges with the same key', async () => {
    gateway.charge.mockRejectedValueOnce(new Error('provider timeout'));

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('provider timeout');
    expect(payments.rows[0].status).toBe(PaymentStatus.PROCESSING);
    expect(outbox.stored).toEqual([]);

    await service.processOrder(ORDER_CREATED);
    expect(gateway.charge.mock.calls.map(([, , key]) => key)).toEqual([
      ORDER_CREATED.orderId,
      ORDER_CREATED.orderId,
    ]);
    expect(payments.rows[0].status).toBe(PaymentStatus.SUCCEEDED);
  });

  describe('claim before charge', () => {
    it('records the payment as PROCESSING before calling the provider', async () => {
      gateway.charge.mockImplementationOnce(async () => {
        expect(payments.rows).toEqual([
          expect.objectContaining({
            orderId: ORDER_CREATED.orderId,
            amount: 9900,
            status: PaymentStatus.PROCESSING,
          }),
        ]);
        return { success: true, transactionId: 'mock_tx_1' };
      });

      await service.processOrder(ORDER_CREATED);
      expect(gateway.charge).toHaveBeenCalledTimes(1);
    });

    it('does not charge an order that was cancelled before its payment started', async () => {
      payments.seed({ status: PaymentStatus.CANCELLED, transactionId: null });

      await service.processOrder(ORDER_CREATED);

      expect(gateway.charge).not.toHaveBeenCalled();
      expect(payments.rows[0].status).toBe(PaymentStatus.CANCELLED);
      expect(outbox.stored).toEqual([]);
    });

    it('stores no second event when another consumer finished the same payment meanwhile', async () => {
      gateway.charge.mockImplementationOnce(async () => {
        payments.rows[0].status = PaymentStatus.SUCCEEDED; // the competing consumer committed
        return { success: true, transactionId: 'mock_tx_1' };
      });

      await service.processOrder(ORDER_CREATED);

      expect(outbox.stored).toEqual([]);
    });
  });

  describe('idempotency (step 6b): order.created delivered again', () => {
    it('uses orderId as the idempotency key for the provider', async () => {
      await service.processOrder(ORDER_CREATED);

      expect(gateway.charge).toHaveBeenCalledWith(
        ORDER_CREATED.userId,
        9900,
        ORDER_CREATED.orderId,
      );
    });

    it('does not charge again when the order already has a payment', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });

      await service.processOrder(ORDER_CREATED);

      expect(gateway.charge).not.toHaveBeenCalled();
      expect(payments.rows).toHaveLength(1);
    });

    it('stores no new event for an existing payment: its event was committed together with it (step 6c)', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });

      await service.processOrder(ORDER_CREATED);

      expect(outbox.stored).toEqual([]);
    });

    it('stores no new event for an existing failed payment either', async () => {
      payments.seed({
        status: PaymentStatus.FAILED,
        transactionId: null,
        failureReason: 'Card declined',
      });

      await service.processOrder(ORDER_CREATED);

      expect(gateway.charge).not.toHaveBeenCalled();
      expect(outbox.stored).toEqual([]);
    });

    it('finishes a payment left PROCESSING by an interrupted attempt, with the same key', async () => {
      payments.seed({ status: PaymentStatus.PROCESSING, transactionId: null });

      await service.processOrder(ORDER_CREATED);

      expect(gateway.charge).toHaveBeenCalledWith(
        ORDER_CREATED.userId,
        9900,
        ORDER_CREATED.orderId,
      );
      expect(payments.rows[0]).toMatchObject({
        status: PaymentStatus.SUCCEEDED,
        transactionId: 'mock_tx_1',
      });
      expect(outbox.storedEvents(EVENTS.PAYMENT_SUCCEEDED)).toHaveLength(1);
    });
  });

  describe('refundCancelledOrder (order.cancelled, saga timeout)', () => {
    it('refunds a succeeded payment with an idempotency key of its own', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED, transactionId: 'mock_tx_first' });

      await service.refundCancelledOrder(ORDER_CANCELLED);

      expect(gateway.refund).toHaveBeenCalledWith(
        'mock_tx_first',
        9900,
        `refund-${ORDER_CANCELLED.orderId}`,
      );
      expect(payments.rows[0]).toMatchObject({
        status: PaymentStatus.REFUNDED,
        refundId: 'mock_re_1',
      });
    });

    it('stores payment.refunded in the outbox, matching the contract', async () => {
      const payment = payments.seed({ status: PaymentStatus.SUCCEEDED });

      await service.refundCancelledOrder(ORDER_CANCELLED);

      const [payload] = outbox.storedEvents(EVENTS.PAYMENT_REFUNDED) as PaymentRefundedEvent[];
      expect(payload).toEqual({
        paymentId: payment.id,
        orderId: ORDER_CANCELLED.orderId,
        userId: ORDER_CANCELLED.userId,
        amount: 9900,
        reason: 'Payment timed out',
        occurredAt: expect.any(String),
      });
      expect(new Date(payload.occurredAt).toISOString()).toBe(payload.occurredAt);
    });

    it('keeps the payment SUCCEEDED and owed when the event cannot be stored; the reconciler refunds again (same key)', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });
      outbox.failNextPublish();

      await service.refundCancelledOrder(ORDER_CANCELLED);
      expect(payments.rows[0]).toMatchObject({
        status: PaymentStatus.SUCCEEDED,
        refundId: null,
        cancelReason: ORDER_CANCELLED.reason,
      });

      await service.reconcile(new Date(0), 10);
      expect(gateway.refund.mock.calls.map(([, , key]) => key)).toEqual([
        `refund-${ORDER_CANCELLED.orderId}`,
        `refund-${ORDER_CANCELLED.orderId}`,
      ]);
      expect(outbox.storedEvents(EVENTS.PAYMENT_REFUNDED)).toHaveLength(1);
    });

    it('provider unreachable: records the debt for the reconciler and acks (no retries into the DLQ)', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });
      gateway.refund.mockRejectedValueOnce(new Error('provider timeout'));

      await service.refundCancelledOrder(ORDER_CANCELLED);

      expect(payments.rows[0]).toMatchObject({
        status: PaymentStatus.SUCCEEDED,
        cancelReason: ORDER_CANCELLED.reason,
      });
      expect(outbox.stored).toEqual([]);
    });

    it('records the debt before calling the provider', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });
      gateway.refund.mockImplementationOnce(async () => {
        expect(payments.rows[0].cancelReason).toBe(ORDER_CANCELLED.reason);
        return { refundId: 'mock_re_1' };
      });

      await service.refundCancelledOrder(ORDER_CANCELLED);

      expect(gateway.refund).toHaveBeenCalledTimes(1);
      expect(payments.rows[0].status).toBe(PaymentStatus.REFUNDED);
    });

    it.each([PaymentStatus.REFUNDED, PaymentStatus.FAILED, PaymentStatus.CANCELLED])(
      'does nothing for a %s payment (duplicate delivery, or nothing was charged)',
      async (status) => {
        payments.seed({ status });

        await service.refundCancelledOrder(ORDER_CANCELLED);

        expect(gateway.refund).not.toHaveBeenCalled();
        expect(payments.rows[0].status).toBe(status);
        expect(outbox.stored).toEqual([]);
      },
    );

    it('records an order without a payment as CANCELLED, so a late order.created does not charge', async () => {
      await service.refundCancelledOrder(ORDER_CANCELLED);

      expect(payments.rows).toEqual([
        expect.objectContaining({
          orderId: ORDER_CANCELLED.orderId,
          userId: ORDER_CANCELLED.userId,
          amount: 9900,
          status: PaymentStatus.CANCELLED,
          failureReason: 'Payment timed out',
        }),
      ]);

      await service.processOrder(ORDER_CREATED);
      expect(gateway.charge).not.toHaveBeenCalled();
      expect(gateway.refund).not.toHaveBeenCalled();
      expect(outbox.stored).toEqual([]);
    });

    describe('cancelled while the charge is still PROCESSING', () => {
      it('records the cancel on the payment and returns: no waiting, no retries', async () => {
        payments.seed({ status: PaymentStatus.PROCESSING, transactionId: null });

        await expect(service.refundCancelledOrder(ORDER_CANCELLED)).resolves.toBeUndefined();

        expect(payments.rows[0]).toMatchObject({
          status: PaymentStatus.PROCESSING,
          cancelReason: 'Payment timed out',
        });
        expect(gateway.refund).not.toHaveBeenCalled();
      });

      it('refunds right after the charge succeeds', async () => {
        gateway.charge.mockImplementationOnce(async () => {
          await service.refundCancelledOrder(ORDER_CANCELLED); // arrives mid-charge
          return { success: true, transactionId: 'mock_tx_1' };
        });

        await service.processOrder(ORDER_CREATED);

        expect(gateway.refund).toHaveBeenCalledWith(
          'mock_tx_1',
          9900,
          `refund-${ORDER_CREATED.orderId}`,
        );
        expect(payments.rows[0]).toMatchObject({ status: PaymentStatus.REFUNDED });
        expect(outbox.stored.map((stored) => stored.event)).toEqual([
          EVENTS.PAYMENT_SUCCEEDED,
          EVENTS.PAYMENT_REFUNDED,
        ]);
      });

      it('does not refund when the charge is declined', async () => {
        gateway.charge.mockImplementationOnce(async () => {
          await service.refundCancelledOrder(ORDER_CANCELLED);
          return { success: false, reason: 'Card declined' };
        });

        await service.processOrder(ORDER_CREATED);

        expect(gateway.refund).not.toHaveBeenCalled();
        expect(payments.rows[0].status).toBe(PaymentStatus.FAILED);
      });

      it('leaves a failed refund to the reconciler instead of failing order.created', async () => {
        gateway.refund.mockRejectedValueOnce(new Error('provider timeout'));
        gateway.charge.mockImplementationOnce(async () => {
          await service.refundCancelledOrder(ORDER_CANCELLED);
          return { success: true, transactionId: 'mock_tx_1' };
        });

        await expect(service.processOrder(ORDER_CREATED)).resolves.toBeUndefined();
        expect(payments.rows[0]).toMatchObject({
          status: PaymentStatus.SUCCEEDED,
          cancelReason: 'Payment timed out',
        });

        await service.reconcile(new Date(), 10);
        expect(payments.rows[0].status).toBe(PaymentStatus.REFUNDED);
      });

      it('refunds itself when the charge was settled between its read and its update', async () => {
        const payment = payments.seed({ status: PaymentStatus.PROCESSING, transactionId: null });
        payments.update.mockImplementationOnce(async () => {
          Object.assign(payment, { status: PaymentStatus.SUCCEEDED, transactionId: 'mock_tx_1' });
          return { affected: 0, raw: [], generatedMaps: [] };
        });

        await service.refundCancelledOrder(ORDER_CANCELLED);

        expect(gateway.refund).toHaveBeenCalledTimes(1);
        expect(payment.status).toBe(PaymentStatus.REFUNDED);
      });

      it('handles the payment order.created claimed while the cancel was being recorded', async () => {
        payments.insert.mockImplementationOnce(async () => {
          payments.seed({ status: PaymentStatus.PROCESSING, transactionId: null });
          throw Object.assign(new Error('duplicate key'), { code: '23505' });
        });

        await service.refundCancelledOrder(ORDER_CANCELLED);

        expect(payments.rows).toHaveLength(1);
        expect(payments.rows[0]).toMatchObject({
          status: PaymentStatus.PROCESSING,
          cancelReason: 'Payment timed out',
        });
      });
    });

    it('stores no second event when another consumer refunded the payment meanwhile', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });
      gateway.refund.mockImplementationOnce(async () => {
        payments.rows[0].status = PaymentStatus.REFUNDED;
        return { refundId: 'mock_re_other' };
      });

      await service.refundCancelledOrder(ORDER_CANCELLED);

      expect(outbox.stored).toEqual([]);
    });
  });

  describe('reconcile (PaymentReconcileJob)', () => {
    const STALE_BEFORE = new Date('2026-12-19T12:00:00.000Z');
    const minutesBefore = (minutes: number) => new Date(STALE_BEFORE.getTime() - minutes * 60_000);

    it('settles a PROCESSING payment older than the cutoff, charging with the same key', async () => {
      payments.seed({
        status: PaymentStatus.PROCESSING,
        transactionId: null,
        createdAt: minutesBefore(5),
      });

      const result = await service.reconcile(STALE_BEFORE, 10);

      expect(gateway.charge).toHaveBeenCalledWith(
        ORDER_CREATED.userId,
        9900,
        ORDER_CREATED.orderId,
      );
      expect(payments.rows[0].status).toBe(PaymentStatus.SUCCEEDED);
      expect(outbox.storedEvents(EVENTS.PAYMENT_SUCCEEDED)).toHaveLength(1);
      expect(result).toEqual({ settled: 1, refunded: 0, failed: 0 });
    });

    it('leaves a younger PROCESSING payment alone: its charge is probably still running', async () => {
      payments.seed({
        status: PaymentStatus.PROCESSING,
        transactionId: null,
        createdAt: STALE_BEFORE,
      });

      await service.reconcile(STALE_BEFORE, 10);

      expect(gateway.charge).not.toHaveBeenCalled();
    });

    it('settles a stuck charge of a cancelled order and refunds it', async () => {
      payments.seed({
        status: PaymentStatus.PROCESSING,
        transactionId: null,
        cancelReason: 'Payment timed out',
        createdAt: minutesBefore(5),
      });

      await service.reconcile(STALE_BEFORE, 10);

      expect(payments.rows[0].status).toBe(PaymentStatus.REFUNDED);
    });

    it('refunds a succeeded payment that still owes a refund', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED, cancelReason: 'Payment timed out' });

      const result = await service.reconcile(STALE_BEFORE, 10);

      expect(gateway.refund).toHaveBeenCalledWith(
        'mock_tx_first',
        9900,
        `refund-${ORDER_CREATED.orderId}`,
      );
      expect(payments.rows[0].status).toBe(PaymentStatus.REFUNDED);
      expect(result.refunded).toBe(1);
    });

    it('does not touch settled payments without a recorded cancel', async () => {
      payments.seed({ status: PaymentStatus.SUCCEEDED });

      await service.reconcile(STALE_BEFORE, 10);

      expect(gateway.charge).not.toHaveBeenCalled();
      expect(gateway.refund).not.toHaveBeenCalled();
    });

    it('goes on after a failure and counts it', async () => {
      payments.seed({
        orderId: 'c3c3c3c3-0000-4000-8000-0000000000a1',
        status: PaymentStatus.PROCESSING,
        transactionId: null,
        createdAt: minutesBefore(9),
      });
      payments.seed({
        orderId: 'c3c3c3c3-0000-4000-8000-0000000000a2',
        status: PaymentStatus.PROCESSING,
        transactionId: null,
        createdAt: minutesBefore(8),
      });
      gateway.charge.mockRejectedValueOnce(new Error('provider timeout'));

      const result = await service.reconcile(STALE_BEFORE, 10);

      expect(result).toEqual({ settled: 1, refunded: 0, failed: 1 });
      expect(payments.rows.map((row) => row.status)).toEqual([
        PaymentStatus.PROCESSING,
        PaymentStatus.SUCCEEDED,
      ]);
    });

    it('takes at most `limit` payments of each kind, oldest first', async () => {
      for (const minutes of [3, 9, 6]) {
        payments.seed({
          orderId: `c3c3c3c3-0000-4000-8000-00000000000${minutes}`,
          status: PaymentStatus.PROCESSING,
          transactionId: null,
          createdAt: minutesBefore(minutes),
        });
      }

      await service.reconcile(STALE_BEFORE, 2);

      expect(gateway.charge.mock.calls.map(([, , key]) => key)).toEqual([
        'c3c3c3c3-0000-4000-8000-000000000009',
        'c3c3c3c3-0000-4000-8000-000000000006',
      ]);
    });
  });
});
