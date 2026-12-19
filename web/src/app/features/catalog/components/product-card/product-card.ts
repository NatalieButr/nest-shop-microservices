import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductView } from '@api/models';
import { MoneyPipe } from '@shared/money';
import { Button } from '@shared/ui/button';
import { Icon } from '@shared/ui/icon';
import { CATEGORIES } from '@shared/category';
import { CategoryChip } from '../category-chip/category-chip';

/** design-system.md "Product card": default, hover, in cart. Presentational: the page decides what "add" does. */
@Component({
  selector: 'app-product-card',
  imports: [RouterLink, Button, Icon, CategoryChip, MoneyPipe],
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCard {
  readonly product = input.required<ProductView>();
  readonly inCart = input(false);
  readonly add = output();

  protected readonly look = computed(() => CATEGORIES[this.product().category]);
  protected readonly nameId = computed(() => `product-${this.product().id}-name`);
}
