import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SESSION_CHECK } from '../services/session-check';

/**
 * A 401 from any other call means the access token expired: renew it from the refresh cookie and
 * repeat the call once. If the session is over (AC-4.2), sign out and ask to sign in again.
 * If the API is down, the caller gets that error and the user stays signed in.
 */
export const sessionExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SESSION_CHECK)) return next(req);

  // inject() works only here, synchronously, not inside catchError.
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !auth.isSignedIn()) {
        return throwError(() => error);
      }
      return from(auth.refresh()).pipe(
        switchMap((result) => {
          // The repeated call goes straight to the backend: a second 401 is not refreshed again.
          if (result.status === 'renewed') return next(req);
          // Not a dead session: show the outage (e.g. "Try again"), don't sign out.
          if (result.status === 'unavailable') return throwError(() => result.error);
          // Parallel calls fail together: only the first one signs out and redirects.
          if (auth.isSignedIn()) {
            auth.clearSession();
            void router.navigate(['/sign-in'], {
              queryParams: { reason: 'expired', returnUrl: router.url },
            });
          }
          // The caller still gets the error (to stop a spinner, for example).
          return throwError(() => error);
        }),
      );
    }),
  );
};
