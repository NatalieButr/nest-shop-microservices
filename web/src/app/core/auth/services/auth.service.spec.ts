import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PublicUser } from '@api/models';
import { AuthService } from './auth.service';
import { SESSION_CHECK } from './session-check';

const USER: PublicUser = {
  id: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  email: 'natalie@example.com',
  createdAt: '2026-12-01T10:00:00.000Z',
};

/** 001-auth T1 — AC-2.3: a reload keeps the user signed in (the cookie survives, the app asks who it is). */
describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Starts loadSession() and answers the /users/me request it must make. */
  const loadSessionAnswering = (
    answer: (req: ReturnType<HttpTestingController['expectOne']>) => void,
  ) => {
    const done = auth.loadSession();
    const req = http.expectOne('/api/users/me');
    expect(req.request.method).toBe('GET');
    answer(req);
    return done;
  };

  it('does not know the user before the session is loaded', () => {
    expect(auth.user()).toBeUndefined();
    expect(auth.isSignedIn()).toBe(false);
  });

  it('keeps the user when the cookie is valid (200)', async () => {
    await loadSessionAnswering((req) => req.flush(USER));

    expect(auth.user()).toEqual(USER);
    expect(auth.isSignedIn()).toBe(true);
  });

  /** Answers the POST /api/auth/refresh the service makes after a 401. */
  const answerRefresh = async (status: 200 | 401) => {
    const req = await vi.waitFor(() => http.expectOne('/api/auth/refresh'));
    expect(req.request.method).toBe('POST');
    req.flush(status === 200 ? { accessToken: 'jwt-2' } : null, {
      status,
      statusText: status === 200 ? 'OK' : 'Unauthorized',
    });
  };

  it('marks the visitor as signed out when there is no valid session (401, refresh fails too)', async () => {
    const done = loadSessionAnswering((req) =>
      req.flush(
        { statusCode: 401, message: 'Missing token' },
        { status: 401, statusText: 'Unauthorized' },
      ),
    );
    await answerRefresh(401);
    await done;

    expect(auth.user()).toBeNull();
    expect(auth.isSignedIn()).toBe(false);
  });

  it('renews an expired access token on start and keeps the user signed in (refresh cookie)', async () => {
    const done = loadSessionAnswering((req) =>
      req.flush(null, { status: 401, statusText: 'Unauthorized' }),
    );
    await answerRefresh(200);
    (await vi.waitFor(() => http.expectOne('/api/users/me'))).flush(USER);
    await done;

    expect(auth.user()).toEqual(USER);
  });

  it('refresh(): calls made together share one request (the refresh token is single-use)', async () => {
    const first = auth.refresh();
    const second = auth.refresh();
    http.expectOne('/api/auth/refresh').flush({ accessToken: 'jwt-2' });

    expect(await Promise.all([first, second])).toEqual([
      { status: 'renewed' },
      { status: 'renewed' },
    ]);

    const later = auth.refresh();
    http.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(await later).toEqual({ status: 'expired' });
  });

  it('refresh(): 409 (another tab refreshed a moment ago) counts as renewed', async () => {
    const result = auth.refresh();
    http.expectOne('/api/auth/refresh').flush(null, { status: 409, statusText: 'Conflict' });

    expect(await result).toEqual({ status: 'renewed' });
  });

  it('refresh(): the API down is not the end of the session', async () => {
    const result = auth.refresh();
    http.expectOne('/api/auth/refresh').flush(null, { status: 503, statusText: 'Unavailable' });

    expect(await result).toMatchObject({ status: 'unavailable' });
    expect(auth.user()).not.toBeNull();
  });

  it('does not break app start when the API is down: resolves and treats the visitor as signed out', async () => {
    await expect(
      loadSessionAnswering((req) =>
        req.flush(null, { status: 503, statusText: 'Service Unavailable' }),
      ),
    ).resolves.toBeUndefined();

    expect(auth.user()).toBeNull();
  });

  it('survives a network error too', async () => {
    await expect(
      loadSessionAnswering((req) => req.error(new ProgressEvent('error'))),
    ).resolves.toBeUndefined();

    expect(auth.user()).toBeNull();
  });

  it('exposes the user read-only (only AuthService changes it)', () => {
    expect('set' in auth.user).toBe(false);
  });

  describe('register (001-auth T3)', () => {
    const credentials = { email: USER.email, password: 'correct-horse' };

    it('posts the credentials and does not sign in by itself', async () => {
      const done = auth.register(credentials);
      const req = http.expectOne('/api/auth/register');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(credentials);
      req.flush(USER, { status: 201, statusText: 'Created' });
      await done;

      expect(auth.user()).toBeUndefined();
    });

    it('rejects with the HTTP error, so the page can tell "email taken" (409) apart', async () => {
      const done = auth.register(credentials);
      http
        .expectOne('/api/auth/register')
        .flush({ message: 'Email already registered' }, { status: 409, statusText: 'Conflict' });

      await expect(done).rejects.toBeInstanceOf(HttpErrorResponse);
      await expect(done).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('login (001-auth T3/T4)', () => {
    const credentials = { email: USER.email, password: 'correct-horse' };

    it('signs in, then loads the user (the cookie is httpOnly, so we ask /users/me)', async () => {
      const done = auth.login(credentials);
      const login = http.expectOne('/api/auth/login');
      expect(login.request.method).toBe('POST');
      expect(login.request.body).toEqual(credentials);
      login.flush({ accessToken: 'jwt' });
      // The second request starts only after the first one resolved.
      (await vi.waitFor(() => http.expectOne('/api/users/me'))).flush(USER);
      await done;

      expect(auth.user()).toEqual(USER);
      expect(auth.isSignedIn()).toBe(true);
    });

    it('rejects on wrong credentials and stays signed out', async () => {
      const done = auth.login(credentials);
      http
        .expectOne('/api/auth/login')
        .flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });

      await expect(done).rejects.toMatchObject({ status: 401 });
      expect(auth.isSignedIn()).toBe(false);
    });
  });

  describe('logout (001-auth T5)', () => {
    const signIn = async () => {
      await loadSessionAnswering((req) => req.flush(USER));
      expect(auth.isSignedIn()).toBe(true);
    };

    it('clears the cookie on the server and forgets the user (AC-3.1)', async () => {
      await signIn();
      const done = auth.logout();
      const req = http.expectOne('/api/auth/logout');
      expect(req.request.method).toBe('POST');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await done;

      expect(auth.user()).toBeNull();
    });

    it('signs out locally even when the API fails', async () => {
      await signIn();
      const done = auth.logout();
      http
        .expectOne('/api/auth/logout')
        .flush(null, { status: 503, statusText: 'Service Unavailable' });

      await expect(done).resolves.toBeUndefined();
      expect(auth.user()).toBeNull();
    });
  });

  describe('session checks (001-auth T6)', () => {
    const credentials = { email: USER.email, password: 'correct-horse' };

    /** Its 401s are expected answers, so sessionExpiredInterceptor must not redirect on them. */
    const markedAsSessionCheck = (req: ReturnType<HttpTestingController['expectOne']>) =>
      req.request.context.get(SESSION_CHECK);

    it('marks every auth call', async () => {
      const loaded = auth.loadSession();
      const me = http.expectOne('/api/users/me');
      expect(markedAsSessionCheck(me)).toBe(true);
      me.flush(null, { status: 401, statusText: 'Unauthorized' });
      const refresh = await vi.waitFor(() => http.expectOne('/api/auth/refresh'));
      expect(markedAsSessionCheck(refresh)).toBe(true);
      refresh.flush(null, { status: 401, statusText: 'Unauthorized' });
      await loaded;

      const registered = auth.register(credentials);
      const register = http.expectOne('/api/auth/register');
      expect(markedAsSessionCheck(register)).toBe(true);
      register.flush(USER);
      await registered;

      const loggedIn = auth.login(credentials);
      const login = http.expectOne('/api/auth/login');
      expect(markedAsSessionCheck(login)).toBe(true);
      login.flush({ accessToken: 'jwt' });
      const meAfterLogin = await vi.waitFor(() => http.expectOne('/api/users/me'));
      expect(markedAsSessionCheck(meAfterLogin)).toBe(true);
      meAfterLogin.flush(USER);
      await loggedIn;

      const loggedOut = auth.logout();
      const logout = http.expectOne('/api/auth/logout');
      expect(markedAsSessionCheck(logout)).toBe(true);
      logout.flush(null, { status: 204, statusText: 'No Content' });
      await loggedOut;
    });

    it('clearSession() forgets the user without calling the API', async () => {
      await loadSessionAnswering((req) => req.flush(USER));
      auth.clearSession();

      expect(auth.user()).toBeNull();
    });
  });
});
