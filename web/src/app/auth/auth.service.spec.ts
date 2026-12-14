import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PublicUser } from '../api/models';
import { AuthService } from './auth.service';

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

  it('marks the visitor as signed out when there is no valid session (401)', async () => {
    await loadSessionAnswering((req) =>
      req.flush(
        { statusCode: 401, message: 'Missing token' },
        { status: 401, statusText: 'Unauthorized' },
      ),
    );

    expect(auth.user()).toBeNull();
    expect(auth.isSignedIn()).toBe(false);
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
});
