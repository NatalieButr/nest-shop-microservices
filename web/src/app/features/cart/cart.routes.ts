import { Routes } from '@angular/router';
import { CartPage } from './pages/cart/cart.page';

/** Mounted at /cart by app.routes.ts. */
export const CART_ROUTES: Routes = [
  { path: '', title: 'Your cart · nest shop', component: CartPage },
];
