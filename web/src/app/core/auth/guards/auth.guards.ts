import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Protected pages (/orders, /orders/:id, ...): signed-out users go to /sign-in?returnUrl=<the page> (AC-4.1).
 * The session is already known here: provideAppInitializer waits for AuthService.loadSession().
 */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(AuthService).isSignedIn() ||
  inject(Router).createUrlTree(['/sign-in'], { queryParams: { returnUrl: state.url } });

/** /sign-in and /sign-up: a signed-in user has nothing to do there and goes to the catalog. */
export const guestGuard: CanActivateFn = () =>
  !inject(AuthService).isSignedIn() || inject(Router).createUrlTree(['/']);
