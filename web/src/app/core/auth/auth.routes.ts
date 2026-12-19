import { Routes } from '@angular/router';
import { guestGuard } from './guards/auth.guards';

/** Top-level /sign-up and /sign-in, spread into app.routes.ts. Each page is its own lazy chunk. */
export const AUTH_ROUTES: Routes = [
  {
    path: 'sign-up',
    title: 'Create an account · nest shop',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/sign-up/sign-up.page').then((m) => m.SignUpPage),
  },
  {
    path: 'sign-in',
    title: 'Sign in · nest shop',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/sign-in/sign-in.page').then((m) => m.SignInPage),
  },
];
