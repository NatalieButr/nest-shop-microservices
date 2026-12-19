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

  @EventPattern(EVENTS.ORDER_CANCELLED)
  onOrderCancelled(@Payload() event: OrderCancelledEvent): Promise<void> {
    return this.paymentsService.refundCancelledOrder(event);
  }
}
