import { Component, inject } from '@angular/core';
import { CartService } from '../cart/cart.service';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { CatalogService } from './catalog.service';
import { ProductCard } from './product-card';
import { ProductCardSkeleton } from './product-card-skeleton';

/** specs/002-catalog US-1. Public: no account needed to browse. */
@Component({
  selector: 'app-catalog-page',
  imports: [Button, Icon, ProductCard, ProductCardSkeleton],
  templateUrl: './catalog.page.html',
  styleUrl: './catalog.page.scss',
})
export class CatalogPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly cart = inject(CartService);
  /** Six placeholders: two rows on desktop, like the design. */
  protected readonly skeletons = [1, 2, 3, 4, 5, 6];
}
