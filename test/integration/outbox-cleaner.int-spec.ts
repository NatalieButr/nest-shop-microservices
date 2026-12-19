import { OutboxCleaner, OutboxMessage } from '@app/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { USERS_DATABASE } from '../../apps/users/src/database/database';
import { createTestDatabase, TestDatabase } from './support/test-database';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('OutboxCleaner (PostgreSQL)', () => {
  let db: TestDatabase;
  let outbox: Repository<OutboxMessage>;
  const cutoff = new Date(Date.now() - 7 * DAY_MS);

  const cleaner = (batchSize = 1000) =>
    new OutboxCleaner(db.dataSource, new ConfigService({ OUTBOX_CLEANUP_BATCH_SIZE: batchSize }));

  /** Stores a row; publishedAt null = not published yet. */
  async function row(publishedAt: Date | null, createdAt = new Date(Date.now() - 30 * DAY_MS)) {
    const id = randomUUID();
    await outbox.save(
      outbox.create({ id, eventName: 'user.registered', payload: {}, createdAt, publishedAt }),
    );
    return id;
  }

  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
  const remainingIds = async () => (await outbox.find()).map((message) => message.id).sort();

  beforeAll(async () => {
    db = await createTestDatabase(USERS_DATABASE);
    outbox = db.dataSource.getRepository(OutboxMessage);
  });

  beforeEach(() => outbox.clear());

  afterAll(() => db.drop());

  describe('purge', () => {
    it('deletes rows published before the cutoff and keeps the recently published ones', async () => {
      await row(daysAgo(10));
      await row(daysAgo(8));
      const recent = await row(daysAgo(1));

      expect(await cleaner().purge(cutoff)).toBe(2);
      expect(await remainingIds()).toEqual([recent]);
    });

    it('never deletes unpublished rows, however old they are', async () => {
      const waiting = [await row(null, daysAgo(100)), await row(null, daysAgo(1))];
      await row(daysAgo(10));

      expect(await cleaner().purge(cutoff)).toBe(1);
      expect(await remainingIds()).toEqual(waiting.sort());
    });

    it('keeps a row published exactly at the cutoff (strictly older only)', async () => {
      const atCutoff = await row(cutoff);

      expect(await cleaner().purge(cutoff)).toBe(0);
      expect(await remainingIds()).toEqual([atCutoff]);
    });

    it('goes through several batches until nothing old is left', async () => {
      for (let i = 0; i < 5; i++) await row(daysAgo(10 + i));
      const recent = await row(daysAgo(1));

      const purger = cleaner(2);
      const deleteBatch = jest.spyOn(purger, 'deleteBatch');

      expect(await purger.purge(cutoff)).toBe(5);
      expect(await remainingIds()).toEqual([recent]);
      // 2 + 2 + 1: the partial batch shows nothing is left, no extra query.
      expect(deleteBatch).toHaveBeenCalledTimes(3);
    });

    it('returns 0 on an empty outbox', async () => {
      expect(await cleaner().purge(cutoff)).toBe(0);
    });
  });

  describe('deleteBatch', () => {
    it('deletes at most batchSize rows in one call', async () => {
      for (let i = 0; i < 5; i++) await row(daysAgo(10 + i));

      expect(await cleaner(2).deleteBatch(cutoff)).toBe(2);
      expect(await outbox.count()).toBe(3);
    });

    it('returns how many rows it deleted when fewer than batchSize match', async () => {
      await row(daysAgo(10));
      await row(null);

      expect(await cleaner(2).deleteBatch(cutoff)).toBe(1);
      expect(await outbox.count()).toBe(1);
    });
  });

  describe('config and scheduling', () => {
    it.each([0, -1, 1.5, 'abc'])(
      'refuses OUTBOX_CLEANUP_BATCH_SIZE=%p (purge would loop forever on 0)',
      (batchSize) => {
        expect(
          () =>
            new OutboxCleaner(
              db.dataSource,
              new ConfigService({ OUTBOX_CLEANUP_BATCH_SIZE: batchSize }),
            ),
        ).toThrow('OUTBOX_CLEANUP_BATCH_SIZE must be a positive integer');
      },
    );

    it('skips a pass while the previous one is still running', async () => {
      const purger = cleaner();
      let finish!: (deleted: number) => void;
      const purge = jest
        .spyOn(purger, 'purge')
        .mockReturnValue(new Promise<number>((resolve) => (finish = resolve)));

      const first = purger.run();
      await purger.run();
      finish(0);
      await first;
      await purger.run();

      expect(purge).toHaveBeenCalledTimes(2);
    });
  });
});
