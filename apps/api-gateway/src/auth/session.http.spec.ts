import { HttpException, INestApplication, ServiceUnavailableException } from '@nestjs/common';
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
import { REFRESH_COOKIE, SESSION_COOKIE, SessionCookie } from './session-cookie';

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
    refresh: jest.fn(),
    logout: jest.fn(),
    register: jest.fn(),
    findById: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [
            () => ({ JWT_SECRET, JWT_EXPIRES_IN_SECONDS: 900, REFRESH_TOKEN_TTL_SECONDS: 2592000 }),
          ],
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
    usersClient.login.mockResolvedValue({ accessToken: validToken, refreshToken: 'refresh-1' });
    usersClient.refresh.mockResolvedValue({ accessToken: validToken, refreshToken: 'refresh-2' });
    usersClient.logout.mockResolvedValue(undefined);
    usersClient.findById.mockResolvedValue({ ...USER, createdAt: new Date().toISOString() });
  });

  const login = () =>
    fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: USER.email, password: 'super-secret' }),
    });

  const cookieOf = (res: Response, name: string) =>
    res.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`));
  const sessionCookieOf = (res: Response) => cookieOf(res, SESSION_COOKIE);
  const refreshCookieOf = (res: Response) => cookieOf(res, REFRESH_COOKIE);
  const post = (path: string, cookie?: string) =>
    fetch(`${baseUrl}${path}`, { method: 'POST', headers: cookie ? { Cookie: cookie } : {} });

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

      expect(cookie).toMatch(/; Max-Age=900/i);
    });

    it('sets the refresh token as an httpOnly cookie sent only to /api/auth, for 30 days', async () => {
      const cookie = refreshCookieOf(await login());

      expect(cookie).toContain(`${REFRESH_COOKIE}=refresh-1`);
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; Secure/i);
      expect(cookie).toMatch(/; SameSite=Strict/i);
      expect(cookie).toMatch(/; Path=\/api\/auth(;|$)/i);
      expect(cookie).toMatch(/; Max-Age=2592000/i);
    });

    it('still returns the access token in the body for API clients, never the refresh token', async () => {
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

  describe('POST /auth/refresh', () => {
    it('renews both cookies from the refresh cookie', async () => {
      const res = await post('/auth/refresh', `${REFRESH_COOKIE}=refresh-1`);

      expect(res.status).toBe(200);
      expect(usersClient.refresh).toHaveBeenCalledWith('refresh-1');
      expect(sessionCookieOf(res)).toContain(`${SESSION_COOKIE}=${validToken}`);
      expect(refreshCookieOf(res)).toContain(`${REFRESH_COOKIE}=refresh-2`);
      expect(await res.json()).toEqual({ accessToken: validToken });
    });

    it('401 without a refresh cookie, without asking users-service', async () => {
      expect((await post('/auth/refresh')).status).toBe(401);
      expect(usersClient.refresh).not.toHaveBeenCalled();
    });

    it('a rejected refresh token: 401 and both cookies cleared', async () => {
      usersClient.refresh.mockRejectedValue(new HttpException('Invalid refresh token', 401));

      const res = await post('/auth/refresh', `${REFRESH_COOKIE}=stolen`);

      expect(res.status).toBe(401);
      expect(sessionCookieOf(res)).toMatch(/Expires=Thu, 01 Jan 1970/i);
      expect(refreshCookieOf(res)).toMatch(/Expires=Thu, 01 Jan 1970/i);
    });

    // Two tabs refreshed with the same cookie: the other one has just set fresh cookies.
    it('409 (refreshed by a parallel request): passes it on and keeps the cookies', async () => {
      usersClient.refresh.mockRejectedValue(new HttpException('Already refreshed', 409));

      const res = await post('/auth/refresh', `${REFRESH_COOKIE}=refresh-1`);

      expect(res.status).toBe(409);
      expect(res.headers.get('set-cookie')).toBeNull();
    });

    it('users-service down: 503 and the cookies are kept (the session may be fine)', async () => {
      usersClient.refresh.mockRejectedValue(new ServiceUnavailableException());

      const res = await post('/auth/refresh', `${REFRESH_COOKIE}=refresh-1`);

      expect(res.status).toBe(503);
      expect(res.headers.get('set-cookie')).toBeNull();
    });
  });

  describe('POST /auth/logout', () => {
    it('revokes the session in users-service and clears both cookies (same paths, expired)', async () => {
      const res = await post(
        '/auth/logout',
        `${SESSION_COOKIE}=${validToken}; ${REFRESH_COOKIE}=refresh-1`,
      );

      expect(res.status).toBe(204);
      expect(usersClient.logout).toHaveBeenCalledWith('refresh-1');
      expect(sessionCookieOf(res)).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
      expect(sessionCookieOf(res)).toMatch(/; Path=\/api(;|$)/i);
      expect(refreshCookieOf(res)).toMatch(/; Path=\/api\/auth(;|$)/i);
      expect(refreshCookieOf(res)).toMatch(/Expires=Thu, 01 Jan 1970/i);
    });

    it('still signs out when users-service is down', async () => {
      usersClient.logout.mockRejectedValue(new Error('unavailable'));

      const res = await post('/auth/logout', `${REFRESH_COOKIE}=refresh-1`);

      expect(res.status).toBe(204);
      expect(refreshCookieOf(res)).toMatch(/Expires=Thu, 01 Jan 1970/i);
    });

    it('works without a session too (idempotent)', async () => {
      expect((await post('/auth/logout')).status).toBe(204);
      expect(usersClient.logout).not.toHaveBeenCalled();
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
