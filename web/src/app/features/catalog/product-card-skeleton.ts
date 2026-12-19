import { Component } from '@angular/core';

/** web.pen "Catalog — loading". Decoration only: the page announces "Loading products" itself. */
@Component({
  selector: 'app-product-card-skeleton',
  template: `
    <div class="cover"></div>
    <div class="body">
      <div class="bar chip"></div>
      <div class="bar name"></div>
      <div class="bar text"></div>
      <div class="bar price"></div>
    </div>
  `,
  styleUrl: './product-card-skeleton.scss',
  host: { 'aria-hidden': 'true' },
})
export class ProductCardSkeleton {}
