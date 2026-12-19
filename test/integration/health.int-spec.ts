import { EventPublisher, HealthModule, QUEUES } from '@app/common';
import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { DataSource } from 'typeorm';
import { ORDERS_DATABASE } from '../../apps/orders/src/database/database';
import { createTestDatabase, TestDatabase } from './support/test-database';

/** Liveness and readiness over HTTP, with a real PostgreSQL and a switchable RabbitMQ connection. */
describe('HealthModule (HTTP, PostgreSQL)', () => {
  let db: TestDatabase;
  let app: INestApplication;
  let baseUrl: string;
  const publisher = {
    isConnected: jest.fn(() => true),
    messageCount: jest.fn().mockResolvedValue(0),
  };

  const get = async (path: string) => {
    const response = await fetch(`${baseUrl}${path}`);
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };

  beforeAll(async () => {
    db = await createTestDatabase(ORDERS_DATABASE);
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ ignoreEnvFile: true, isGlobal: true }),
        TypeOrmModule.forRoot({ ...db.dataSource.options, migrationsRun: false }),
        HealthModule.forService('orders', { consumerQueue: QUEUES.ORDERS }),
      ],
    })
      .overrideProvider(EventPublisher)
      .useValue(publisher)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0);
    baseUrl = `http://127.0.0.1:${((app.getHttpServer() as Server).address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await app?.close();
    await db.drop();
  });

  beforeEach(() => publisher.isConnected.mockReturnValue(true));

  it('GET /health/ready: 200 when PostgreSQL and RabbitMQ are up', async () => {
    const { status, body } = await get('/health/ready');

    expect(status).toBe(200);
    expect(body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' }, rabbitmq: { status: 'up' } },
    });
  });

  it('GET /health/ready: reports the DLQ size without failing readiness', async () => {
    publisher.messageCount.mockResolvedValueOnce(4);

    const { status, body } = await get('/health/ready');

    expect(status).toBe(200);
    expect(body).toMatchObject({
      info: { deadLetters: { status: 'up', queue: 'orders_queue.dlq', messages: 4 } },
    });
  });

  it('GET /health/ready: 503 naming RabbitMQ when the connection is down', async () => {
    publisher.isConnected.mockReturnValue(false);

    const { status, body } = await get('/health/ready');

    expect(status).toBe(503);
    expect(body).toMatchObject({
      status: 'error',
      info: { database: { status: 'up' } },
      error: { rabbitmq: { status: 'down', message: 'Not connected to RabbitMQ' } },
    });
  });

  it('GET /health (liveness) stays 200 while a dependency is down', async () => {
    publisher.isConnected.mockReturnValue(false);

    const { status, body } = await get('/health');

    expect(status).toBe(200);
    expect(body).toMatchObject({ status: 'ok', service: 'orders' });
  });

  it('GET /health/ready: 503 naming the database when PostgreSQL is unreachable', async () => {
    await app.get(DataSource).destroy(); // like a lost connection: queries fail

    const { status, body } = await get('/health/ready');

    expect(status).toBe(503);
    expect(body).toMatchObject({ error: { database: { status: 'down' } } });
  });
});
