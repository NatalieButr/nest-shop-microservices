import { EVENTS, OrderCancelledEvent, OrderCreatedEvent } from '@app/common';
import { Controller } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsEventsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @EventPattern(EVENTS.ORDER_CREATED)
  onOrderCreated(@Payload() event: OrderCreatedEvent): Promise<void> {
    return this.paymentsService.processOrder(event);
  }

  /**
   * The queue is bound with 'order.*': order.paid arrives too, but payments has nothing to do.
   * An explicit no-op acks it (Nest would drop an unhandled event with a warning).
   */
  @EventPattern(EVENTS.ORDER_PAID)
  onOrderPaid(): void {}

  @EventPattern(EVENTS.ORDER_CANCELLED)
  onOrderCancelled(@Payload() event: OrderCancelledEvent): Promise<void> {
    return this.paymentsService.refundCancelledOrder(event);
  }
}
