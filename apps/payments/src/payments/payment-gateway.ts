import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';

export type ChargeResult = { success: true; transactionId: string } | { success: false; reason: string };

/**
 * Mock of an external payment provider (think Stripe).
 * Declines any amount above PAYMENT_DECLINE_ABOVE_CENTS so both saga branches are easy to trigger.
 */
@Injectable()
export class PaymentGateway {
  private readonly logger = new Logger(PaymentGateway.name);
  private readonly declineAbove: number;

  constructor(config: ConfigService) {
    this.declineAbove = Number(config.get('PAYMENT_DECLINE_ABOVE_CENTS', 100000));
  }

  async charge(userId: string, amount: number): Promise<ChargeResult> {
    await new Promise((resolve) => setTimeout(resolve, 300)); // network latency
    if (amount > this.declineAbove) {
      this.logger.warn(`Declined ${amount} for user ${userId}`);
      return { success: false, reason: 'Card declined: amount exceeds limit' };
    }
    return { success: true, transactionId: `mock_${randomUUID()}` };
  }
}
