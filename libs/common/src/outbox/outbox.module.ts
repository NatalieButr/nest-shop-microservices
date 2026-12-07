import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessagingModule } from '../messaging/messaging.module';
import { OutboxMessage } from './outbox-message.entity';
import { OutboxRelay } from './outbox-relay';
import { OutboxService } from './outbox.service';

/** Import in a module that publishes events: adds the outbox table (autoLoadEntities), OutboxService and the relay. */
@Module({
  imports: [TypeOrmModule.forFeature([OutboxMessage]), MessagingModule],
  providers: [OutboxService, OutboxRelay],
  exports: [OutboxService],
})
export class OutboxModule {}
