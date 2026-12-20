import {
  currentCorrelationId,
  EventPublisher,
  OutboxMessage,
  OutboxRelay,
  OutboxService,
  withCorrelationId,
} from '@app/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { USERS_DATABASE } from '../../apps/users/src/database/database';
import { createTestDatabase, TestDatabase } from './support/test-database';

/** Stands in for RabbitMQ: records what was published, can be told to fail for one event. */
class RecordingPublisher {
  published: string[] = [];
  correlationIds: (string | undefined)[] = [];
  failFor?: string;
  delayMs = 0;

  async publish(_event: string, _data: unknown, eventId: string): Promise<void> {
    if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    if (eventId === this.failFor) throw new Error('broker unavailable');
    this.published.push(eventId);
    this.correlationIds.push(currentCorrelationId());
  }
}

describe('OutboxRelay (PostgreSQL)', () => {
  let db: TestDatabase;
  let outbox: Repository<OutboxMessage>;
  let publisher: RecordingPublisher;

  const relay = (batchSize = 50) =>
    new OutboxRelay(
      db.dataSource,
      publisher as unknown as EventPublisher,
      new ConfigService({ OUTBOX_BATCH_SIZE: batchSize }),
    );

  /** Inserts rows one by one, so created_at (now() of each statement's transaction) increases. */
  async function enqueue(count: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const id = randomUUID();
      await outbox.save(outbox.create({ id, eventName: 'user.registered', payload: { n: i } }));
      ids.push(id);
    }
    return ids;
  }

  beforeAll(async () => {
    db = await createTestDatabase(USERS_DATABASE);
    outbox = db.dataSource.getRepository(OutboxMessage);
  });

  beforeEach(async () => {
    await outbox.clear();
    publisher = new RecordingPublisher();
  });

  afterAll(() => db.drop());

  it('publishes pending rows oldest first, in several batches, and marks them published', async () => {
    const ids = await enqueue(5);

    await relay(2).drain();

    expect(publisher.published).toEqual(ids);
    expect(await outbox.countBy({ publishedAt: IsNull() })).toBe(0);
  });

  it('keeps the insert order of events written in one transaction (same created_at)', async () => {
    const service = new OutboxService(db.dataSource, { kick: () => {} } as unknown as OutboxRelay);
    await service.transaction(async (tx) => {
      for (let n = 0; n < 5; n++) await tx.publish('user.registered', { n });
    });
    // Make the physical row order differ from the insert order, as later updates do:
    // touching the column of the partial index forces new row versions.
    const [first] = await outbox.query<{ id: string }[]>(
      `SELECT id FROM outbox WHERE payload->>'n' = '0'`,
    );
    await outbox.update(first.id, { publishedAt: new Date() });
    await outbox.update(first.id, { publishedAt: null });
    const expected = await outbox.query<{ id: string }[]>(
      `SELECT id FROM outbox ORDER BY payload->'n'`,
    );

    await relay().drain();

    expect(publisher.published).toEqual(expected.map((row) => row.id));
  });

  it('stops at the first failure to keep the order, and records the attempt', async () => {
    const ids = await enqueue(3);
    publisher.failFor = ids[1];

    await relay().drain();

    expect(publisher.published).toEqual([ids[0]]);
    const failed = await outbox.findOneByOrFail({ id: ids[1] });
    expect(failed).toMatchObject({
      publishedAt: null,
      attempts: 1,
      lastError: 'broker unavailable',
    });
    expect(await outbox.findOneByOrFail({ id: ids[2] })).toMatchObject({
      publishedAt: null,
      attempts: 0,
    });

    publisher.failFor = undefined;
    await relay().drain();
    expect(publisher.published).toEqual(ids);
  });

  it('never publishes a row twice when two relays (replicas) run at the same time', async () => {
    const ids = await enqueue(20);
    publisher.delayMs = 5;

    await Promise.all([relay(5).drain(), relay(5).drain(), relay(5).drain()]);

    expect([...publisher.published].sort()).toEqual([...ids].sort());
  });

  describe('correlation id', () => {
    const service = () =>
      new OutboxService(db.dataSource, { kick: () => {} } as unknown as OutboxRelay);

    it("stores the request's id with the event and publishes under it (relay runs outside the request)", async () => {
      await withCorrelationId('req-42', () =>
        service().transaction((tx) => tx.publish('user.registered', { n: 1 })),
      );

      await relay().drain();

      expect((await outbox.find())[0].correlationId).toBe('req-42');
      expect(publisher.correlationIds).toEqual(['req-42']);
    });

    it('outside a request (background job) the event starts its own chain: its id', async () => {
      await service().transaction((tx) => tx.publish('order.cancelled', { n: 1 }));

      await relay().drain();

      const [row] = await outbox.find();
      expect(row.correlationId).toBe(row.id);
      expect(publisher.correlationIds).toEqual([row.id]);
    });
  });
});
