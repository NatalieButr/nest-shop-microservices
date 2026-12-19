import {
  EVENTS,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OutboxService,
  OutboxTransaction,
  PaymentFailedEvent,
  PaymentRefundedEvent,
  PaymentSucceededEvent,
} from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentGateway } from './payment-gateway';
import { Payment, PaymentStatus } from './payment.entity';

const isUniqueViolation = (error: unknown): boolean =>
  (error as { code?: string }).code === '23505';

/** A different key from the charge's (orderId): the provider keeps charges and refunds apart. */
export const refundKey = (orderId: string): string => `refund-${orderId}`;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly gateway: PaymentGateway,
    private readonly outbox: OutboxService,
  ) {}

  async processOrder(event: OrderCreatedEvent): Promise<void> {
    if (!(await this.claim(event))) return;

    // Outside the transaction: don't hold a DB connection while waiting for the network.
    // orderId as idempotency key: a retry after a crash (or a racing consumer) is not charged twice.
    const chargeResult = await this.gateway.charge(event.userId, event.totalAmount, event.orderId);

    await this.outbox.transaction(async (tx) => {
      const result = await tx.manager.update(
        Payment,
        { orderId: event.orderId, status: PaymentStatus.PROCESSING },
        chargeResult.success
          ? { status: PaymentStatus.SUCCEEDED, transactionId: chargeResult.transactionId }
          : { status: PaymentStatus.FAILED, failureReason: chargeResult.reason },
      );
      // Another consumer of the same message finished first and stored the event.
      if (result.affected !== 1) return;

      const payment = await tx.manager.findOneBy(Payment, { orderId: event.orderId });
      await this.publishResult(tx, payment!);
    });
  }

  /**
   * Compensation for the saga timeout: the order is cancelled, so its money goes back.
   * Throws (→ retry) while a charge is still in progress: once it ends, the retry refunds it.
   */
  async refundCancelledOrder(event: OrderCancelledEvent): Promise<void> {
    const payment = await this.payments.findOneBy({ orderId: event.orderId });

    if (!payment) {
      await this.recordCancelledBeforePayment(event);
      return;
    }
    if (payment.status === PaymentStatus.PROCESSING) {
      throw new Error(`Payment for order ${event.orderId} is in progress: refund on retry`);
    }
    if (payment.status !== PaymentStatus.SUCCEEDED) return; // nothing charged, or already refunded

    const { refundId } = await this.gateway.refund(
      payment.transactionId!,
      payment.amount,
      refundKey(payment.orderId),
    );

    await this.outbox.transaction(async (tx) => {
      const result = await tx.manager.update(
        Payment,
        { id: payment.id, status: PaymentStatus.SUCCEEDED },
        { status: PaymentStatus.REFUNDED, refundId },
      );
      if (result.affected !== 1) return;

      await tx.publish<PaymentRefundedEvent>(EVENTS.PAYMENT_REFUNDED, {
        paymentId: payment.id,
        orderId: payment.orderId,
        userId: payment.userId,
        amount: payment.amount,
        reason: event.reason,
        occurredAt: new Date().toISOString(),
      });
    });
  }

  /**
   * Inserts the PROCESSING row before the charge, so order.cancelled can see that a charge
   * may have happened. @returns false when the order already has a final payment (redelivery)
   * or was cancelled before it was charged.
   */
  private async claim(event: OrderCreatedEvent): Promise<boolean> {
    try {
      await this.payments.insert({
        orderId: event.orderId,
        userId: event.userId,
        amount: event.totalAmount,
        status: PaymentStatus.PROCESSING,
      });
      return true;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    const existing = await this.payments.findOneBy({ orderId: event.orderId });
    // PROCESSING: an earlier attempt died between the claim and the result; finish it.
    return existing?.status === PaymentStatus.PROCESSING;
  }

  /** The order timed out before order.created reached us: block the late charge. */
  private async recordCancelledBeforePayment(event: OrderCancelledEvent): Promise<void> {
    try {
      await this.payments.insert({
        orderId: event.orderId,
        userId: event.userId,
        amount: event.totalAmount,
        status: PaymentStatus.CANCELLED,
        failureReason: event.reason,
      });
      this.logger.log(`Order ${event.orderId} cancelled before payment: charge blocked`);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // order.created claimed it in the meantime: the retry sees that payment and refunds it.
      throw new Error(`Payment for order ${event.orderId} appeared concurrently: refund on retry`);
    }
  }

  private async publishResult(tx: OutboxTransaction, payment: Payment): Promise<void> {
    const occurredAt = new Date().toISOString();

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
