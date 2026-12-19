import { Component, inject } from '@angular/core';
import { CartService } from '@core/cart/cart.service';
import { LoadError } from '@shared/ui/load-error';
import { CatalogService } from '@core/catalog/catalog.service';
import { ProductCard } from '../../components/product-card/product-card';
import { ProductCardSkeleton } from '../../components/product-card-skeleton/product-card-skeleton';

/** specs/002-catalog US-1. Public: no account needed to browse. */
@Component({
  selector: 'app-catalog-page',
  imports: [LoadError, ProductCard, ProductCardSkeleton],
  templateUrl: './catalog.page.html',
  styleUrl: './catalog.page.scss',
})
export class CatalogPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly cart = inject(CartService);
  /** Six placeholders: two rows on desktop, like the design. */
  protected readonly skeletons = [1, 2, 3, 4, 5, 6];
}
