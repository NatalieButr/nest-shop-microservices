import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * An event waiting to be published. Written in the same transaction as the business change,
 * so "data saved but event lost" cannot happen. OutboxRelay publishes rows and sets publishedAt.
 */
@Entity('outbox')
@Index('idx_outbox_unpublished', ['createdAt'], { where: 'published_at IS NULL' })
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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ name: 'last_error', type: 'varchar', length: 500, nullable: true })
  lastError: string | null;
}
