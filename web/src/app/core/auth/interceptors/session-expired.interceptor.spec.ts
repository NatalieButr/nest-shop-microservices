import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, RefreshResult } from '../services/auth.service';
import { SESSION_CHECK } from '../services/session-check';
import { sessionExpiredInterceptor } from './session-expired.interceptor';

/** 001-auth T6 — AC-4.2: an expired session is renewed; if it can't be, the user signs in again. */
describe('sessionExpiredInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;
  const isSignedIn = signal(true);
  const auth = {
    isSignedIn,
    clearSession: vi.fn(() => isSignedIn.set(false)),
    refresh: vi.fn<() => Promise<RefreshResult>>(),
  };

  beforeEach(() => {
    isSignedIn.set(true);
    auth.clearSession.mockClear();
    auth.refresh.mockReset().mockResolvedValue({ status: 'expired' });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessionExpiredInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/orders/42');
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  /** Sends a GET, answers it with `status` and returns the error the caller sees. */
  const failWith = async (status: number, context?: HttpContext) => {
    const done = firstValueFrom(http.get('/api/orders', { context })).catch((e: unknown) => e);
    backend.expectOne('/api/orders').flush(null, { status, statusText: 'Error' });
    return done;
  };

  it('signs out and opens sign-in with the reason and the current page when the session cannot be renewed (AC-4.2)', async () => {
    const error = await failWith(401);

    expect(auth.clearSession).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/sign-in'], {
      queryParams: { reason: 'expired', returnUrl: '/orders/42' },
    });
    // The caller still gets the error: its own code may need to stop a spinner.
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(401);
  });

  it('renews the session on 401 and repeats the call once: the caller never sees the 401', async () => {
    auth.refresh.mockResolvedValue({ status: 'renewed' });

    const done = firstValueFrom(http.get('/api/orders'));
    backend.expectOne('/api/orders').flush(null, { status: 401, statusText: 'Unauthorized' });
    (await vi.waitFor(() => backend.expectOne('/api/orders'))).flush([{ id: 'o1' }]);

    await expect(done).resolves.toEqual([{ id: 'o1' }]);
    expect(auth.clearSession).not.toHaveBeenCalled();
  });

  it('does not refresh again when the repeated call is also 401', async () => {
    auth.refresh.mockResolvedValue({ status: 'renewed' });

    const done = firstValueFrom(http.get('/api/orders')).catch((e: unknown) => e);
    backend.expectOne('/api/orders').flush(null, { status: 401, statusText: 'Unauthorized' });
    (await vi.waitFor(() => backend.expectOne('/api/orders'))).flush(null, {
      status: 401,
      statusText: 'Unauthorized',
    });

    expect(((await done) as HttpErrorResponse).status).toBe(401);
    expect(auth.refresh).toHaveBeenCalledTimes(1);
  });

  it('API down while renewing: the caller gets that error and the user stays signed in', async () => {
    const outage = new HttpErrorResponse({ status: 503, statusText: 'Service Unavailable' });
    auth.refresh.mockResolvedValue({ status: 'unavailable', error: outage });

    const error = await failWith(401);

    expect(error).toBe(outage);
    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does not try to refresh for a visitor who is not signed in', async () => {
    isSignedIn.set(false);

    await failWith(401);

    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it('leaves other errors to the caller', async () => {
    await failWith(403);
    await failWith(500);

    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('skips calls marked as a session check: their 401 is an expected answer', async () => {
    await failWith(401, new HttpContext().set(SESSION_CHECK, true));

    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects once when several calls fail together', async () => {
    const first = firstValueFrom(http.get('/api/orders')).catch(() => undefined);
    const second = firstValueFrom(http.get('/api/products')).catch(() => undefined);
    backend.expectOne('/api/orders').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });
    await Promise.all([first, second]);

    expect(auth.clearSession).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('does not touch successful responses', async () => {
    const done = firstValueFrom(http.get('/api/orders'));
    backend.expectOne('/api/orders').flush([]);

    await expect(done).resolves.toEqual([]);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
