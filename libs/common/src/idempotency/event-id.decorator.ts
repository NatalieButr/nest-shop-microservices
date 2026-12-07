import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RmqContext } from '@nestjs/microservices';
import type { Message } from 'amqplib';
import { NonRetriableError } from '../messaging/retry-policy';

/** Event handler parameter: the eventId (AMQP messageId) set by EventPublisher. */
export const EventId = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const message = context.switchToRpc().getContext<RmqContext>().getMessage() as Message;
  const eventId = message.properties.messageId as string | undefined;
  if (!eventId) {
    // Retrying cannot add an id: send it to the DLQ right away.
    throw new NonRetriableError('Event has no messageId, cannot process it idempotently');
  }
  return eventId;
});
