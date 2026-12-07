import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AmqpConnectionManager, ChannelWrapper, connect } from 'amqp-connection-manager';
import type { ConfirmChannel } from 'amqplib';
import { EVENTS_EXCHANGE, EventName } from '../constants/events';

/**
 * Publishes domain events to the "events" topic exchange.
 * Routing key = event name, so consumers bind their queues with patterns like "order.*".
 * Message body follows the Nest RMQ format ({ pattern, data }), so @EventPattern handlers can consume it.
 */
@Injectable()
export class EventPublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventPublisher.name);
  private connection: AmqpConnectionManager;
  private channel: ChannelWrapper;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.connection = connect([this.config.getOrThrow<string>('RABBITMQ_URL')]);
    this.connection.on('connect', () => this.logger.log('Connected to RabbitMQ'));
    this.connection.on('disconnect', ({ err }) =>
      this.logger.warn(`Disconnected from RabbitMQ: ${err?.message ?? 'unknown reason'}`),
    );

    this.channel = this.connection.createChannel({
      json: true,
      setup: (channel: ConfirmChannel) =>
        channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true }),
    });
  }

  async publish<T>(event: EventName, data: T): Promise<void> {
    await this.channel.publish(
      EVENTS_EXCHANGE,
      event,
      { pattern: event, data },
      { persistent: true, contentType: 'application/json' },
    );
    this.logger.log(`Published ${event}`);
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }
}
