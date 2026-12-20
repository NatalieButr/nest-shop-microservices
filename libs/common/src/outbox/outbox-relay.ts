import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { EventName } from '../constants/events';
import { withCorrelationId } from '../correlation/correlation';
import { EventPublisher } from '../messaging/event-publisher.service';
import { OutboxMessage } from './outbox-message.entity';

/**
 * Background publisher for the outbox table ("polling publisher").
 * - Picks unpublished rows in insert order (seq) with FOR UPDATE SKIP LOCKED, so several replicas
 *   can run the relay without publishing the same row at the same time.
 * - Marks a row published only after the broker confirmed it (confirm channel).
 * - Stops the batch on the first failure to keep the order of events; the row keeps attempts/lastError.
 * Publish succeeded but the UPDATE did not commit → the row is published again later. That is
 * at-least-once delivery; consumers dedupe on the eventId (= row id).
 */
@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxRelay.name);
  private readonly pollMs: number;
  private readonly batchSize: number;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly publisher: EventPublisher,
    config: ConfigService,
  ) {
    this.pollMs = Number(config.get('OUTBOX_POLL_MS', 1000));
    this.batchSize = Number(config.get('OUTBOX_BATCH_SIZE', 50));
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.kick(), this.pollMs);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** Runs a relay pass now (called after a commit, so events don't wait for the next poll). */
  kick(): void {
    void this.drain();
  }

  /** One relay pass: publishes batches until the outbox is drained or a publish fails. Awaitable (tests). */
  async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      // Keep going while full batches are published; stop on an empty/partial batch or a failure.
      while ((await this.publishBatch()) === this.batchSize);
    } catch (error) {
      this.logger.error(`Outbox relay pass failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** @returns how many rows were published in this batch. */
  private publishBatch(): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const rows = await manager
        .getRepository(OutboxMessage)
        .createQueryBuilder('outbox')
        .where('outbox.published_at IS NULL')
        .orderBy('outbox.seq', 'ASC')
        .limit(this.batchSize)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();

      let published = 0;
      for (const row of rows) {
        try {
          // The relay runs on a timer, outside the request: restore the row's id for the publish.
          await withCorrelationId(row.correlationId ?? row.id, () =>
            this.publisher.publish(row.eventName as EventName, row.payload, row.id),
          );
          row.publishedAt = new Date();
          published++;
        } catch (error) {
          row.attempts++;
          row.lastError = ((error as Error).message ?? String(error)).slice(0, 500);
          this.logger.warn(
            `Outbox: ${row.eventName} ${row.id} not published (attempt ${row.attempts}): ${row.lastError}`,
          );
          await manager.save(row);
          break;
        }
      }

      if (published) {
        await manager.save(rows.slice(0, published));
      }
      return published;
    });
  }
}
