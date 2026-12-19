import {
  EventId,
  EVENTS,
  OrderCancelledEvent,
  OrderCreatedEvent,
  PaymentFailedEvent,
  PaymentRefundedEvent,
  PaymentSucceededEvent,
  UserRegisteredEvent,
} from '@app/common';
import { Controller } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { NotificationsService } from './notifications.service';

@Controller()
export class NotificationsEventsController {
  constructor(private readonly notifications: NotificationsService) {}

  @EventPattern(EVENTS.USER_REGISTERED)
  onUserRegistered(@Payload() event: UserRegisteredEvent): Promise<void> {
    return this.notifications.onUserRegistered(event);
  }

  @EventPattern(EVENTS.ORDER_CREATED)
  onOrderCreated(@Payload() event: OrderCreatedEvent, @EventId() eventId: string): Promise<void> {
    return this.notifications.onOrderCreated(event, eventId);
  }

  @EventPattern(EVENTS.PAYMENT_SUCCEEDED)
  onPaymentSucceeded(
    @Payload() event: PaymentSucceededEvent,
    @EventId() eventId: string,
  ): Promise<void> {
    return this.notifications.onPaymentSucceeded(event, eventId);
  }

  @EventPattern(EVENTS.PAYMENT_FAILED)
  onPaymentFailed(@Payload() event: PaymentFailedEvent, @EventId() eventId: string): Promise<void> {
    return this.notifications.onPaymentFailed(event, eventId);
  }

  @EventPattern(EVENTS.ORDER_CANCELLED)
  onOrderCancelled(
    @Payload() event: OrderCancelledEvent,
    @EventId() eventId: string,
  ): Promise<void> {
    return this.notifications.onOrderCancelled(event, eventId);
  }

  @EventPattern(EVENTS.PAYMENT_REFUNDED)
  onPaymentRefunded(
    @Payload() event: PaymentRefundedEvent,
    @EventId() eventId: string,
  ): Promise<void> {
    return this.notifications.onPaymentRefunded(event, eventId);
  }
}
