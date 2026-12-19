import { HealthModule, postgresOptions, QUEUES, validateEnv } from '@app/common';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ORDERS_DATABASE } from './database/database';
import { OrdersModule } from './orders/orders.module';
import { ProductsModule } from './products/products.module';
import { OrdersEnv } from './config/orders.env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv(OrdersEnv) }),
    HealthModule.forService('orders', { consumerQueue: QUEUES.ORDERS }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        postgresOptions((key) => config.get(key), ORDERS_DATABASE),
    }),
    ProductsModule,
    OrdersModule,
  ],
})
export class AppModule {}
