import { IdempotencyService, ProcessedEvent } from '@app/common';
import { randomUUID } from 'crypto';
import { NOTIFICATIONS_DATABASE } from '../../apps/notifications/src/database/database';
import { createTestDatabase, TestDatabase } from './support/test-database';

describe('IdempotencyService.runOnce (PostgreSQL)', () => {
  let db: TestDatabase;
  let service: IdempotencyService;

  beforeAll(async () => {
    db = await createTestDatabase(NOTIFICATIONS_DATABASE);
    service = new IdempotencyService(db.dataSource);
  });

  afterAll(() => db.drop());

  it('runs the work once per eventId and skips a redelivery', async () => {
    const eventId = randomUUID();
    const work = jest.fn(async () => {});

    await expect(service.runOnce(eventId, work)).resolves.toBe(true);
    await expect(service.runOnce(eventId, work)).resolves.toBe(false);

    expect(work).toHaveBeenCalledTimes(1);
  });

  it('rolls back the marker when the work fails, so a retry runs it again', async () => {
    const eventId = randomUUID();

    await expect(
      service.runOnce(eventId, async () => {
        throw new Error('SMTP is down');
      }),
    ).rejects.toThrow('SMTP is down');
    expect(await db.dataSource.getRepository(ProcessedEvent).existsBy({ eventId })).toBe(false);

    const retry = jest.fn(async () => {});
    await expect(service.runOnce(eventId, retry)).resolves.toBe(true);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('lets only one of two concurrent deliveries of the same event do the work', async () => {
    const eventId = randomUUID();
    const work = jest.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

    const results = await Promise.all([
      service.runOnce(eventId, work),
      service.runOnce(eventId, work),
    ]);

    expect(results.sort()).toEqual([false, true]);
    expect(work).toHaveBeenCalledTimes(1);
  });
});
