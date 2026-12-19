import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthIndicatorService } from '@nestjs/terminus';
import { readPositiveInt } from '../config/read-config';
import { EventPublisher } from '../messaging/event-publisher.service';
import { deadLetterQueueName } from '../messaging/retry-policy';

export const DEAD_LETTER_QUEUE = Symbol('DEAD_LETTER_QUEUE');

/**
 * A message in the DLQ is a business operation that gave up (a refund, an email): someone must look.
 * - Every DLQ_CHECK_MS logs an ERROR while the service's DLQ is not empty (a hook for log alerts).
 * - Shows the count in /health/ready details. Always "up": a full DLQ is no reason to stop traffic.
 */
@Injectable()
export class DeadLetterMonitor implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DeadLetterMonitor.name);
  private readonly queue: string;
  private readonly intervalMs: number;
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(DEAD_LETTER_QUEUE) consumerQueue: string,
    private readonly publisher: EventPublisher,
    private readonly indicators: HealthIndicatorService,
    config: ConfigService,
  ) {
    this.queue = deadLetterQueueName(consumerQueue);
    this.intervalMs = readPositiveInt(config, 'DLQ_CHECK_MS', 60 * 1000);
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.check(), this.intervalMs);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** @returns the number of dead letters, or null when RabbitMQ can't be asked right now. */
  async count(): Promise<number | null> {
    if (!this.publisher.isConnected()) return null;
    try {
      return await this.publisher.messageCount(this.queue);
    } catch {
      return null;
    }
  }

  async check(): Promise<void> {
    const messages = await this.count();
    if (messages) {
      this.logger.error(
        `${messages} message(s) in ${this.queue}: inspect and replay or discard them`,
      );
    }
  }

  async isHealthy(key: string) {
    return this.indicators.check(key).up({ queue: this.queue, messages: await this.count() });
  }
}
