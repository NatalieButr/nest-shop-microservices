import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Deletes long-published outbox rows in batches. Unpublished rows are never deleted. */
@Injectable()
export class OutboxCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxCleaner.name);
  private readonly intervalMs: number;
  private readonly retentionDays: number;
  readonly batchSize: number;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.intervalMs = Number(config.get('OUTBOX_CLEANUP_MS', 60 * 60 * 1000));
    this.retentionDays = Number(config.get('OUTBOX_RETENTION_DAYS', 7));
    this.batchSize = Number(config.get('OUTBOX_CLEANUP_BATCH_SIZE', 1000));
    // purge loops while batches are full: with 0 it would never stop.
    if (!Number.isInteger(this.batchSize) || this.batchSize < 1) {
      throw new Error(
        `OUTBOX_CLEANUP_BATCH_SIZE must be a positive integer, got "${this.batchSize}"`,
      );
    }
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), this.intervalMs);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /**
   * One cleanup pass with the configured retention. Never throws: the next pass retries.
   * Skipped while the previous pass is still running.
   */
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const deleted = await this.purge(new Date(Date.now() - this.retentionDays * DAY_MS));
      if (deleted) this.logger.log(`Outbox cleanup: deleted ${deleted} published rows`);
    } catch (error) {
      this.logger.error(`Outbox cleanup failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Deletes rows published before `cutoff` in batches of `batchSize`, until none are left.
   * @returns how many rows were deleted in total.
   */
  async purge(cutoff: Date): Promise<number> {
    let total = 0;
    let deleted: number;
    do {
      deleted = await this.deleteBatch(cutoff);
      total += deleted;
    } while (deleted === this.batchSize);
    return total;
  }

  /**
   * Deletes at most `batchSize` rows with published_at < cutoff, in one statement.
   * Postgres DELETE has no LIMIT: pick the ids in a subquery.
   * @returns how many rows were deleted.
   */
  async deleteBatch(cutoff: Date): Promise<number> {
    // For DELETE the postgres driver resolves to [rows, affectedCount].
    const [, deleted] = await this.dataSource.query<[unknown[], number]>(
      `DELETE FROM outbox
       WHERE id IN (
         SELECT id FROM outbox
         WHERE published_at < $1
         LIMIT $2
       )`,
      [cutoff, this.batchSize],
    );
    return deleted;
  }
}
