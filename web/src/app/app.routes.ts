import { Routes } from '@angular/router';
import { guestGuard } from './auth/auth.guards';

// Filled feature by feature (specs/001-005): /sign-up, /sign-in, '' (catalog), /cart, /orders, /orders/:id.
export const routes: Routes = [
  {
    path: 'sign-up',
    title: 'Create an account · nest shop',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/sign-up/sign-up.page').then((m) => m.SignUpPage),
  },
  {
    path: 'sign-in',
    title: 'Sign in · nest shop',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/sign-in/sign-in.page').then((m) => m.SignInPage),
  },
];
