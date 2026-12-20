import { AppLogger, listenHost } from '@app/common';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp, isSwaggerEnabled } from './app.setup';
import {
  buildOpenApiDocument,
  OPENAPI_FLAG,
  setupOpenApi,
  writeOpenApiDocument,
} from './openapi/openapi';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: new AppLogger('api-gateway') });

  configureApp(app);
  app.enableShutdownHooks(); // close connections cleanly when the container stops

  const openApi = buildOpenApiDocument(app);
  const flagIndex = process.argv.indexOf(OPENAPI_FLAG);
  if (flagIndex !== -1) {
    writeOpenApiDocument(openApi, process.argv[flagIndex + 1] ?? 'openapi.json');
    await app.close();
    return;
  }
  const config = app.get(ConfigService);
  if (isSwaggerEnabled(config)) {
    setupOpenApi(app, openApi);
  }

  const port = config.get<number>('GATEWAY_PORT', 3000);
  await app.listen(port, listenHost(config));
  Logger.log(`API Gateway is running on http://localhost:${port}/api`, 'Bootstrap');
}

void bootstrap();
