import { Routes } from '@angular/router';
import { AUTH_ROUTES } from '@core/auth/auth.routes';

/** Each feature owns its routes (features/<name>/<name>.routes.ts) and is loaded lazily. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/catalog/catalog.routes').then((m) => m.CATALOG_ROUTES),
  },
  {
    path: 'cart',
    loadChildren: () => import('./features/cart/cart.routes').then((m) => m.CART_ROUTES),
  },
  {
    path: 'orders',
    loadChildren: () => import('./features/orders/orders.routes').then((m) => m.ORDERS_ROUTES),
  },
  ...AUTH_ROUTES,
];
