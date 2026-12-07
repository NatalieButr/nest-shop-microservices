import { eventConsumerOptions, QUEUES } from '@app/common';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.enableShutdownHooks();

  // No public API: payments only reacts to order.* events. HTTP is kept for the health check.
  app.connectMicroservice(eventConsumerOptions(config.getOrThrow<string>('RABBITMQ_URL'), QUEUES.PAYMENTS));
  await app.startAllMicroservices();

  const port = config.get<number>('PAYMENTS_PORT', 3003);
  await app.listen(port);
  Logger.log(`payments-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
