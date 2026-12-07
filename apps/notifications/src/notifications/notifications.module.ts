import { IdempotencyModule } from '@app/common';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserContact } from '../contacts/user-contact.entity';
import { MailerService } from '../mail/mailer.service';
import { NotificationsEventsController } from './notifications-events.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [TypeOrmModule.forFeature([UserContact]), IdempotencyModule],
  controllers: [NotificationsEventsController],
  providers: [NotificationsService, MailerService],
})
export class NotificationsModule {}
