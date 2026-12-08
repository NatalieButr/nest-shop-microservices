import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cookieParser from 'cookie-parser';

/** HTTP setup shared by main.ts and HTTP-level tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // выкидывает поля, которых нет в DTO
      forbidNonWhitelisted: true, // а лучше — сразу 400 на лишние поля
      transform: true, // превращает plain object в экземпляр DTO
    }),
  );

  // Only for a browser app on another origin (e.g. Angular dev server without a proxy).
  // Comma-separated list; empty = CORS off (same-origin via a reverse proxy needs none).
  const corsOrigins = app.get(ConfigService).get<string>('CORS_ORIGINS', '');
  if (corsOrigins) {
    app.enableCors({ origin: corsOrigins.split(',').map((origin) => origin.trim()) });
  }
}
