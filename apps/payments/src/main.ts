import {
  AppLogger,
  connectEventConsumer,
  correlationIdMiddleware,
  listenHost,
  MIGRATE_FLAG,
  QUEUES,
  runMigrations,
} from '@app/common';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PAYMENTS_DATABASE } from './database/database';

async function bootstrap() {
  if (process.argv.includes(MIGRATE_FLAG)) {
    await runMigrations(PAYMENTS_DATABASE);
    return;
  }

  const app = await NestFactory.create(AppModule, { logger: new AppLogger('payments') });
  const config = app.get(ConfigService);

  app.use(correlationIdMiddleware);
  app.enableShutdownHooks();

  // No public API: payments only reacts to order.* events. HTTP is kept for the health check.
  await connectEventConsumer(app, QUEUES.PAYMENTS);
  await app.startAllMicroservices();

  const port = config.get<number>('PAYMENTS_PORT', 3003);
  await app.listen(port, listenHost(config));
  Logger.log(`payments-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
