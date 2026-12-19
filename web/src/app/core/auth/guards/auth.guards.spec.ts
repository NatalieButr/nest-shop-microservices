import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { authGuard, guestGuard } from './auth.guards';
import { AuthService } from '../services/auth.service';

/** 001-auth T2 — AC-4.1: a signed-out visitor opening a protected page is sent to sign in and back. */
describe('auth guards', () => {
  const isSignedIn = signal(false);
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { isSignedIn } }],
    });
    router = TestBed.inject(Router);
  });

  /** Runs a functional guard the way the router does: inside an injection context. */
  const run = (guard: CanActivateFn, url: string) =>
    TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );

  const urlOf = (result: ReturnType<CanActivateFn>) => {
    expect(result).toBeInstanceOf(UrlTree);
    return router.serializeUrl(result as UrlTree);
  };

  describe('authGuard', () => {
    it('lets a signed-in user open the page', () => {
      isSignedIn.set(true);
      expect(run(authGuard, '/orders')).toBe(true);
    });

    it('sends a signed-out visitor to sign in, remembering the page', () => {
      isSignedIn.set(false);
      const expected = router.createUrlTree(['/sign-in'], {
        queryParams: { returnUrl: '/orders/42?page=2' },
      });

      expect(urlOf(run(authGuard, '/orders/42?page=2'))).toBe(router.serializeUrl(expected));
    });
  });

  describe('guestGuard', () => {
    it('lets a signed-out visitor open sign-in / sign-up', () => {
      isSignedIn.set(false);
      expect(run(guestGuard, '/sign-in')).toBe(true);
    });

    it('sends a signed-in user to the catalog', () => {
      isSignedIn.set(true);
      expect(urlOf(run(guestGuard, '/sign-up'))).toBe('/');
    });
  });
});
