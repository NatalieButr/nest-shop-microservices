import { RmqOptions, Transport } from '@nestjs/microservices';
import { ConsumerQueue, QUEUE_BINDINGS } from '../constants/queues';
import { EVENTS_EXCHANGE } from '../constants/events';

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
      // Auto-ack for now; manual ack + retries + DLQ come in step 6.
    },
  };
}
