import { eventConsumerOptions, QUEUES } from '@app/common';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  // Hybrid app: HTTP for the gateway + RabbitMQ consumer for payment.* events (handlers arrive in step 4).
  app.connectMicroservice(eventConsumerOptions(config.getOrThrow<string>('RABBITMQ_URL'), QUEUES.ORDERS), {
    inheritAppConfig: true,
  });
  await app.startAllMicroservices();

  const port = config.get<number>('ORDERS_PORT', 3002);
  await app.listen(port);
  Logger.log(`orders-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
