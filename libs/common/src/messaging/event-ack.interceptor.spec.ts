import { CallHandler, ExecutionContext } from '@nestjs/common';
import { RmqContext } from '@nestjs/microservices';
import { lastValueFrom, of, throwError } from 'rxjs';
import { EventAckInterceptor } from './event-ack.interceptor';
import { decideOnFailure, NonRetriableError, RETRY_COUNT_HEADER } from './retry-policy';

const OPTIONS = { maxRetries: 3, delayMs: 5000 };

describe('decideOnFailure', () => {
  it('retries the first failure', () => {
    expect(decideOnFailure(undefined, new Error('boom'), OPTIONS)).toEqual({
      action: 'retry',
      retryCount: 1,
    });
  });

  it('retries while retries are left', () => {
    expect(decideOnFailure({ [RETRY_COUNT_HEADER]: 2 }, new Error('boom'), OPTIONS)).toEqual({
      action: 'retry',
      retryCount: 3,
    });
  });

  it('dead-letters after maxRetries retries (1 attempt + 3 retries)', () => {
    expect(decideOnFailure({ [RETRY_COUNT_HEADER]: 3 }, new Error('boom'), OPTIONS)).toEqual({
      action: 'dead-letter',
      retryCount: 4,
    });
  });

  it('dead-letters a NonRetriableError right away', () => {
    expect(decideOnFailure(undefined, new NonRetriableError('bad payload'), OPTIONS).action).toBe(
      'dead-letter',
    );
  });

  it('treats a garbage header as zero retries', () => {
    expect(
      decideOnFailure({ [RETRY_COUNT_HEADER]: 'oops' }, new Error('boom'), OPTIONS).retryCount,
    ).toBe(1);
  });
});

describe('EventAckInterceptor', () => {
  const interceptor = new EventAckInterceptor('orders_queue', OPTIONS);
  let channel: { ack: jest.Mock; sendToQueue: jest.Mock };
  const message = {
    content: Buffer.from('{"pattern":"payment.succeeded","data":{}}'),
    properties: {
      contentType: 'application/json',
      messageId: 'evt-1',
      headers: { [RETRY_COUNT_HEADER]: 1 },
    },
  };

  const rpcContext = (msg = message) =>
    ({
      getType: () => 'rpc',
      switchToRpc: () => ({
        getContext: () => new RmqContext([msg, channel, 'payment.succeeded']),
      }),
    }) as unknown as ExecutionContext;

  const run = (handler: CallHandler['handle'], msg = message) =>
    lastValueFrom(interceptor.intercept(rpcContext(msg), { handle: handler }));

  beforeEach(() => {
    channel = { ack: jest.fn(), sendToQueue: jest.fn() };
  });

  it('acks once when the handler succeeds', async () => {
    await run(() => of(undefined));

    expect(channel.ack).toHaveBeenCalledTimes(1);
    expect(channel.ack).toHaveBeenCalledWith(message);
    expect(channel.sendToQueue).not.toHaveBeenCalled();
  });

  it('on failure: copies the message to the retry queue with an incremented counter, then acks', async () => {
    await run(() => throwError(() => new Error('db is down')));

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      'orders_queue.retry',
      message.content,
      expect.objectContaining({
        persistent: true,
        messageId: 'evt-1',
        expiration: '5000',
        headers: expect.objectContaining({ [RETRY_COUNT_HEADER]: 2, 'x-last-error': 'db is down' }),
      }),
    );
    expect(channel.ack).toHaveBeenCalledTimes(1);
  });

  it('sends the message to the DLQ when retries are exhausted', async () => {
    const exhausted = {
      ...message,
      properties: { ...message.properties, headers: { [RETRY_COUNT_HEADER]: 3 } },
    };

    await run(() => throwError(() => new Error('still down')), exhausted);

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      'orders_queue.dlq',
      message.content,
      expect.anything(),
    );
    expect(channel.ack).toHaveBeenCalledTimes(1);
  });

  it('does not let the error escape (the consumer keeps running)', async () => {
    await expect(run(() => throwError(() => new Error('boom')))).resolves.toBeUndefined();
  });

  it('passes HTTP requests through untouched', async () => {
    const http = { getType: () => 'http' } as unknown as ExecutionContext;

    await expect(
      lastValueFrom(interceptor.intercept(http, { handle: () => of('ok') })),
    ).resolves.toBe('ok');
    expect(channel.ack).not.toHaveBeenCalled();
  });
});
