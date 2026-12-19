import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';

export type ChargeResult =
  { success: true; transactionId: string } | { success: false; reason: string };

export interface RefundResult {
  refundId: string;
}

/**
 * Mock of an external payment provider (think Stripe).
 * - Declines any amount above PAYMENT_DECLINE_ABOVE_CENTS so both saga branches are easy to trigger.
 * - Supports idempotency keys like Stripe's `Idempotency-Key` header: a repeated charge with the same key
 *   does not charge again and returns the first result. (In-memory here, so it resets on restart.)
 */
@Injectable()
export class PaymentGateway {
  private readonly logger = new Logger(PaymentGateway.name);
  private readonly declineAbove: number;
  private readonly results = new Map<string, ChargeResult>();
  private readonly refunds = new Map<string, RefundResult>();

  constructor(config: ConfigService) {
    this.declineAbove = Number(config.get('PAYMENT_DECLINE_ABOVE_CENTS', 100000));
  }

  async charge(userId: string, amount: number, idempotencyKey: string): Promise<ChargeResult> {
    await new Promise((resolve) => setTimeout(resolve, 300)); // network latency

    const previous = this.results.get(idempotencyKey);
    if (previous) {
      this.logger.warn(`Idempotent replay for key ${idempotencyKey}: not charging again`);
      return previous;
    }

    const result: ChargeResult =
      amount > this.declineAbove
        ? { success: false, reason: 'Card declined: amount exceeds limit' }
        : { success: true, transactionId: `mock_${randomUUID()}` };
    this.results.set(idempotencyKey, result);

    this.logger.log(
      `${result.success ? 'Charged' : 'Declined'} ${amount} for user ${userId} (key ${idempotencyKey})`,
    );
    return result;
  }

  /** Returns a charge to the customer. Idempotent by key, like charge(). */
  async refund(
    transactionId: string,
    amount: number,
    idempotencyKey: string,
  ): Promise<RefundResult> {
    await new Promise((resolve) => setTimeout(resolve, 300)); // network latency

    const previous = this.refunds.get(idempotencyKey);
    if (previous) {
      this.logger.warn(`Idempotent replay for refund key ${idempotencyKey}: not refunding again`);
      return previous;
    }

    const result = { refundId: `mock_re_${randomUUID()}` };
    this.refunds.set(idempotencyKey, result);
    this.logger.log(`Refunded ${amount} of ${transactionId} (key ${idempotencyKey})`);
    return result;
  }
}
