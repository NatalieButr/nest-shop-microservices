import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrdersService } from './orders.service';

function positiveInt(config: ConfigService, key: string, fallback: number): number {
  const value = Number(config.get(key, fallback));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${key} must be a positive integer, got "${value}"`);
  }
  return value;
}

/**
 * Saga timeout: every ORDER_TIMEOUT_CHECK_MS cancels orders that stayed PENDING longer than
 * ORDER_PAYMENT_TIMEOUT_MS (payments down, or order.created in its DLQ). Safe with several
 * replicas: OrdersService.cancelExpired only cancels orders that are still PENDING.
 */
@Injectable()
export class OrderTimeoutJob implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OrderTimeoutJob.name);
  private readonly timeoutMs: number;
  private readonly intervalMs: number;
  private readonly batchSize: number;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly orders: OrdersService,
    config: ConfigService,
  ) {
    this.timeoutMs = positiveInt(config, 'ORDER_PAYMENT_TIMEOUT_MS', 5 * 60 * 1000);
    this.intervalMs = positiveInt(config, 'ORDER_TIMEOUT_CHECK_MS', 60 * 1000);
    this.batchSize = positiveInt(config, 'ORDER_TIMEOUT_BATCH_SIZE', 100);
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), this.intervalMs);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** One pass: cancels expired orders batch by batch. Never throws; skipped while one is running. */
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const cutoff = new Date(Date.now() - this.timeoutMs);
      let total = 0;
      let cancelled: number;
      do {
        cancelled = await this.orders.cancelExpired(cutoff, this.batchSize);
        total += cancelled;
      } while (cancelled === this.batchSize);
      if (total) this.logger.warn(`Saga timeout: cancelled ${total} unpaid order(s)`);
    } catch (error) {
      this.logger.error(`Saga timeout pass failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
