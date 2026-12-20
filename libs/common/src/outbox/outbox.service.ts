import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { EventName } from '../constants/events';
import { currentCorrelationId } from '../correlation/correlation';
import { OutboxMessage } from './outbox-message.entity';
import { OutboxRelay } from './outbox-relay';

export interface OutboxTransaction {
  /** Use it for every DB write that must be atomic with the events. */
  manager: EntityManager;
  /** Stores the event in the outbox table inside this transaction. It is sent to RabbitMQ after commit. */
  publish<T>(event: EventName, data: T): Promise<void>;
}

@Injectable()
export class OutboxService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly relay: OutboxRelay,
  ) {}

  /**
   * Runs `work` in one DB transaction. Business writes through `tx.manager` and events through
   * `tx.publish` commit or roll back together.
   */
  async transaction<R>(work: (tx: OutboxTransaction) => Promise<R>): Promise<R> {
    const result = await this.dataSource.transaction((manager) =>
      work({
        manager,
        publish: async (event, data) => {
          const id = randomUUID();
          await manager.insert(OutboxMessage, {
            id,
            eventName: event,
            payload: data as OutboxMessage['payload'],
            // Background jobs have no request: their event starts a new chain, named after itself.
            correlationId: currentCorrelationId() ?? id,
          });
        },
      }),
    );
    this.relay.kick();
    return result;
  }
}
