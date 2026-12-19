import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/services/auth.service';
import { CatalogService } from '@core/catalog/catalog.service';
import { CheckoutService } from '../../services/checkout.service';
import { Button } from '@shared/ui/button';
import { EmptyState } from '@shared/ui/empty-state';
import { LoadError } from '@shared/ui/load-error';
import { CartLineItem } from '../../components/cart-line-item/cart-line-item';
import { CartService } from '@core/cart/cart.service';
import { OrderSummary } from '../../components/order-summary/order-summary';

type View = 'empty' | 'loading' | 'error' | 'lines';

/** specs/003-cart US-1, US-2; 004-checkout US-1 (Place order). Public: the cart lives in the browser. */
@Component({
  selector: 'app-cart-page',
  imports: [RouterLink, Button, EmptyState, LoadError, CartLineItem, OrderSummary],
  templateUrl: './cart.page.html',
  styleUrl: './cart.page.scss',
  // One checkout per visit of the page: its error message goes away with the page.
  providers: [CheckoutService],
})
export class CartPage {
  protected readonly cart = inject(CartService);
  protected readonly catalog = inject(CatalogService);
  protected readonly auth = inject(AuthService);
  protected readonly checkout = inject(CheckoutService);
  private readonly _injector = inject(Injector);
  private readonly _heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  /** Prices come from the catalog: an empty cart needs none, a non-empty one waits for them. */
  protected readonly view = computed<View>(() => {
    if (this.cart.lines().length === 0) return 'empty';
    const status = this.catalog.status();
    if (status !== 'ready') return status;
    return this.cart.items().length ? 'lines' : 'empty';
  });

  protected remove(productId: string): void {
    this.cart.remove(productId);
    // The focused remove button is gone with its line: put focus somewhere sensible, not on <body>.
    afterNextRender(() => this._heading().nativeElement.focus(), { injector: this._injector });
  }
}
