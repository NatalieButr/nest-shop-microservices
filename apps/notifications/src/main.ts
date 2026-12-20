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
import { NOTIFICATIONS_DATABASE } from './database/database';

async function bootstrap() {
  if (process.argv.includes(MIGRATE_FLAG)) {
    await runMigrations(NOTIFICATIONS_DATABASE);
    return;
  }

  const app = await NestFactory.create(AppModule, { logger: new AppLogger('notifications') });
  const config = app.get(ConfigService);

  app.use(correlationIdMiddleware);
  app.enableShutdownHooks();

  // Subscribed to every event ("#"): user.registered feeds the local contacts projection, the rest trigger emails.
  await connectEventConsumer(app, QUEUES.NOTIFICATIONS);
  await app.startAllMicroservices();

  const port = config.get<number>('NOTIFICATIONS_PORT', 3004);
  await app.listen(port, listenHost(config));
  Logger.log(`notifications-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
