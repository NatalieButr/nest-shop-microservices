import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  const port = app.get(ConfigService).get<number>('USERS_PORT', 3001);
  await app.listen(port);
  Logger.log(`users-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
