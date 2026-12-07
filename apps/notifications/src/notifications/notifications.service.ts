import {
  IdempotencyService,
  OrderCreatedEvent,
  PaymentFailedEvent,
  PaymentSucceededEvent,
  UserRegisteredEvent,
} from '@app/common';
import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserContact } from '../contacts/user-contact.entity';
import { MailerService } from '../mail/mailer.service';
import {
  EmailMessage,
  orderCreatedEmail,
  paymentFailedEmail,
  paymentSucceededEmail,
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

  async onUserRegistered(event: UserRegisteredEvent): Promise<void> {
    try {
      await this.contacts.insert({ userId: event.userId, email: event.email });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        this.logger.debug(`user.registered for ${event.userId} already processed, skipping`);
        return;
      }
      throw error;
    }

    await this.mailer.send(event.email, welcomeEmail(event));
  }

  // TODO(Natalie): step 6b — send at most once per eventId (see the idempotency tests).
  async onOrderCreated(event: OrderCreatedEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, orderCreatedEmail(event)),
    );
  }

  // TODO(Natalie): step 6b — send at most once per eventId (see the idempotency tests).
  async onPaymentSucceeded(event: PaymentSucceededEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, paymentSucceededEmail(event)),
    );
  }

  // TODO(Natalie): step 6b — send at most once per eventId (see the idempotency tests).
  async onPaymentFailed(event: PaymentFailedEvent, eventId: string): Promise<void> {
    await this.idempotency.runOnce(eventId, () =>
      this.notify(event.userId, paymentFailedEmail(event)),
    );
  }
}
