import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HealthController } from './health/health.controller';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('POSTGRES_HOST', 'localhost'),
        port: Number(config.get('POSTGRES_PORT', 5432)),
        username: config.getOrThrow('POSTGRES_USER'),
        password: config.getOrThrow('POSTGRES_PASSWORD'),
        database: config.get('NOTIFICATIONS_DB', 'notifications_db'),
        autoLoadEntities: true,
        // Dev only: creates tables from entities. Will be replaced by migrations later.
        synchronize: config.get('NODE_ENV') !== 'production',
      }),
    }),
    NotificationsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
