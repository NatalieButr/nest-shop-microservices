import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '@api/api';
import { ordersCreate } from '@api/functions';
import { AuthService } from '@core/auth/services/auth.service';
import { CartService } from '@core/cart/cart.service';
import { CatalogService } from '@core/catalog/catalog.service';
import { CheckoutError } from '../types/checkout-error';

/**
 * Places the order from the cart (specs/004-checkout, plan "State"). Provided by the cart page,
 * not the root: an error message belongs to that visit of the page and goes away with it.
 */
@Injectable()
export class CheckoutService {
  private readonly _api = inject(Api);
  private readonly _auth = inject(AuthService);
  private readonly _cart = inject(CartService);
  private readonly _catalog = inject(CatalogService);
  private readonly _router = inject(Router);

  private readonly _isPlacing = signal(false);
  private readonly _lastError = signal<CheckoutError | null>(null);

  /** AC-1.3: the button shows progress and a second click does nothing. */
  readonly placing = this._isPlacing.asReadonly();
  readonly error = this._lastError.asReadonly();

  /** Never rejects: the outcome is a navigation or `error()`. */
  async placeOrder(): Promise<void> {
    if (this._isPlacing()) return;

    // AC-1.1: the cart is in localStorage, so it is unchanged when the customer comes back.
    if (!this._auth.isSignedIn()) {
      await this._router.navigate(['/sign-in'], { queryParams: { returnUrl: '/cart' } });
      return;
    }

    const items = this._cart.lines().map(({ productId, quantity }) => ({ productId, quantity }));
    if (items.length === 0) return;

    this._lastError.set(null);
    this._isPlacing.set(true);
    try {
      const order = await this._api.invoke(ordersCreate, { body: { items } });
      // After the 201 only: a failed request keeps the cart. After the navigation: clearing first would
      // flash the empty cart while the order page loads.
      await this._router.navigate(['/orders', order.id]);
      this._cart.clear();
    } catch (error) {
      this._lastError.set(this._toError(error));
    } finally {
      this._isPlacing.set(false);
    }
  }

  private _toError(error: unknown): CheckoutError | null {
    if (!(error instanceof HttpErrorResponse)) return 'failed';
    switch (error.status) {
      case 400:
        // The cart's prune (003 AC-1.3) drops the products the fresh catalog no longer has.
        this._catalog.reload();
        return 'unavailable';
      case 401:
        return null; // sessionExpiredInterceptor already sends the customer to sign in
      default:
        return 'failed';
    }
  }
}
