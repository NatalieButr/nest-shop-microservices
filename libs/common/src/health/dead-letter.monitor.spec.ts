import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthIndicatorService } from '@nestjs/terminus';
import { EventPublisher } from '../messaging/event-publisher.service';
import { DeadLetterMonitor } from './dead-letter.monitor';

describe('DeadLetterMonitor', () => {
  let publisher: { isConnected: jest.Mock<boolean, []>; messageCount: jest.Mock };
  let error: jest.SpyInstance;

  const monitor = (env: Record<string, unknown> = {}) =>
    new DeadLetterMonitor(
      'payments_queue',
      publisher as unknown as EventPublisher,
      new HealthIndicatorService(),
      new ConfigService(env),
    );

  beforeEach(() => {
    publisher = { isConnected: jest.fn(() => true), messageCount: jest.fn().mockResolvedValue(0) };
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("counts the messages in the service's DLQ", async () => {
    publisher.messageCount.mockResolvedValue(3);

    expect(await monitor().count()).toBe(3);
    expect(publisher.messageCount).toHaveBeenCalledWith('payments_queue.dlq');
  });

  it('logs an ERROR naming the queue while the DLQ is not empty', async () => {
    publisher.messageCount.mockResolvedValue(2);

    await monitor().check();

    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('2 message(s) in payments_queue.dlq'),
    );
  });

  it('stays quiet when the DLQ is empty', async () => {
    await monitor().check();

    expect(error).not.toHaveBeenCalled();
  });

  it('does not ask RabbitMQ while disconnected (the rabbitmq indicator reports that)', async () => {
    publisher.isConnected.mockReturnValue(false);

    expect(await monitor().count()).toBeNull();
    expect(publisher.messageCount).not.toHaveBeenCalled();
  });

  it('reports null instead of failing when the check itself fails', async () => {
    publisher.messageCount.mockRejectedValue(new Error('channel closed'));

    expect(await monitor().count()).toBeNull();
  });

  it('is informational in readiness: always up, with the queue and the count', async () => {
    publisher.messageCount.mockResolvedValue(5);

    expect(await monitor().isHealthy('deadLetters')).toEqual({
      deadLetters: { status: 'up', queue: 'payments_queue.dlq', messages: 5 },
    });
  });

  it('checks every DLQ_CHECK_MS after bootstrap and stops on shutdown', async () => {
    jest.useFakeTimers();
    const deadLetters = monitor({ DLQ_CHECK_MS: 1000 });

    deadLetters.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(2000);
    deadLetters.onApplicationShutdown();
    await jest.advanceTimersByTimeAsync(2000);

    expect(publisher.messageCount).toHaveBeenCalledTimes(2);
  });
});
