import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

export const PROCESSED_EVENTS_TABLE = 'processed_events';

/** One row per event a service has fully handled. The primary key makes "handle once" atomic. */
@Entity(PROCESSED_EVENTS_TABLE)
export class ProcessedEvent {
  @PrimaryColumn({ name: 'event_id', type: 'varchar', length: 64 })
  eventId: string;

  @CreateDateColumn({ name: 'processed_at', type: 'timestamptz' })
  processedAt: Date;
}
