import { INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { configureApp, isSwaggerEnabled, parseTrustProxy } from '../app.setup';
import { UsersClient } from '../users/users.client';
import { TOO_MANY_ATTEMPTS } from './auth-throttle';
import { AuthController } from './auth.controller';
import { SessionCookie } from './session-cookie';

const LIMIT = 3;
const CREDENTIALS = { email: 'natalie@example.com', password: 'super-secret' };

/** Rate limit on login/register over real HTTP; users-service replaced by a stub. */
describe('Auth rate limit (gateway over HTTP)', () => {
  const usersClient = { login: jest.fn(), register: jest.fn() };

  async function start(env: Record<string, string> = {}) {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [() => ({ JWT_EXPIRES_IN_SECONDS: 3600, ...env })],
        }),
        // Same shape as AppModule; a fresh module per test = fresh counters.
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: 60_000, limit: LIMIT }],
          errorMessage: TOO_MANY_ATTEMPTS,
        }),
      ],
      controllers: [AuthController],
      providers: [SessionCookie, { provide: UsersClient, useValue: usersClient }],
    }).compile();

    const app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.listen(0);
    const port = ((app.getHttpServer() as Server).address() as AddressInfo).port;
    return { app, baseUrl: `http://127.0.0.1:${port}/api` };
  }

  let app: INestApplication;
  let baseUrl: string;

  const post = (path: string, headers: Record<string, string> = {}, body: object = CREDENTIALS) =>
    fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });

  const statuses = async (count: number, send: () => Promise<Response>) => {
    const result: number[] = [];
    for (let i = 0; i < count; i++) result.push((await send()).status);
    return result;
  };

  beforeEach(() => {
    usersClient.login.mockResolvedValue({ accessToken: 'token' });
    usersClient.register.mockResolvedValue({ id: 'u1', email: CREDENTIALS.email });
  });

  afterEach(() => app?.close());

  describe('without a trusted proxy', () => {
    beforeEach(async () => ({ app, baseUrl } = await start()));

    it(`answers 429 after ${LIMIT} logins from one address, without calling users-service`, async () => {
      expect(await statuses(LIMIT + 1, () => post('/auth/login'))).toEqual([200, 200, 200, 429]);
      expect(usersClient.login).toHaveBeenCalledTimes(LIMIT);
    });

    it('says when to retry, with a message the web app can show', async () => {
      await statuses(LIMIT, () => post('/auth/login'));

      const res = await post('/auth/login');
      expect(res.status).toBe(429);
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
      expect(await res.json()).toMatchObject({ statusCode: 429, message: TOO_MANY_ATTEMPTS });
    });

    it('counts failed logins too (that is what password guessing looks like)', async () => {
      usersClient.login.mockRejectedValue(
        Object.assign(new Error('Unauthorized'), { status: 401 }),
      );

      const result = await statuses(LIMIT + 1, () => post('/auth/login'));
      expect(result.at(-1)).toBe(429);
    });

    it('counts invalid bodies too: the guard runs before validation', async () => {
      const result = await statuses(LIMIT + 1, () => post('/auth/login', {}, { email: 'nope' }));
      expect(result).toEqual([400, 400, 400, 429]);
    });

    it('keeps separate counters for login and register', async () => {
      await statuses(LIMIT, () => post('/auth/login'));

      expect((await post('/auth/register')).status).toBe(201);
    });

    it('limits register as well', async () => {
      expect((await statuses(LIMIT + 1, () => post('/auth/register'))).at(-1)).toBe(429);
    });

    it('does not limit logout', async () => {
      expect(await statuses(LIMIT + 2, () => post('/auth/logout'))).toEqual(
        Array(LIMIT + 2).fill(204),
      );
    });

    it('ignores X-Forwarded-For: a client cannot reset its counter by faking it', async () => {
      const result = await statuses(LIMIT + 1, () =>
        post('/auth/login', { 'X-Forwarded-For': `203.0.113.${Math.floor(Math.random() * 250)}` }),
      );
      expect(result.at(-1)).toBe(429);
    });
  });

  describe('behind a trusted proxy (TRUST_PROXY=loopback)', () => {
    beforeEach(async () => ({ app, baseUrl } = await start({ TRUST_PROXY: 'loopback' })));

    it('counts each forwarded client IP separately', async () => {
      const alice = { 'X-Forwarded-For': '203.0.113.10' };
      const bob = { 'X-Forwarded-For': '203.0.113.20' };

      expect((await statuses(LIMIT + 1, () => post('/auth/login', alice))).at(-1)).toBe(429);
      expect((await post('/auth/login', bob)).status).toBe(200);
    });
  });
});

describe('parseTrustProxy', () => {
  it.each([
    ['', undefined],
    ['  ', undefined],
    ['true', true],
    ['false', false],
    ['1', 1],
    ['uniquelocal', 'uniquelocal'],
    ['loopback, 10.0.0.0/8', 'loopback, 10.0.0.0/8'],
  ])('%p → %p', (value, expected) => {
    expect(parseTrustProxy(value)).toBe(expected);
  });
});

describe('isSwaggerEnabled', () => {
  const enabled = (env: Record<string, string>) => isSwaggerEnabled(new ConfigService(env));

  it('is on in development', () => expect(enabled({})).toBe(true));
  it('is off in production', () => expect(enabled({ NODE_ENV: 'production' })).toBe(false));
  it('SWAGGER_ENABLED=true turns it on in production', () =>
    expect(enabled({ NODE_ENV: 'production', SWAGGER_ENABLED: 'true' })).toBe(true));
  it('SWAGGER_ENABLED=false turns it off in development', () =>
    expect(enabled({ SWAGGER_ENABLED: 'false' })).toBe(false));
});
