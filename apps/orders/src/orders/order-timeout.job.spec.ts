import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderTimeoutJob } from './order-timeout.job';
import { OrdersService } from './orders.service';

describe('OrderTimeoutJob', () => {
  const NOW = new Date('2026-12-19T12:00:00.000Z');
  let cancelExpired: jest.Mock<Promise<number>, [Date, number]>;

  const job = (env: Record<string, unknown> = {}) =>
    new OrderTimeoutJob(
      { cancelExpired } as unknown as OrdersService,
      new ConfigService({ ORDER_PAYMENT_TIMEOUT_MS: 300000, ORDER_TIMEOUT_BATCH_SIZE: 2, ...env }),
    );

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    cancelExpired = jest.fn<Promise<number>, [Date, number]>().mockResolvedValue(0);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('cancels orders older than the payment timeout, in batches of the configured size', async () => {
    await job().run();

    expect(cancelExpired).toHaveBeenCalledWith(new Date('2026-12-19T11:55:00.000Z'), 2);
  });

  it('keeps going while batches are full and stops after a partial one', async () => {
    cancelExpired.mockResolvedValueOnce(2).mockResolvedValueOnce(2).mockResolvedValueOnce(1);

    await job().run();

    expect(cancelExpired).toHaveBeenCalledTimes(3);
  });

  it('uses the same cutoff for every batch of one pass', async () => {
    cancelExpired.mockResolvedValueOnce(2).mockResolvedValueOnce(0);

    await job().run();

    const [first, second] = cancelExpired.mock.calls.map(([cutoff]) => cutoff.getTime());
    expect(second).toBe(first);
  });

  it('does not throw when a pass fails, and runs again next time', async () => {
    cancelExpired.mockRejectedValueOnce(new Error('db down'));
    const timeoutJob = job();

    await expect(timeoutJob.run()).resolves.toBeUndefined();
    await timeoutJob.run();

    expect(cancelExpired).toHaveBeenCalledTimes(2);
  });

  it('skips a pass while the previous one is still running', async () => {
    let finish!: (cancelled: number) => void;
    cancelExpired.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const timeoutJob = job();

    const first = timeoutJob.run();
    await timeoutJob.run();
    finish(0);
    await first;

    expect(cancelExpired).toHaveBeenCalledTimes(1);
  });

  it('runs every ORDER_TIMEOUT_CHECK_MS after bootstrap and stops on shutdown', async () => {
    const timeoutJob = job({ ORDER_TIMEOUT_CHECK_MS: 1000 });
    timeoutJob.onApplicationBootstrap();

    await jest.advanceTimersByTimeAsync(3000);
    timeoutJob.onApplicationShutdown();
    await jest.advanceTimersByTimeAsync(3000);

    expect(cancelExpired).toHaveBeenCalledTimes(3);
  });

  it.each(['ORDER_PAYMENT_TIMEOUT_MS', 'ORDER_TIMEOUT_CHECK_MS', 'ORDER_TIMEOUT_BATCH_SIZE'])(
    'refuses a non-positive %s',
    (key) => {
      expect(() => job({ [key]: 0 })).toThrow(`${key} must be a positive integer`);
    },
  );
});
