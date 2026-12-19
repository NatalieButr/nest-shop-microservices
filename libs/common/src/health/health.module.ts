import { DynamicModule, Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { MessagingModule } from '../messaging/messaging.module';
import { HEALTH_SERVICE_NAME, HealthController } from './health.controller';
import { RabbitMqHealthIndicator } from './rabbitmq.health';

/** Liveness and readiness endpoints for a service with a database and RabbitMQ. */
@Module({})
export class HealthModule {
  static forService(service: string): DynamicModule {
    return {
      module: HealthModule,
      imports: [TerminusModule.forRoot({ errorLogStyle: 'pretty' }), MessagingModule],
      controllers: [HealthController],
      providers: [{ provide: HEALTH_SERVICE_NAME, useValue: service }, RabbitMqHealthIndicator],
    };
  }
}
