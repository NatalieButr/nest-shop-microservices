import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RmqOptions, Transport } from '@nestjs/microservices';
import { connect } from 'amqplib';
import { ConsumerQueue, QUEUE_BINDINGS } from '../constants/queues';
import { EVENTS_EXCHANGE } from '../constants/events';
import { EventAckInterceptor } from './event-ack.interceptor';
import { EventPublisher } from './event-publisher.service';
import {
  deadLetterQueueName,
  DEFAULT_RETRY_OPTIONS,
  RetryOptions,
  retryQueueName,
} from './retry-policy';

/**
 * RMQ transport options for a service that consumes events.
 * Nest asserts the durable queue, the "events" topic exchange, and binds the queue
 * with the pattern from QUEUE_BINDINGS. Replicas of one service share the queue (competing consumers).
 */
export function eventConsumerOptions(url: string, queue: ConsumerQueue): RmqOptions {
  return {
    transport: Transport.RMQ,
    options: {
      urls: [url],
      queue,
      queueOptions: { durable: true },
      exchange: EVENTS_EXCHANGE,
      exchangeType: 'topic',
      routingKey: QUEUE_BINDINGS[queue],
      // Manual ack: EventAckInterceptor acks after the handler finishes, so a crash mid-handler redelivers.
      noAck: false,
      // At most N unacked messages per consumer: back-pressure instead of flooding a slow service.
      prefetchCount: 10,
    },
  };
}

/**
 * <queue>.retry holds failed messages until their per-message `expiration` (set by EventAckInterceptor),
 * then dead-letters them back to <queue> through the default exchange, so only this service sees the retry.
 * <queue>.dlq keeps messages that exhausted their retries until someone looks at them.
 *
 * No x-message-ttl on the queue on purpose: queue arguments are immutable in RabbitMQ, so changing the delay
 * would make the next assertQueue fail with PRECONDITION_FAILED. A fixed per-message delay keeps the queue FIFO.
 */
export async function assertRetryTopology(url: string, queue: string): Promise<void> {
  const connection = await connect(url);
  try {
    const channel = await connection.createChannel();
    await channel.assertQueue(retryQueueName(queue), {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': queue,
      },
    });
    await channel.assertQueue(deadLetterQueueName(queue), { durable: true });
    await channel.close();
  } finally {
    await connection.close();
  }
}

/**
 * Connects the RMQ consumer to a hybrid app: retry/DLQ queues, manual ack, retries.
 *
 * The interceptor is registered on the app and inherited by the microservice: connectMicroservice()
 * builds the handlers immediately, so interceptors added to the microservice afterwards are ignored.
 * For HTTP requests EventAckInterceptor is a pass-through.
 */
export async function connectEventConsumer(
  app: INestApplication,
  queue: ConsumerQueue,
): Promise<void> {
  const config = app.get(ConfigService);
  const url = config.getOrThrow<string>('RABBITMQ_URL');
  const options: RetryOptions = {
    maxRetries: Number(config.get('EVENT_MAX_RETRIES', DEFAULT_RETRY_OPTIONS.maxRetries)),
    delayMs: Number(config.get('EVENT_RETRY_DELAY_MS', DEFAULT_RETRY_OPTIONS.delayMs)),
  };

  await assertRetryTopology(url, queue);

  const publisher = app.get(EventPublisher);
  app.useGlobalInterceptors(
    new EventAckInterceptor(queue, options, (target, content, copy) =>
      publisher.sendToQueue(target, content, copy),
    ),
  );
  app.connectMicroservice(eventConsumerOptions(url, queue), { inheritAppConfig: true });
}
