// class-transformer decorators in shared DTOs need the Reflect metadata API at import time.
import 'reflect-metadata';

export * from './constants/queues';
export * from './constants/events';
export * from './contracts/events.contracts';
export * from './auth/jwt-payload';
export * from './auth/internal-headers';
export * from './dto/auth.dto';
export * from './dto/order.dto';
export * from './messaging/event-publisher.service';
export * from './messaging/event-consumer.options';
export * from './messaging/event-ack.interceptor';
export * from './messaging/retry-policy';
export * from './messaging/messaging.module';
export * from './idempotency/processed-event.entity';
export * from './idempotency/idempotency.service';
export * from './idempotency/idempotency.module';
export * from './idempotency/event-id.decorator';
export * from './outbox/outbox-message.entity';
export * from './outbox/outbox.service';
export * from './outbox/outbox-relay';
export * from './outbox/outbox-cleaner';
export * from './outbox/outbox.module';
export * from './database/postgres-options';
export * from './database/run-migrations';
