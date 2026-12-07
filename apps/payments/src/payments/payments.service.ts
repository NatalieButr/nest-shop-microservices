import {
  EventPublisher,
  EVENTS,
  OrderCreatedEvent,
  PaymentFailedEvent,
  PaymentSucceededEvent,
} from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentGateway } from './payment-gateway';
import { Payment, PaymentStatus } from './payment.entity';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly gateway: PaymentGateway,
    private readonly events: EventPublisher,
  ) {}

  async processOrder(event: OrderCreatedEvent): Promise<void> {
    const chargeResult = await this.gateway.charge(event.userId, event.totalAmount);
    const base = { orderId: event.orderId, userId: event.userId, amount: event.totalAmount };

    if (chargeResult.success) {
      const payment = await this.payments.save(
        this.payments.create({
          ...base,
          status: PaymentStatus.SUCCEEDED,
          transactionId: chargeResult.transactionId,
        }),
      );

      await this.events.publish<PaymentSucceededEvent>(EVENTS.PAYMENT_SUCCEEDED, {
        paymentId: payment.id,
        orderId: payment.orderId,
        userId: payment.userId,
        amount: payment.amount,
        occurredAt: new Date().toISOString(),
      });

      return;
    }

    await this.payments.save(
      this.payments.create({
        ...base,
        status: PaymentStatus.FAILED,
        failureReason: chargeResult.reason,
      }),
    );

    await this.events.publish<PaymentFailedEvent>(EVENTS.PAYMENT_FAILED, {
      orderId: event.orderId,
      userId: event.userId,
      reason: chargeResult.reason,
      occurredAt: new Date().toISOString(),
    });
  }
}
