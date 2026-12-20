import {
  IdempotencyService,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OrderPaidEvent,
  PaymentFailedEvent,
  PaymentRefundedEvent,
  UserRegisteredEvent,
} from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserContact } from '../contacts/user-contact.entity';
import { MailerService } from '../mail/mailer.service';
import {
  EmailMessage,
  orderCancelledEmail,
  orderCreatedEmail,
  orderPaidEmail,
  paymentFailedEmail,
  paymentRefundedEmail,
  welcomeEmail,
} from '../mail/templates';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(UserContact) private readonly contacts: Repository<UserContact>,
    private readonly mailer: MailerService,
    private readonly idempotency: IdempotencyService,
  ) {}

  private async notify(userId: string, message: EmailMessage): Promise<void> {
    const contact = await this.contacts.findOneBy({ userId });
    if (!contact) {
      this.logger.warn(`Unknown user ${userId}: skipping "${message.subject}"`);
      return;
    }
    await this.mailer.send(contact.email, message);
  }

  /**
   * The contact and the marker commit together, and only if the welcome email went out: a failed
   * send rolls both back, so the retry sends it (a committed contact used to make it skip forever).
   */
  async onUserRegistered(event: UserRegisteredEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, async (manager) => {
      await manager.upsert(UserContact, { userId: event.userId, email: event.email }, ['userId']);
      await this.mailer.send(event.email, welcomeEmail(event));
    });
  }

  async onOrderCreated(event: OrderCreatedEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, orderCreatedEmail(event)),
    );
  }

  /** From orders, not payments: a payment for an already cancelled order is refunded, not "paid". */
  async onOrderPaid(event: OrderPaidEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () => this.notify(event.userId, orderPaidEmail(event)));
  }

  async onPaymentFailed(event: PaymentFailedEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, paymentFailedEmail(event)),
    );
  }

  async onOrderCancelled(event: OrderCancelledEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, orderCancelledEmail(event)),
    );
  }

  async onPaymentRefunded(event: PaymentRefundedEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, paymentRefundedEmail(event)),
    );
  }
}
