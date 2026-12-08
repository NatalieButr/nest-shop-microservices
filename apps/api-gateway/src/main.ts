import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import {
  buildOpenApiDocument,
  OPENAPI_FLAG,
  setupOpenApi,
  writeOpenApiDocument,
} from './openapi/openapi';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  configureApp(app);
  app.enableShutdownHooks(); // корректно закрываем соединения при остановке контейнера

  const openApi = buildOpenApiDocument(app);
  const flagIndex = process.argv.indexOf(OPENAPI_FLAG);
  if (flagIndex !== -1) {
    writeOpenApiDocument(openApi, process.argv[flagIndex + 1] ?? 'openapi.json');
    await app.close();
    return;
  }
  setupOpenApi(app, openApi);

  const port = app.get(ConfigService).get<number>('GATEWAY_PORT', 3000);
  await app.listen(port);
  Logger.log(`API Gateway is running on http://localhost:${port}/api`, 'Bootstrap');
}

void bootstrap();
