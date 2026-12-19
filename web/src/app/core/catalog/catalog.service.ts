import { computed, inject, Injectable, resource, Signal } from '@angular/core';
import { Api } from '@api/api';
import { productsFindAll } from '@api/functions';
import { ProductView } from '@api/models';

export type CatalogStatus = 'loading' | 'error' | 'ready';

/**
 * The product catalog (specs/002-catalog, plan "State"). Loaded once per app and kept in memory:
 * the catalog page and the cart (003) read the same products.
 */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly _api = inject(Api);

  // resource() over the generated client's Promise: status, error and reload come with it.
  private readonly _catalog = resource({ loader: () => this._api.invoke(productsFindAll) });

  readonly status: Signal<CatalogStatus> = computed(() => {
    switch (this._catalog.status()) {
      case 'error':
        return 'error';
      case 'resolved':
      case 'local':
        return 'ready';
      default:
        return 'loading';
    }
  });

  /** Empty while loading or after an error. value() itself throws in the error state. */
  readonly products: Signal<ProductView[]> = computed(() =>
    this._catalog.hasValue() ? this._catalog.value() : [],
  );

  private readonly _byId = computed(() => new Map(this.products().map((p) => [p.id, p])));

  /** "Try again" (AC-1.2). */
  reload(): void {
    this._catalog.reload();
  }

  find(id: string): ProductView | undefined {
    return this._byId().get(id);
  }
}
