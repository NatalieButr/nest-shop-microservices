import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // выкидывает поля, которых нет в DTO
      forbidNonWhitelisted: true, // а лучше — сразу 400 на лишние поля
      transform: true, // превращает plain object в экземпляр DTO
    }),
  );
  app.enableShutdownHooks(); // корректно закрываем соединения при остановке контейнера

  const port = app.get(ConfigService).get<number>('GATEWAY_PORT', 3000);
  await app.listen(port);
  Logger.log(`API Gateway is running on http://localhost:${port}/api`, 'Bootstrap');
}

void bootstrap();
