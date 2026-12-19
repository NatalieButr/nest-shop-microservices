import { Component, computed, input, output } from '@angular/core';
import { CATEGORIES } from '@shared/category';
import { MoneyPipe } from '@shared/money';
import { Icon } from '@shared/ui/icon';
import { QuantityStepper } from '@shared/ui/quantity-stepper';
import { CartItem, MAX_QUANTITY } from '@core/cart/cart.service';

/** One cart line (web.pen "Cart"). Presentational: the page changes the cart. */
@Component({
  selector: 'app-cart-line-item',
  imports: [Icon, MoneyPipe, QuantityStepper],
  templateUrl: './cart-line-item.html',
  styleUrl: './cart-line-item.scss',
  host: {
    '[style.--cat]': "'var(--color-cat-' + look().token + ')'",
    '[style.--cat-soft]': "'var(--color-cat-' + look().token + '-soft)'",
  },
})
export class CartLineItem {
  readonly item = input.required<CartItem>();
  readonly quantityChange = output<number>();
  readonly remove = output();

  protected readonly max = MAX_QUANTITY;
  protected readonly look = computed(() => CATEGORIES[this.item().product.category]);
}
