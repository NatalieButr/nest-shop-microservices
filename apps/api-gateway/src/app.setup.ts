import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cookieParser from 'cookie-parser';
import type { Application } from 'express';

/** HTTP setup shared by main.ts and HTTP-level tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');

  // Behind a reverse proxy (nginx in front of the web app) the client IP is in X-Forwarded-For.
  // Trust only the proxy hops you run, or clients can spoof their IP and dodge the rate limit.
  const trustProxy = parseTrustProxy(app.get(ConfigService).get<string>('TRUST_PROXY', ''));
  if (trustProxy !== undefined) {
    (app.getHttpAdapter().getInstance() as Application).set('trust proxy', trustProxy);
  }
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Only for a browser app on another origin (e.g. Angular dev server without a proxy).
  // Comma-separated list; empty = CORS off (same-origin via a reverse proxy needs none).
  const corsOrigins = app.get(ConfigService).get<string>('CORS_ORIGINS', '');
  if (corsOrigins) {
    app.enableCors({ origin: corsOrigins.split(',').map((origin) => origin.trim()) });
  }
}

/** Express `trust proxy`: empty = off, `true`/`false`, a hop count, or addresses/ranges (`uniquelocal`). */
export function parseTrustProxy(value: string): boolean | number | string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (trimmed === 'true' || trimmed === 'false') return trimmed === 'true';
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}
