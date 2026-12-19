import { DynamicModule, Module, Provider } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { ConsumerQueue } from '../constants/queues';
import { MessagingModule } from '../messaging/messaging.module';
import { DEAD_LETTER_QUEUE, DeadLetterMonitor } from './dead-letter.monitor';
import { HEALTH_SERVICE_NAME, HealthController } from './health.controller';
import { RabbitMqHealthIndicator } from './rabbitmq.health';

export interface HealthOptions {
  /** The service's consumer queue: its DLQ is watched (DeadLetterMonitor). */
  consumerQueue?: ConsumerQueue;
}

/** Liveness and readiness endpoints for a service with a database and RabbitMQ. */
@Module({})
export class HealthModule {
  static forService(service: string, options: HealthOptions = {}): DynamicModule {
    const providers: Provider[] = [
      { provide: HEALTH_SERVICE_NAME, useValue: service },
      RabbitMqHealthIndicator,
    ];
    if (options.consumerQueue) {
      providers.push(
        { provide: DEAD_LETTER_QUEUE, useValue: options.consumerQueue },
        DeadLetterMonitor,
      );
    }
    return {
      module: HealthModule,
      imports: [TerminusModule.forRoot({ errorLogStyle: 'pretty' }), MessagingModule],
      controllers: [HealthController],
      providers,
    };
  }
}
