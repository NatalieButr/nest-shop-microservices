import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { PROCESSED_EVENTS_TABLE, ProcessedEvent } from './processed-event.entity';

const isDuplicateMarker = (error: unknown) => {
  const e = error as { code?: string; table?: string };
  return e.code === '23505' && e.table === PROCESSED_EVENTS_TABLE;
};

/**
 * Runs `work` at most once per eventId: in one transaction it inserts the processed_events marker
 * and runs the work. A redelivered event hits the primary key and is skipped; if the work throws,
 * the marker is rolled back too, so a retry runs it again.
 *
 * DB writes made through the given `manager` are atomic with the marker. Side effects outside the DB
 * (email, HTTP) are not: if they succeed and the commit then fails, they repeat on retry.
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly dataSource: DataSource) {}

  /** @returns true if the work ran, false if the event was already processed. */
  async runOnce(
    eventId: string,
    work: (manager: EntityManager) => Promise<void>,
  ): Promise<boolean> {
    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.insert(ProcessedEvent, { eventId });
        await work(manager);
      });
      return true;
    } catch (error) {
      if (isDuplicateMarker(error)) {
        this.logger.debug(`Event ${eventId} already processed, skipping`);
        return false;
      }
      throw error;
    }
  }
}
