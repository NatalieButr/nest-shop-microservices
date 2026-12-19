import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core/auth/auth.guards';

// Filled feature by feature (specs/001-005): /sign-up, /sign-in, '' (catalog), /cart, /orders, /orders/:id.
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Catalog · nest shop',
    loadComponent: () => import('./features/catalog/catalog.page').then((m) => m.CatalogPage),
  },
  {
    path: 'cart',
    title: 'Your cart · nest shop',
    loadComponent: () => import('./features/cart/cart.page').then((m) => m.CartPage),
  },
  {
    path: 'orders',
    title: 'My orders · nest shop',
    canActivate: [authGuard],
    loadComponent: () => import('./features/orders/orders.page').then((m) => m.OrdersPage),
  },
  {
    path: 'orders/:id',
    title: 'Order · nest shop',
    canActivate: [authGuard],
    loadComponent: () => import('./features/orders/order.page').then((m) => m.OrderPage),
  },
  {
    path: 'sign-up',
    title: 'Create an account · nest shop',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/sign-up/sign-up.page').then((m) => m.SignUpPage),
  },
  {
    path: 'sign-in',
    title: 'Sign in · nest shop',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/sign-in/sign-in.page').then((m) => m.SignInPage),
  },
];
