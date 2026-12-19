import { readPositiveInt } from '@app/common';
import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentsService } from './payments.service';

/**
 * Every PAYMENT_RECONCILE_MS finishes payments that a crash or a provider outage left behind:
 * charges still PROCESSING after PAYMENT_STALE_AFTER_MS, and refunds owed to cancelled orders.
 * Doesn't depend on message retries, so nothing is lost when an event ends up in a DLQ.
 * Safe with several replicas: conditional updates + provider idempotency keys.
 */
@Injectable()
export class PaymentReconcileJob implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PaymentReconcileJob.name);
  private readonly staleAfterMs: number;
  private readonly intervalMs: number;
  private readonly batchSize: number;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    // Longer than any normal charge: a younger PROCESSING payment is most likely still running.
    this.staleAfterMs = readPositiveInt(config, 'PAYMENT_STALE_AFTER_MS', 2 * 60 * 1000);
    this.intervalMs = readPositiveInt(config, 'PAYMENT_RECONCILE_MS', 60 * 1000);
    this.batchSize = readPositiveInt(config, 'PAYMENT_RECONCILE_BATCH_SIZE', 50);
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), this.intervalMs);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** One pass (one batch of each kind; the rest waits for the next tick). Never throws. */
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const staleBefore = new Date(Date.now() - this.staleAfterMs);
      const { settled, refunded, failed } = await this.payments.reconcile(
        staleBefore,
        this.batchSize,
      );
      if (settled || refunded || failed) {
        this.logger.warn(
          `Reconciled payments: settled ${settled}, refunded ${refunded}, failed ${failed}`,
        );
      }
    } catch (error) {
      this.logger.error(`Payment reconcile pass failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
