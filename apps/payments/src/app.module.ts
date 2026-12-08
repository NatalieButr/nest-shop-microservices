import { postgresOptions } from '@app/common';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PAYMENTS_DATABASE } from './database/database';
import { HealthController } from './health/health.controller';
import { PaymentsModule } from './payments/payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        postgresOptions((key) => config.get(key), PAYMENTS_DATABASE),
    }),
    PaymentsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
