/**
 * Black-box tests against a running system (`npm run stack:up`), only through the public gateway API.
 * E2E_BASE_URL defaults to the API behind nginx (docker compose publishes only the web app).
 */
import { randomUUID } from 'crypto';
import { CATALOG, DESIGN_KIT, ICON_PACK, WORKSHOP } from '../fixtures/catalog';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:8080/api';

interface Response<T = any> {
  status: number;
  body: T;
}

async function call<T = any>(
  method: string,
  path: string,
  { body, token }: { body?: unknown; token?: string } = {},
): Promise<Response<T>> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : undefined };
}

const newEmail = () => `e2e-${randomUUID()}@example.com`;
const PASSWORD = 'super-secret';

async function registerAndLogin(): Promise<string> {
  const email = newEmail();
  expect(
    (await call('POST', '/auth/register', { body: { email, password: PASSWORD } })).status,
  ).toBe(201);
  const login = await call<{ accessToken: string }>('POST', '/auth/login', {
    body: { email, password: PASSWORD },
  });
  expect(login.status).toBe(200);
  return login.body.accessToken;
}

/** The saga is asynchronous: poll until the order leaves PENDING. */
async function waitForFinalStatus(orderId: string, token: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { body } = await call<{ status: string }>('GET', `/orders/${orderId}`, { token });
    if (body.status !== 'PENDING') return body;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Order ${orderId} is still PENDING after ${timeoutMs} ms`);
}

describe('nest-shop (e2e)', () => {
  it('reports health', async () => {
    expect((await call('GET', '/health')).status).toBe(200);
  });

  describe('auth', () => {
    it('registers, logs in and returns the current user without the password hash', async () => {
      const email = newEmail();
      await call('POST', '/auth/register', { body: { email, password: PASSWORD } });
      const { body: login } = await call('POST', '/auth/login', {
        body: { email, password: PASSWORD },
      });

      const me = await call('GET', '/users/me', { token: login.accessToken });

      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ email });
      expect(me.body).not.toHaveProperty('passwordHash');
    });

    it('keeps the browser session in an httpOnly cookie and ends it on logout', async () => {
      const email = newEmail();
      await call('POST', '/auth/register', { body: { email, password: PASSWORD } });
      const login = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: PASSWORD }),
      });
      const setCookie = login.headers.getSetCookie().find((c) => c.startsWith('access_token='));
      expect(setCookie).toMatch(/HttpOnly/i);
      const cookie = setCookie!.split(';')[0];

      const me = await fetch(`${BASE_URL}/users/me`, { headers: { Cookie: cookie } });
      expect(me.status).toBe(200);
      expect(await me.json()).toMatchObject({ email });

      const logout = await fetch(`${BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookie },
      });
      expect(logout.status).toBe(204);
      const cleared = logout.headers.getSetCookie().find((c) => c.startsWith('access_token='));
      expect(cleared).toMatch(/^access_token=;/);
    });

    it('renews the session with the refresh cookie (rotated) and revokes it on logout', async () => {
      const email = newEmail();
      await call('POST', '/auth/register', { body: { email, password: PASSWORD } });
      const cookieOf = (res: globalThis.Response, name: string) =>
        res.headers
          .getSetCookie()
          .find((c) => c.startsWith(`${name}=`))
          ?.split(';')[0];
      const post = (path: string, cookie: string) =>
        fetch(`${BASE_URL}${path}`, { method: 'POST', headers: { Cookie: cookie } });

      const login = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: PASSWORD }),
      });
      const firstRefresh = cookieOf(login, 'refresh_token')!;
      expect(await login.json()).not.toHaveProperty('refreshToken');

      const renewed = await post('/auth/refresh', firstRefresh);
      expect(renewed.status).toBe(200);
      const access = cookieOf(renewed, 'access_token')!;
      const secondRefresh = cookieOf(renewed, 'refresh_token')!;
      expect(secondRefresh).not.toBe(firstRefresh);
      expect((await fetch(`${BASE_URL}/users/me`, { headers: { Cookie: access } })).status).toBe(
        200,
      );
      // The old refresh token is single-use. Right after the rotation it looks like a second tab
      // racing: 409, no new tokens, the cookies stay. (Reuse later = theft: integration tests.)
      const raced = await post('/auth/refresh', firstRefresh);
      expect(raced.status).toBe(409);
      expect(raced.headers.getSetCookie()).toEqual([]);

      expect((await post('/auth/logout', secondRefresh)).status).toBe(204);
      expect((await post('/auth/refresh', secondRefresh)).status).toBe(401);
    });

    it('rejects a duplicate email with 409', async () => {
      const email = newEmail();
      await call('POST', '/auth/register', { body: { email, password: PASSWORD } });

      const second = await call('POST', '/auth/register', { body: { email, password: PASSWORD } });

      expect(second.status).toBe(409);
    });

    it('answers 201 + 409 (not 500) to two concurrent registrations with the same email', async () => {
      const email = newEmail();
      const register = () =>
        call('POST', '/auth/register', { body: { email, password: PASSWORD } });

      const statuses = (await Promise.all([register(), register()])).map((r) => r.status);

      expect(statuses.sort()).toEqual([201, 409]);
    });

    it('rejects invalid input with 400 and a wrong password with 401', async () => {
      expect(
        (await call('POST', '/auth/register', { body: { email: 'not-an-email' } })).status,
      ).toBe(400);
      expect(
        (await call('POST', '/auth/login', { body: { email: newEmail(), password: PASSWORD } }))
          .status,
      ).toBe(401);
    });
  });

  describe('orders', () => {
    let token: string;

    beforeAll(async () => {
      token = await registerAndLogin();
    });

    it('requires a token', async () => {
      const res = await call('POST', '/orders', {
        body: { items: [{ productId: ICON_PACK.id, quantity: 1 }] },
      });
      expect(res.status).toBe(401);
    });

    it('lists the catalog from the spec, with category and description', async () => {
      const { status, body } = await call<unknown[]>('GET', '/products');
      expect(status).toBe(200);
      expect(body).toHaveLength(CATALOG.length);
      expect(body).toEqual(expect.arrayContaining(CATALOG));
    });

    it('creates an order that becomes PAID after a successful payment (saga)', async () => {
      const created = await call('POST', '/orders', {
        token,
        body: { items: [{ productId: ICON_PACK.id, quantity: 2 }] },
      });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ status: 'PENDING', totalAmount: 2 * ICON_PACK.price });

      expect(await waitForFinalStatus(created.body.id, token)).toMatchObject({ status: 'PAID' });
    });

    it('pays an order of exactly the mock limit ($1,000.00): only amounts above it are declined', async () => {
      const created = await call('POST', '/orders', {
        token,
        body: { items: [{ productId: WORKSHOP.id, quantity: 1 }] },
      });
      expect(created.body).toMatchObject({ totalAmount: 100000 });

      expect(await waitForFinalStatus(created.body.id, token)).toMatchObject({ status: 'PAID' });
    });

    it('cancels the order when the payment is declined (amount above the mock limit)', async () => {
      const created = await call('POST', '/orders', {
        token,
        body: { items: [{ productId: DESIGN_KIT.id, quantity: 1 }] },
      });
      expect(created.status).toBe(201);

      expect(await waitForFinalStatus(created.body.id, token)).toMatchObject({
        status: 'CANCELLED',
      });
    });

    it("does not show another user's order", async () => {
      const created = await call('POST', '/orders', {
        token,
        body: { items: [{ productId: ICON_PACK.id, quantity: 1 }] },
      });
      const otherToken = await registerAndLogin();

      expect((await call('GET', `/orders/${created.body.id}`, { token: otherToken })).status).toBe(
        404,
      );
    });
  });
});
