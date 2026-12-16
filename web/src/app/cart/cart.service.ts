import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ProductView } from '../api/models';
import { CatalogService } from '../catalog/catalog.service';

export interface CartLine {
  productId: string;
  quantity: number;
}

/** A cart line joined with its product from the current catalog. */
export interface CartItem {
  product: ProductView;
  quantity: number;
  /** Cents. */
  lineTotal: number;
}

/** specs/003-cart AC-2.1. The API accepts up to 100; the shop sells at most 10 of one product. */
export const MAX_QUANTITY = 10;

/**
 * The cart lives in the browser only (specs/000-product). It stores ids and quantities, never prices:
 * names and prices always come from the current catalog (003 AC-1.3).
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly catalog = inject(CatalogService);
  private readonly cartLines = signal<readonly CartLine[]>([]);

  readonly lines = this.cartLines.asReadonly();
  /** Items, not lines: two of one product count as 2 (header badge, summary). */
  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  private readonly ids = computed(() => new Set(this.lines().map((line) => line.productId)));

  /** Lines whose product is in the catalog, with current prices. Empty while the catalog loads. */
  readonly items = computed<CartItem[]>(() =>
    this.lines().flatMap(({ productId, quantity }) => {
      const product = this.catalog.find(productId);
      return product ? [{ product, quantity, lineTotal: product.price * quantity }] : [];
    }),
  );
  /** Cents: integer sums only. */
  readonly total = computed(() => this.items().reduce((sum, item) => sum + item.lineTotal, 0));

  constructor() {
    // AC-1.3: a product gone from the catalog leaves the cart. Only a loaded catalog can say a product is gone.
    effect(() => {
      if (this.catalog.status() !== 'ready') return;
      const known = new Set(this.catalog.products().map((p) => p.id));
      const lines = this.lines();
      if (lines.every((line) => known.has(line.productId))) return;
      this.cartLines.set(lines.filter((line) => known.has(line.productId)));
    });
  }

  has(productId: string): boolean {
    return this.ids().has(productId);
  }

  /** Quantity 1. Already in the cart → nothing (002 AC-2.2: the card links to the cart instead). */
  add(productId: string): void {
    if (this.has(productId)) return;
    this.cartLines.update((lines) => [...lines, { productId, quantity: 1 }]);
  }

  /** Kept within 1–MAX_QUANTITY; not a whole number or not in the cart → nothing. */
  setQuantity(productId: string, quantity: number): void {
    if (!Number.isInteger(quantity)) return;
    const clamped = Math.min(Math.max(quantity, 1), MAX_QUANTITY);
    this.cartLines.update((lines) =>
      lines.map((line) => (line.productId === productId ? { ...line, quantity: clamped } : line)),
    );
  }

  remove(productId: string): void {
    this.cartLines.update((lines) => lines.filter((line) => line.productId !== productId));
  }

  clear(): void {
    this.cartLines.set([]);
  }
}
