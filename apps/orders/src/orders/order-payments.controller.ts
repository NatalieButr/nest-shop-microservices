import { EVENTS, PaymentFailedEvent, PaymentSucceededEvent } from '@app/common';
import { Controller } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { OrdersService } from './orders.service';

/** Saga step: orders reacts to the payment result. */
@Controller()
export class OrderPaymentsController {
  constructor(private readonly ordersService: OrdersService) {}

  @EventPattern(EVENTS.PAYMENT_SUCCEEDED)
  onPaymentSucceeded(@Payload() event: PaymentSucceededEvent): Promise<void> {
    return this.ordersService.markPaid(event.orderId, event.paymentId);
  }

  @EventPattern(EVENTS.PAYMENT_FAILED)
  onPaymentFailed(@Payload() event: PaymentFailedEvent): Promise<void> {
    return this.ordersService.cancel(event.orderId, event.reason);
  }
}
