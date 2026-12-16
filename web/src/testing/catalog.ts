import { signal } from '@angular/core';
import { ProductCategory, ProductView } from '../app/api/models';
import { CatalogService, CatalogStatus } from '../app/catalog/catalog.service';

/** Three products from the real catalog (specs/000-product), for specs. */
export const ICON_PACK: ProductView = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Linea Icon Pack',
  category: ProductCategory.LICENSE,
  description: '1,200 line icons in SVG, personal licence',
  price: 499,
};

export const GIFT_CARD_25: ProductView = {
  id: '10000000-0000-4000-8000-000000000002',
  name: 'Gift Card $25',
  category: ProductCategory.GIFT_CARD,
  description: 'Store credit, delivered by email',
  price: 2500,
};

export const ANGULAR_COURSE: ProductView = {
  id: '10000000-0000-4000-8000-000000000003',
  name: 'Angular from Zero to Signals',
  category: ProductCategory.COURSE,
  description: 'Self-paced video course, 6 hours',
  price: 3900,
};

export const PRODUCTS = [ICON_PACK, GIFT_CARD_25, ANGULAR_COURSE];

/** CatalogService without HTTP: set `status` and `products` from the test. */
export function fakeCatalog(products: ProductView[] = PRODUCTS, status: CatalogStatus = 'ready') {
  const productList = signal(products);
  const catalogStatus = signal(status);
  const fake = {
    status: catalogStatus,
    products: productList,
    reload: () => undefined,
    find: (id: string) => productList().find((p) => p.id === id),
  };
  return { fake, provider: { provide: CatalogService, useValue: fake } };
}
