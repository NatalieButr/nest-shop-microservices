import { Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn } from 'typeorm';

/**
 * An event waiting to be published. Written in the same transaction as the business change,
 * so "data saved but event lost" cannot happen. OutboxRelay publishes rows and sets publishedAt.
 */
@Entity('outbox')
@Index('idx_outbox_unpublished', ['seq'], { where: 'published_at IS NULL' })
export class OutboxMessage {
  /** Also the eventId (AMQP messageId): consumers dedupe on it, so a re-publish is harmless. */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'event_name', type: 'varchar', length: 100 })
  eventName: string;

  @Column({ type: 'jsonb' })
  // any, not unknown: TypeORM's insert() typing rejects Record<string, unknown>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: Record<string, any>;

  /**
   * Insert order, the relay publishes by it. created_at can't order events: it is the
   * transaction start, so every event of one transaction has the same value.
   * bigint comes back from pg as a string.
   */
  @Column({ type: 'bigint' })
  @Generated('increment')
  seq: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  /** Correlation id of the action that caused the event; published as the AMQP correlationId. */
  @Column({ name: 'correlation_id', type: 'varchar', length: 64, nullable: true })
  correlationId: string | null;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ name: 'last_error', type: 'varchar', length: 500, nullable: true })
  lastError: string | null;
}
