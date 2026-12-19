import { Routes } from '@angular/router';
import { authGuard } from '@core/auth/guards/auth.guards';
import { OrderPage } from './pages/order/order.page';
import { OrdersPage } from './pages/orders/orders.page';

/** Mounted at /orders by app.routes.ts. Signed-in users only. */
export const ORDERS_ROUTES: Routes = [
  { path: '', title: 'My orders · nest shop', canActivate: [authGuard], component: OrdersPage },
  { path: ':id', title: 'Order · nest shop', canActivate: [authGuard], component: OrderPage },
];
