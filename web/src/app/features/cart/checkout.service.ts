import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '@api/api';
import { ordersCreate } from '@api/functions';
import { AuthService } from '@core/auth/auth.service';
import { CartService } from '@core/cart/cart.service';
import { CatalogService } from '@core/catalog/catalog.service';

/** `unavailable`: 400, a product left the catalog (AC-1.4). `failed`: 5xx or network. */
export type CheckoutError = 'unavailable' | 'failed';

/**
 * Places the order from the cart (specs/004-checkout, plan "State"). Provided by the cart page,
 * not the root: an error message belongs to that visit of the page and goes away with it.
 */
@Injectable()
export class CheckoutService {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly cart = inject(CartService);
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);

  private readonly isPlacing = signal(false);
  private readonly lastError = signal<CheckoutError | null>(null);

  /** AC-1.3: the button shows progress and a second click does nothing. */
  readonly placing = this.isPlacing.asReadonly();
  readonly error = this.lastError.asReadonly();

  /** Never rejects: the outcome is a navigation or `error()`. */
  async placeOrder(): Promise<void> {
    if (this.isPlacing()) return;

    // AC-1.1: the cart is in localStorage, so it is unchanged when the customer comes back.
    if (!this.auth.isSignedIn()) {
      await this.router.navigate(['/sign-in'], { queryParams: { returnUrl: '/cart' } });
      return;
    }

    const items = this.cart.lines().map(({ productId, quantity }) => ({ productId, quantity }));
    if (items.length === 0) return;

    this.lastError.set(null);
    this.isPlacing.set(true);
    try {
      const order = await this.api.invoke(ordersCreate, { body: { items } });
      // After the 201 only: a failed request keeps the cart. After the navigation: clearing first would
      // flash the empty cart while the order page loads.
      await this.router.navigate(['/orders', order.id]);
      this.cart.clear();
    } catch (error) {
      this.lastError.set(this.toError(error));
    } finally {
      this.isPlacing.set(false);
    }
  }

  private toError(error: unknown): CheckoutError | null {
    if (!(error instanceof HttpErrorResponse)) return 'failed';
    switch (error.status) {
      case 400:
        // The cart's prune (003 AC-1.3) drops the products the fresh catalog no longer has.
        this.catalog.reload();
        return 'unavailable';
      case 401:
        return null; // sessionExpiredInterceptor already sends the customer to sign in
      default:
        return 'failed';
    }
  }
}
