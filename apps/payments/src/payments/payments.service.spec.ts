import {
  EVENTS,
  OrderCreatedEvent,
  OutboxService,
  PaymentFailedEvent,
  PaymentSucceededEvent,
} from '@app/common';
import { FakeOutbox } from '@app/common/testing/fake-outbox';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { ChargeResult, PaymentGateway } from './payment-gateway';
import { Payment, PaymentStatus } from './payment.entity';
import { PaymentsService } from './payments.service';

const ORDER_CREATED: OrderCreatedEvent = {
  orderId: 'c3c3c3c3-0000-4000-8000-000000000003',
  userId: 'a1a1a1a1-0000-4000-8000-000000000001',
  items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 2, unitPrice: 4950 }],
  totalAmount: 9900,
  occurredAt: '2026-12-07T10:00:00.000Z',
};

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
      throw Object.assign(new Error('duplicate key value violates unique constraint'), {
        code: '23505',
      });
    }
    if (!this.rows.includes(payment)) this.rows.push(payment);
    return payment;
  });

  findOneBy = jest.fn(
    async (where: Partial<Payment>) => this.rows.find((row) => matches(row, where)) ?? null,
  );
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
      createdAt: new Date(),
      ...overrides,
    };
    this.rows.push(payment);
    return payment;
  }
}

function matches(row: Payment, where: Partial<Payment>): boolean {
  return Object.entries(where).every(([key, value]) => row[key as keyof Payment] === value);
}

describe('PaymentsService', () => {
  let service: PaymentsService;
  let payments: InMemoryPayments;
  let gateway: { charge: jest.Mock<Promise<ChargeResult>, [string, number, string]> };
  let outbox: FakeOutbox;

  beforeEach(() => {
    payments = new InMemoryPayments();
    gateway = {
      charge: jest.fn().mockResolvedValue({ success: true, transactionId: 'mock_tx_1' }),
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

  it('stores no event when saving the payment fails', async () => {
    payments.save.mockRejectedValueOnce(new Error('db is down'));

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('db is down');
    expect(outbox.stored).toEqual([]);
  });

  it('rolls back the payment when the event cannot be stored (the retry will find no payment and try again)', async () => {
    outbox.failNextPublish();

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('outbox insert failed');
    expect(payments.rows).toEqual([]);
    expect(outbox.stored).toEqual([]);
  });

  it('does not save or store anything when the provider is unreachable', async () => {
    gateway.charge.mockRejectedValueOnce(new Error('provider timeout'));

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('provider timeout');
    expect(payments.save).not.toHaveBeenCalled();
    expect(outbox.stored).toEqual([]);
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
  });
});
