import { HealthModule, postgresOptions, QUEUES, validateEnv } from '@app/common';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PAYMENTS_DATABASE } from './database/database';
import { PaymentsModule } from './payments/payments.module';
import { PaymentsEnv } from './config/payments.env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv(PaymentsEnv) }),
    HealthModule.forService('payments', { consumerQueue: QUEUES.PAYMENTS }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        postgresOptions((key) => config.get(key), PAYMENTS_DATABASE),
    }),
    PaymentsModule,
  ],
})
export class AppModule {}
