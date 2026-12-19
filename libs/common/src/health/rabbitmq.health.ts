import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { EventPublisher } from '../messaging/event-publisher.service';

/** Up while the service's RabbitMQ connection is open (it reconnects by itself after an outage). */
@Injectable()
export class RabbitMqHealthIndicator {
  constructor(
    private readonly indicators: HealthIndicatorService,
    private readonly publisher: EventPublisher,
  ) {}

  isHealthy(key: string) {
    const indicator = this.indicators.check(key);
    return this.publisher.isConnected()
      ? indicator.up()
      : indicator.down({ message: 'Not connected to RabbitMQ' });
  }
}
