import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SESSION_CHECK } from '../services/session-check';

/** AC-4.2: a 401 from any other call means the session expired (no refresh token, specs/001-auth plan). */
export const sessionExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SESSION_CHECK)) return next(req);

  // inject() works only here, synchronously, not inside catchError.
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      // Parallel calls fail together: only the first one signs out and redirects.
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.isSignedIn()) {
        auth.clearSession();
        void router.navigate(['/sign-in'], {
          queryParams: { reason: 'expired', returnUrl: router.url },
        });
      }
      // The caller still gets the error (to stop a spinner, for example).
      return throwError(() => error);
    }),
  );
};
