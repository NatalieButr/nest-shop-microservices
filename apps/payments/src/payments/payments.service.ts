import {
  EVENTS,
  OrderCreatedEvent,
  OutboxService,
  OutboxTransaction,
  PaymentFailedEvent,
  PaymentSucceededEvent,
} from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentGateway } from './payment-gateway';
import { Payment, PaymentStatus } from './payment.entity';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly gateway: PaymentGateway,
    private readonly outbox: OutboxService,
  ) {}

  async processOrder(event: OrderCreatedEvent): Promise<void> {
    // Redelivered order.created: the payment and its event were committed together, nothing to do.
    if (await this.payments.existsBy({ orderId: event.orderId })) {
      return;
    }

    // Outside the transaction: don't hold a DB connection while waiting for the network.
    // orderId as idempotency key: the provider won't charge twice even if two consumers race here.
    const chargeResult = await this.gateway.charge(event.userId, event.totalAmount, event.orderId);
    const base = { orderId: event.orderId, userId: event.userId, amount: event.totalAmount };

    await this.outbox.transaction(async (tx) => {
      const payment = await tx.manager.save(
        Payment,
        tx.manager.create(
          Payment,
          chargeResult.success
            ? {
                ...base,
                status: PaymentStatus.SUCCEEDED,
                transactionId: chargeResult.transactionId,
              }
            : { ...base, status: PaymentStatus.FAILED, failureReason: chargeResult.reason },
        ),
      );

      await this.publishResult(tx, payment);
    });
  }

  private async publishResult(tx: OutboxTransaction, payment: Payment): Promise<void> {
    const occurredAt = payment.createdAt.toISOString();

    if (payment.status === PaymentStatus.SUCCEEDED) {
      await tx.publish<PaymentSucceededEvent>(EVENTS.PAYMENT_SUCCEEDED, {
        paymentId: payment.id,
        orderId: payment.orderId,
        userId: payment.userId,
        amount: payment.amount,
        occurredAt,
      });
      return;
    }

    await tx.publish<PaymentFailedEvent>(EVENTS.PAYMENT_FAILED, {
      orderId: payment.orderId,
      userId: payment.userId,
      reason: payment.failureReason ?? 'Payment failed',
      occurredAt,
    });
  }
}
