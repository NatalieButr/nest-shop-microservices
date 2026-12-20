import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { configureApp } from '../app.setup';
import { UsersClient } from '../users/users.client';
import { UsersController } from '../users/users.controller';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './jwt-auth.guard';
import { SESSION_COOKIE, SessionCookie } from './session-cookie';

const JWT_SECRET = 'test-secret';
const USER = { id: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f', email: 'natalie@example.com' };

/**
 * The gateway over real HTTP (cookie-parser, Set-Cookie, guard), users-service replaced by a stub.
 * Node's fetch keeps no cookie jar, so cookies are read from Set-Cookie and sent back by hand.
 */
describe('Session cookie (gateway over HTTP)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let validToken: string;

  const usersClient = {
    login: jest.fn(),
    register: jest.fn(),
    findById: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [() => ({ JWT_SECRET, JWT_EXPIRES_IN_SECONDS: 3600 })],
        }),
        JwtModule.register({ secret: JWT_SECRET }),
        // Not about rate limiting (see auth-throttle.http.spec.ts): high enough to never trigger.
        ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 1_000 }] }),
      ],
      controllers: [AuthController, UsersController],
      providers: [JwtAuthGuard, SessionCookie, { provide: UsersClient, useValue: usersClient }],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0);
    baseUrl = `http://127.0.0.1:${((app.getHttpServer() as Server).address() as AddressInfo).port}/api`;

    validToken = await app.get(JwtService).signAsync({ sub: USER.id, email: USER.email });
  });

  afterAll(() => app.close());

  beforeEach(() => {
    jest.clearAllMocks();
    usersClient.login.mockResolvedValue({ accessToken: validToken });
    usersClient.findById.mockResolvedValue({ ...USER, createdAt: new Date().toISOString() });
  });

  const login = () =>
    fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: USER.email, password: 'super-secret' }),
    });

  const sessionCookieOf = (res: Response) =>
    res.headers.getSetCookie().find((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`));

  const me = (headers: Record<string, string> = {}) => fetch(`${baseUrl}/users/me`, { headers });

  describe('POST /auth/login', () => {
    it('sets the token as an httpOnly, Secure, SameSite=Strict cookie limited to /api', async () => {
      const res = await login();

      expect(res.status).toBe(200);
      const cookie = sessionCookieOf(res);
      expect(cookie).toContain(`${SESSION_COOKIE}=${validToken}`);
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; Secure/i);
      expect(cookie).toMatch(/; SameSite=Strict/i);
      expect(cookie).toMatch(/; Path=\/api(;|$)/i);
    });

    it('lets the cookie expire together with the token', async () => {
      const cookie = sessionCookieOf(await login());

      expect(cookie).toMatch(/; Max-Age=3600/i);
    });

    it('still returns the token in the body for API clients', async () => {
      expect(await (await login()).json()).toEqual({ accessToken: validToken });
    });

    it('sets no cookie when the login fails', async () => {
      usersClient.login.mockRejectedValue(new Error('downstream 401'));

      const res = await login();

      expect(res.ok).toBe(false);
      expect(sessionCookieOf(res)).toBeUndefined();
    });
  });

  describe('protected routes', () => {
    it('accept the session cookie', async () => {
      const res = await me({ Cookie: `${SESSION_COOKIE}=${validToken}` });

      expect(res.status).toBe(200);
      expect(usersClient.findById).toHaveBeenCalledWith(USER.id);
    });

    it('still accept a Bearer token', async () => {
      expect((await me({ Authorization: `Bearer ${validToken}` })).status).toBe(200);
    });

    it('reject a request without a token', async () => {
      expect((await me()).status).toBe(401);
    });

    it('reject an invalid cookie', async () => {
      expect((await me({ Cookie: `${SESSION_COOKIE}=not-a-jwt` })).status).toBe(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('answers 204 and clears the cookie (same path, expired)', async () => {
      const res = await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Cookie: `${SESSION_COOKIE}=${validToken}` },
      });

      expect(res.status).toBe(204);
      const cookie = sessionCookieOf(res);
      expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
      expect(cookie).toMatch(/; Path=\/api(;|$)/i);
      expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/i);
    });

    it('works without a session too (idempotent)', async () => {
      expect((await fetch(`${baseUrl}/auth/logout`, { method: 'POST' })).status).toBe(204);
    });
  });

  describe('security headers (helmet)', () => {
    it('sends CSP, nosniff and frame protection, and hides the framework', async () => {
      const res = await me();

      expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
      expect(res.headers.get('content-security-policy')).not.toContain('upgrade-insecure-requests');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
      expect(res.headers.get('x-powered-by')).toBeNull();
    });

    it("echoes the caller's X-Correlation-Id, or a new one", async () => {
      expect((await me({ 'X-Correlation-Id': 'web-123' })).headers.get('x-correlation-id')).toBe(
        'web-123',
      );
      expect((await me()).headers.get('x-correlation-id')).toMatch(/^[0-9a-f-]{36}$/);
    });
  });
});
