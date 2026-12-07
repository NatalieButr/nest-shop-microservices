import {
  EVENTS,
  EventPublisher,
  OrderCreatedEvent,
  PaymentFailedEvent,
  PaymentSucceededEvent,
} from '@app/common';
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
    if (!this.rows.includes(payment)) this.rows.push(payment);
    return payment;
  });
}

describe('PaymentsService', () => {
  let service: PaymentsService;
  let payments: InMemoryPayments;
  let gateway: { charge: jest.Mock<Promise<ChargeResult>, [string, number]> };
  let events: { publish: jest.Mock };

  beforeEach(() => {
    payments = new InMemoryPayments();
    gateway = { charge: jest.fn().mockResolvedValue({ success: true, transactionId: 'mock_tx_1' }) };
    events = { publish: jest.fn().mockResolvedValue(undefined) };
    service = new PaymentsService(
      payments as unknown as Repository<Payment>,
      gateway as unknown as PaymentGateway,
      events as unknown as EventPublisher,
    );
  });

  const decline = () => gateway.charge.mockResolvedValue({ success: false, reason: 'Card declined' });

  it("charges the order's totalAmount for its user", async () => {
    await service.processOrder(ORDER_CREATED);

    expect(gateway.charge).toHaveBeenCalledWith(ORDER_CREATED.userId, 9900);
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

    it('publishes payment.succeeded matching the contract', async () => {
      await service.processOrder(ORDER_CREATED);

      expect(events.publish).toHaveBeenCalledTimes(1);
      const [eventName, payload] = events.publish.mock.calls[0] as [string, PaymentSucceededEvent];
      expect(eventName).toBe(EVENTS.PAYMENT_SUCCEEDED);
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

    it('publishes payment.failed matching the contract', async () => {
      decline();

      await service.processOrder(ORDER_CREATED);

      expect(events.publish).toHaveBeenCalledTimes(1);
      const [eventName, payload] = events.publish.mock.calls[0] as [string, PaymentFailedEvent];
      expect(eventName).toBe(EVENTS.PAYMENT_FAILED);
      expect(payload).toEqual({
        orderId: ORDER_CREATED.orderId,
        userId: ORDER_CREATED.userId,
        reason: 'Card declined',
        occurredAt: expect.any(String),
      });
    });
  });

  it('does not publish when saving the payment fails', async () => {
    payments.save.mockRejectedValueOnce(new Error('db is down'));

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('db is down');
    expect(events.publish).not.toHaveBeenCalled();
  });

  it('does not save or publish anything when the provider is unreachable', async () => {
    gateway.charge.mockRejectedValueOnce(new Error('provider timeout'));

    await expect(service.processOrder(ORDER_CREATED)).rejects.toThrow('provider timeout');
    expect(payments.save).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });
});
