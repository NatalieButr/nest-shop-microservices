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
import { IsNull, LessThan, Not, Repository } from 'typeorm';
import { PaymentGateway } from './payment-gateway';
import { Payment, PaymentStatus } from './payment.entity';

const isUniqueViolation = (error: unknown): boolean =>
  (error as { code?: string }).code === '23505';

/** A different key from the charge's (orderId): the provider keeps charges and refunds apart. */
export const refundKey = (orderId: string): string => `refund-${orderId}`;

type Charge = Pick<Payment, 'orderId' | 'userId' | 'amount'>;

export interface ReconcileResult {
  /** PROCESSING payments charged again (same key) and settled. */
  settled: number;
  /** Succeeded payments of cancelled orders that got their refund. */
  refunded: number;
  failed: number;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly gateway: PaymentGateway,
    private readonly outbox: OutboxService,
  ) {}

  async processOrder(event: OrderCreatedEvent): Promise<void> {
    const charge = { orderId: event.orderId, userId: event.userId, amount: event.totalAmount };
    if (await this.claim(charge)) await this.chargeClaimed(charge);
  }

  /**
   * Compensation for the saga timeout: the order is cancelled, so its money goes back.
   * Never waits for a running charge: it records the cancel on the payment, and whoever settles
   * the charge (processOrder or PaymentReconcileJob) refunds it.
   */
  async refundCancelledOrder(event: OrderCancelledEvent): Promise<void> {
    const payment = await this.payments.findOneBy({ orderId: event.orderId });

    if (!payment) {
      if (await this.recordCancelledBeforePayment(event)) return;
      // order.created claimed the order in the meantime: handle the payment it created.
      return this.refundCancelledOrder(event);
    }

    if (payment.status === PaymentStatus.PROCESSING) {
      const result = await this.payments.update(
        { id: payment.id, status: PaymentStatus.PROCESSING },
        { cancelReason: event.reason },
      );
      if (result.affected === 1) {
        this.logger.log(`Order ${event.orderId} cancelled during its charge: refund when it ends`);
        return;
      }
      // The charge was settled in the meantime: it never left PROCESSING again, so this ends.
      return this.refundCancelledOrder(event);
    }

    if (payment.status === PaymentStatus.SUCCEEDED) await this.refundOwed(payment, event.reason);
    // FAILED, CANCELLED, REFUNDED: nothing was charged, or it is already returned.
  }

  /**
   * PaymentReconcileJob: finishes what a crash or a provider outage left behind.
   * - PROCESSING since before `staleBefore`: charge again with the same key (the provider
   *   returns the first result instead of charging twice) and record the result.
   * - SUCCEEDED with a recorded cancel: the refund failed or was interrupted; refund now.
   */
  async reconcile(staleBefore: Date, limit: number): Promise<ReconcileResult> {
    const result: ReconcileResult = { settled: 0, refunded: 0, failed: 0 };

    const stuck = await this.payments.find({
      where: { status: PaymentStatus.PROCESSING, createdAt: LessThan(staleBefore) },
      order: { createdAt: 'ASC' },
      take: limit,
    });
    for (const payment of stuck) {
      await this.attempt(result, 'settled', `settle payment ${payment.id}`, () =>
        this.chargeClaimed(payment),
      );
    }

    const owed = await this.payments.find({
      where: { status: PaymentStatus.SUCCEEDED, cancelReason: Not(IsNull()) },
      order: { createdAt: 'ASC' },
      take: limit,
    });
    for (const payment of owed) {
      await this.attempt(result, 'refunded', `refund payment ${payment.id}`, () =>
        this.refund(payment, payment.cancelReason!),
      );
    }

    return result;
  }

  /**
   * Inserts the PROCESSING row before the charge, so order.cancelled can see that a charge
   * may be under way. @returns false when the order already has a final payment (redelivery)
   * or was cancelled before it was charged.
   */
  private async claim(charge: Charge): Promise<boolean> {
    try {
      await this.payments.insert({ ...charge, status: PaymentStatus.PROCESSING });
      return true;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    const existing = await this.payments.findOneBy({ orderId: charge.orderId });
    // PROCESSING: an earlier attempt died between the claim and the result; finish it.
    return existing?.status === PaymentStatus.PROCESSING;
  }

  /** Charges a claimed payment and records the result; refunds it if the order was cancelled meanwhile. */
  private async chargeClaimed(charge: Charge): Promise<void> {
    // Outside the transaction: don't hold a DB connection while waiting for the network.
    // orderId as idempotency key: a retry after a crash (or a racing consumer) is not charged twice.
    const chargeResult = await this.gateway.charge(charge.userId, charge.amount, charge.orderId);

    const settled = await this.outbox.transaction(async (tx) => {
      const result = await tx.manager.update(
        Payment,
        { orderId: charge.orderId, status: PaymentStatus.PROCESSING },
        chargeResult.success
          ? { status: PaymentStatus.SUCCEEDED, transactionId: chargeResult.transactionId }
          : { status: PaymentStatus.FAILED, failureReason: chargeResult.reason },
      );
      // Another consumer of the same message finished first and stored the event.
      if (result.affected !== 1) return null;

      const payment = (await tx.manager.findOneBy(Payment, { orderId: charge.orderId }))!;
      await this.publishResult(tx, payment);
      return payment;
    });

    if (settled?.status !== PaymentStatus.SUCCEEDED || !settled.cancelReason) return;
    try {
      await this.refund(settled, settled.cancelReason);
    } catch (error) {
      // The charge is committed: retrying order.created would do nothing. The reconciler refunds.
      this.logger.warn(`Refund of ${settled.id} deferred to the reconciler: ${String(error)}`);
    }
  }

  /**
   * Records the debt (cancel_reason) before calling the provider: if the refund fails, the
   * reconciler finds it (SUCCEEDED + cancel_reason) instead of the event ending up in the DLQ.
   */
  private async refundOwed(payment: Payment, reason: string): Promise<void> {
    if (!payment.cancelReason) {
      await this.payments.update(
        { id: payment.id, status: PaymentStatus.SUCCEEDED, cancelReason: IsNull() },
        { cancelReason: reason },
      );
    }
    try {
      await this.refund(payment, payment.cancelReason ?? reason);
    } catch (error) {
      this.logger.warn(`Refund of ${payment.id} deferred to the reconciler: ${String(error)}`);
    }
  }

  private async refund(payment: Payment, reason: string): Promise<void> {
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
        reason,
        occurredAt: new Date().toISOString(),
      });
    });
  }

  /** The order timed out before order.created reached us: block the late charge. @returns false if a claim won. */
  private async recordCancelledBeforePayment(event: OrderCancelledEvent): Promise<boolean> {
    try {
      await this.payments.insert({
        orderId: event.orderId,
        userId: event.userId,
        amount: event.totalAmount,
        status: PaymentStatus.CANCELLED,
        failureReason: event.reason,
      });
      this.logger.log(`Order ${event.orderId} cancelled before payment: charge blocked`);
      return true;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      return false;
    }
  }

  private async attempt(
    result: ReconcileResult,
    counter: 'settled' | 'refunded',
    what: string,
    work: () => Promise<void>,
  ): Promise<void> {
    try {
      await work();
      result[counter]++;
    } catch (error) {
      result.failed++;
      this.logger.error(`Reconcile: could not ${what}: ${String(error)}`);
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
