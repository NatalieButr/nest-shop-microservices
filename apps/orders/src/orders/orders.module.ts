import { MessagingModule, OutboxModule } from '@app/common';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductsModule } from '../products/products.module';
import { Order, OrderItemEntity } from './order.entity';
import { OrderPaymentsController } from './order-payments.controller';
import { OrderTimeoutJob } from './order-timeout.job';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderItemEntity]),
    ProductsModule,
    MessagingModule,
    OutboxModule,
  ],
  controllers: [OrdersController, OrderPaymentsController],
  providers: [OrdersService, OrderTimeoutJob],
})
export class OrdersModule {}
