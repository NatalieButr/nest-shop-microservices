import {
  AppLogger,
  correlationIdMiddleware,
  listenHost,
  MIGRATE_FLAG,
  runMigrations,
} from '@app/common';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { USERS_DATABASE } from './database/database';

async function bootstrap() {
  if (process.argv.includes(MIGRATE_FLAG)) {
    await runMigrations(USERS_DATABASE);
    return;
  }

  const app = await NestFactory.create(AppModule, { logger: new AppLogger('users') });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.use(correlationIdMiddleware);
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  const port = config.get<number>('USERS_PORT', 3001);
  await app.listen(port, listenHost(config));
  Logger.log(`users-service is running on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
