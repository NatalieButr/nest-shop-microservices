import { MessagingModule, OutboxModule } from '@app/common';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentGateway } from './payment-gateway';
import { PaymentReconcileJob } from './payment-reconcile.job';
import { Payment } from './payment.entity';
import { PaymentsEventsController } from './payments-events.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [TypeOrmModule.forFeature([Payment]), MessagingModule, OutboxModule],
  controllers: [PaymentsEventsController],
  providers: [PaymentsService, PaymentGateway, PaymentReconcileJob],
})
export class PaymentsModule {}
