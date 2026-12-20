import { CallHandler, ExecutionContext, Logger, NestInterceptor } from '@nestjs/common';
import { RmqContext } from '@nestjs/microservices';
import type { Channel, Message, Options } from 'amqplib';
import { catchError, defaultIfEmpty, from, Observable, takeLast, tap } from 'rxjs';
import { withCorrelationId } from '../correlation/correlation';
import {
  deadLetterQueueName,
  decideOnFailure,
  LAST_ERROR_HEADER,
  RETRY_COUNT_HEADER,
  RetryOptions,
  retryQueueName,
} from './retry-policy';

/** Publishes a copy with publisher confirms: resolves once the broker has stored it. */
export type RequeueSender = (
  queue: string,
  content: Buffer,
  options: Options.Publish,
) => Promise<void>;

/**
 * Manual acknowledgement for event handlers (queue consumed with noAck: false):
 * - handler succeeded → ack;
 * - handler failed → publish a copy to <queue>.retry (comes back after a delay) or, when retries
 *   are exhausted, to <queue>.dlq; ack the original only after the broker confirmed the copy.
 *   No confirm (broker down, timeout) → nack with requeue: the original is redelivered, never lost.
 *
 * Copy + ack is not atomic: a crash in between leaves both, so a handler may run twice.
 * That is why handlers must be idempotent (step 6b).
 */
export class EventAckInterceptor implements NestInterceptor {
  private readonly logger = new Logger(EventAckInterceptor.name);

  constructor(
    private readonly queue: string,
    private readonly options: RetryOptions,
    private readonly requeue: RequeueSender,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'rpc') {
      return next.handle();
    }

    const rmq = context.switchToRpc().getContext<RmqContext>();
    const channel = rmq.getChannelRef() as Channel;
    const message = rmq.getMessage() as Message;
    const pattern = rmq.getPattern();

    // The handler and its logs, DB writes and events run under the event's correlation id.
    const handled = withCorrelationId(
      message.properties.correlationId ?? message.properties.messageId,
      () => next.handle(),
    );
    return handled.pipe(
      takeLast(1),
      defaultIfEmpty(undefined),
      tap(() => channel.ack(message)),
      catchError((error: unknown) => from(this.handleFailure(channel, message, pattern, error))),
    );
  }

  private async handleFailure(
    channel: Channel,
    message: Message,
    pattern: string,
    error: unknown,
  ): Promise<undefined> {
    const reason = error instanceof Error ? error.message : String(error);
    const { action, retryCount } = decideOnFailure(message.properties.headers, error, this.options);
    const target =
      action === 'retry' ? retryQueueName(this.queue) : deadLetterQueueName(this.queue);

    const copy: Options.Publish = {
      persistent: true,
      // amqplib types these properties as any.
      contentType: message.properties.contentType as string | undefined,
      // Same event, same id: dedup in the consumer must still recognise the retried copy.
      messageId: message.properties.messageId as string | undefined,
      correlationId: message.properties.correlationId as string | undefined,
      timestamp: message.properties.timestamp as number | undefined,
      // Retry delay; ignored by the DLQ, which has no dead-letter target.
      ...(action === 'retry' && { expiration: String(this.options.delayMs) }),
      headers: {
        ...message.properties.headers,
        [RETRY_COUNT_HEADER]: retryCount,
        [LAST_ERROR_HEADER]: reason.slice(0, 500),
      },
    };
    try {
      await this.requeue(target, message.content, copy);
    } catch (requeueError) {
      channel.nack(message, false, true);
      this.logger.error(
        `${pattern} failed and could not be moved to ${target}, redelivering: ${String(requeueError)}`,
      );
      return undefined;
    }
    channel.ack(message);

    if (action === 'retry') {
      this.logger.warn(
        `${pattern} failed, retry ${retryCount}/${this.options.maxRetries} in ${this.options.delayMs}ms: ${reason}`,
      );
    } else {
      this.logger.error(`${pattern} moved to ${target} after ${retryCount} attempt(s): ${reason}`);
    }
    return undefined;
  }
}
