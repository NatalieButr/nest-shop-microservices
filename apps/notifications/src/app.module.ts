import { HealthModule, postgresOptions, QUEUES, validateEnv } from '@app/common';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NOTIFICATIONS_DATABASE } from './database/database';
import { NotificationsModule } from './notifications/notifications.module';
import { NotificationsEnv } from './config/notifications.env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv(NotificationsEnv) }),
    HealthModule.forService('notifications', { consumerQueue: QUEUES.NOTIFICATIONS }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        postgresOptions((key) => config.get(key), NOTIFICATIONS_DATABASE),
    }),
    NotificationsModule,
  ],
})
export class AppModule {}
