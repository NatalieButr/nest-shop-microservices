import {
  AppLogger,
  connectEventConsumer,
  correlationIdMiddleware,
  listenHost,
  MIGRATE_FLAG,
  QUEUES,
  runMigrations,
} from '@app/common';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ORDERS_DATABASE } from './database/database';

async function bootstrap() {
  if (process.argv.includes(MIGRATE_FLAG)) {
    await runMigrations(ORDERS_DATABASE);
    return;
  }

  const app = await NestFactory.create(AppModule, { logger: new AppLogger('orders') });
  const config = app.get(ConfigService);

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.use(correlationIdMiddleware);
  app.enableShutdownHooks();

  // Hybrid app: HTTP for the gateway + RabbitMQ consumer for payment.* events.
  await connectEventConsumer(app, QUEUES.ORDERS);
  await app.startAllMicroservices();

  const port = config.get<number>('ORDERS_PORT', 3002);
  await app.listen(port, listenHost(config));
  Logger.log(`orders-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
