import { connectEventConsumer, QUEUES } from '@app/common';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.enableShutdownHooks();

  // Subscribed to every event ("#"): user.registered feeds the local contacts projection, the rest trigger emails.
  await connectEventConsumer(app, QUEUES.NOTIFICATIONS);
  await app.startAllMicroservices();

  const port = config.get<number>('NOTIFICATIONS_PORT', 3004);
  await app.listen(port);
  Logger.log(`notifications-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
