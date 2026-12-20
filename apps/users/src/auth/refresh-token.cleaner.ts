import { readPositiveInt } from '@app/common';
import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

/**
 * Deletes expired refresh tokens in batches. Revoked tokens stay until they expire: reuse detection
 * needs them (an old token presented again revokes the whole session).
 */
@Injectable()
export class RefreshTokenCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RefreshTokenCleaner.name);
  private readonly intervalMs: number;
  private readonly batchSize: number;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.intervalMs = readPositiveInt(config, 'REFRESH_TOKEN_CLEANUP_MS', 60 * 60 * 1000);
    this.batchSize = readPositiveInt(config, 'REFRESH_TOKEN_CLEANUP_BATCH_SIZE', 1000);
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), this.intervalMs);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** One pass. Never throws (the next pass retries); skipped while the previous one runs. */
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const deleted = await this.purge(new Date());
      if (deleted) this.logger.log(`Refresh token cleanup: deleted ${deleted} expired tokens`);
    } catch (error) {
      this.logger.error(`Refresh token cleanup failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Deletes tokens that expired before `now`, batch by batch. @returns how many were deleted. */
  async purge(now: Date): Promise<number> {
    let total = 0;
    let deleted: number;
    do {
      // For DELETE the postgres driver resolves to [rows, affectedCount]. DELETE has no LIMIT.
      [, deleted] = await this.dataSource.query<[unknown[], number]>(
        `DELETE FROM refresh_tokens
         WHERE id IN (SELECT id FROM refresh_tokens WHERE expires_at < $1 LIMIT $2)`,
        [now, this.batchSize],
      );
      total += deleted;
    } while (deleted === this.batchSize);
    return total;
  }
}
