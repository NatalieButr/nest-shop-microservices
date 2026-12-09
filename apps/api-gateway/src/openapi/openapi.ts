import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'fs';
import { SESSION_COOKIE } from '../auth/session-cookie';

export const OPENAPI_FLAG = '--openapi';
export const BEARER_AUTH = 'bearer';
export const COOKIE_AUTH = 'session';

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Nest Shop API')
    .setDescription(
      'Public API of the shop, served by the API gateway. ' +
        'Money is in integer cents. Orders are paid asynchronously: a new order is PENDING ' +
        'and becomes PAID or CANCELLED a moment later — poll GET /orders/{id}.',
    )
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, BEARER_AUTH)
    .addCookieAuth(
      SESSION_COOKIE,
      { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE },
      COOKIE_AUTH,
    )
    .build();

  return SwaggerModule.createDocument(app, config, { operationIdFactory });
}

/** `ProductsController.findAll` → `productsFindAll`: short names for generated clients. */
function operationIdFactory(controllerKey: string, methodKey: string): string {
  const resource = controllerKey.replace(/Controller$/, '');
  return `${resource.charAt(0).toLowerCase()}${resource.slice(1)}${methodKey.charAt(0).toUpperCase()}${methodKey.slice(1)}`;
}

/** Swagger UI at /api/docs, the JSON contract at /api/docs/openapi.json. */
export function setupOpenApi(app: INestApplication, document: OpenAPIObject): void {
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs/openapi.json',
  });
}

/** `node main.js --openapi <file>`: writes the contract without starting the server (used by CI). */
export function writeOpenApiDocument(document: OpenAPIObject, file: string): void {
  writeFileSync(file, `${JSON.stringify(document, null, 2)}\n`);
}
