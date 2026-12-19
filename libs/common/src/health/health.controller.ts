import { Controller, Get, Inject, Optional } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { DeadLetterMonitor } from './dead-letter.monitor';
import { RabbitMqHealthIndicator } from './rabbitmq.health';

export const HEALTH_SERVICE_NAME = Symbol('HEALTH_SERVICE_NAME');

/**
 * - `GET /health` (liveness): the process answers. Cheap, no dependencies: an orchestrator restarts
 *   the container when it fails, and restarting doesn't fix a database outage.
 * - `GET /health/ready` (readiness): PostgreSQL and RabbitMQ are reachable; 503 otherwise, so
 *   traffic and dependent containers wait instead of getting errors. Consumers also report their
 *   DLQ size (`deadLetters`, informational).
 */
@Controller('health')
export class HealthController {
  constructor(
    @Inject(HEALTH_SERVICE_NAME) private readonly service: string,
    private readonly health: HealthCheckService,
    private readonly database: TypeOrmHealthIndicator,
    private readonly rabbitmq: RabbitMqHealthIndicator,
    @Optional() private readonly deadLetters?: DeadLetterMonitor,
  ) {}

  @Get()
  live() {
    return { status: 'ok', service: this.service, timestamp: new Date().toISOString() };
  }

  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      () => this.database.pingCheck('database', { timeout: 1000 }),
      () => this.rabbitmq.isHealthy('rabbitmq'),
      ...(this.deadLetters ? [() => this.deadLetters!.isHealthy('deadLetters')] : []),
    ]);
  }
}
