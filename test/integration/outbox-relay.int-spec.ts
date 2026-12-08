import { EventPublisher, OutboxMessage, OutboxRelay } from '@app/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { USERS_DATABASE } from '../../apps/users/src/database/database';
import { createTestDatabase, TestDatabase } from './support/test-database';

/** Stands in for RabbitMQ: records what was published, can be told to fail for one event. */
class RecordingPublisher {
  published: string[] = [];
  failFor?: string;
  delayMs = 0;

  async publish(_event: string, _data: unknown, eventId: string): Promise<void> {
    if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    if (eventId === this.failFor) throw new Error('broker unavailable');
    this.published.push(eventId);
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
});
