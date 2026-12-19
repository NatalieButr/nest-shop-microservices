import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentReconcileJob } from './payment-reconcile.job';
import { PaymentsService, ReconcileResult } from './payments.service';

describe('PaymentReconcileJob', () => {
  const NOW = new Date('2026-12-19T12:00:00.000Z');
  const NOTHING: ReconcileResult = { settled: 0, refunded: 0, failed: 0 };
  let reconcile: jest.Mock<Promise<ReconcileResult>, [Date, number]>;
  let warn: jest.SpyInstance;

  const job = (env: Record<string, unknown> = {}) =>
    new PaymentReconcileJob(
      { reconcile } as unknown as PaymentsService,
      new ConfigService({
        PAYMENT_STALE_AFTER_MS: 120000,
        PAYMENT_RECONCILE_BATCH_SIZE: 25,
        ...env,
      }),
    );

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    reconcile = jest.fn<Promise<ReconcileResult>, [Date, number]>().mockResolvedValue(NOTHING);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('reconciles payments older than PAYMENT_STALE_AFTER_MS, in batches of the configured size', async () => {
    await job().run();

    expect(reconcile).toHaveBeenCalledWith(new Date('2026-12-19T11:58:00.000Z'), 25);
  });

  it('logs what it fixed, and stays quiet when there was nothing to do', async () => {
    await job().run();
    expect(warn).not.toHaveBeenCalled();

    reconcile.mockResolvedValueOnce({ settled: 1, refunded: 2, failed: 0 });
    await job().run();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('settled 1, refunded 2, failed 0'));
  });

  it('does not throw when a pass fails, and runs again next time', async () => {
    reconcile.mockRejectedValueOnce(new Error('db down'));
    const reconcileJob = job();

    await expect(reconcileJob.run()).resolves.toBeUndefined();
    await reconcileJob.run();

    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  it('skips a tick while the previous pass is still running', async () => {
    let finish!: () => void;
    reconcile.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(NOTHING))),
    );
    const reconcileJob = job();

    const first = reconcileJob.run();
    await reconcileJob.run();
    finish();
    await first;

    expect(reconcile).toHaveBeenCalledTimes(1);
  });

  it('runs every PAYMENT_RECONCILE_MS after bootstrap and stops on shutdown', async () => {
    const reconcileJob = job({ PAYMENT_RECONCILE_MS: 1000 });

    reconcileJob.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(3000);
    reconcileJob.onApplicationShutdown();
    await jest.advanceTimersByTimeAsync(3000);

    expect(reconcile).toHaveBeenCalledTimes(3);
  });

  it.each(['PAYMENT_STALE_AFTER_MS', 'PAYMENT_RECONCILE_MS', 'PAYMENT_RECONCILE_BATCH_SIZE'])(
    'refuses to start with an invalid %s',
    (key) => {
      expect(() => job({ [key]: 0 })).toThrow(key);
    },
  );
});
