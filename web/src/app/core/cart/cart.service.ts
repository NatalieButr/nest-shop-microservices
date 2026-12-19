import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ProductView } from '@api/models';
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

/** 003 AC-3.1: the cart survives a reload. Per browser, not per user (sign-in keeps it, sign-out clears it). */
export const CART_STORAGE_KEY = 'nest-shop.cart';

/**
 * The cart lives in the browser only (specs/000-product). It stores ids and quantities, never prices:
 * names and prices always come from the current catalog (003 AC-1.3).
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _catalog = inject(CatalogService);
  private readonly _cartLines = signal<readonly CartLine[]>(readStoredLines());

  readonly lines = this._cartLines.asReadonly();
  /** Items, not lines: two of one product count as 2 (header badge, summary). */
  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  private readonly _ids = computed(() => new Set(this.lines().map((line) => line.productId)));

  /** Lines whose product is in the catalog, with current prices. Empty while the catalog loads. */
  readonly items = computed<CartItem[]>(() =>
    this.lines().flatMap(({ productId, quantity }) => {
      const product = this._catalog.find(productId);
      return product ? [{ product, quantity, lineTotal: product.price * quantity }] : [];
    }),
  );
  /** Cents: integer sums only. */
  readonly total = computed(() => this.items().reduce((sum, item) => sum + item.lineTotal, 0));

  constructor() {
    effect(() => writeStoredLines(this.lines()));

    // AC-1.3: a product gone from the catalog leaves the cart. Only a loaded catalog can say a product is gone.
    effect(() => {
      if (this._catalog.status() !== 'ready') return;
      const known = new Set(this._catalog.products().map((p) => p.id));
      const lines = this.lines();
      if (lines.every((line) => known.has(line.productId))) return;
      this._cartLines.set(lines.filter((line) => known.has(line.productId)));
    });
  }

  has(productId: string): boolean {
    return this._ids().has(productId);
  }

  /** Quantity 1. Already in the cart → nothing (002 AC-2.2: the card links to the cart instead). */
  add(productId: string): void {
    if (this.has(productId)) return;
    this._cartLines.update((lines) => [...lines, { productId, quantity: 1 }]);
  }

  /** Kept within 1–MAX_QUANTITY; not a whole number or not in the cart → nothing. */
  setQuantity(productId: string, quantity: number): void {
    if (!Number.isInteger(quantity)) return;
    const clamped = Math.min(Math.max(quantity, 1), MAX_QUANTITY);
    this._cartLines.update((lines) =>
      lines.map((line) => (line.productId === productId ? { ...line, quantity: clamped } : line)),
    );
  }

  remove(productId: string): void {
    this._cartLines.update((lines) => lines.filter((line) => line.productId !== productId));
  }

  clear(): void {
    this._cartLines.set([]);
  }
}

const isValidLine = (value: unknown): value is CartLine => {
  if (typeof value !== 'object' || value === null) return false;
  const { productId, quantity } = value as Record<string, unknown>;
  return (
    typeof productId === 'string' &&
    productId.length > 0 &&
    Number.isInteger(quantity) &&
    (quantity as number) >= 1 &&
    (quantity as number) <= MAX_QUANTITY
  );
};

/** localStorage is user-editable input: keep only valid lines, the first one per product. */
function readStoredLines(): CartLine[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? '[]');
  } catch {
    return []; // not JSON, or storage blocked (private mode, browser settings)
  }
  if (!Array.isArray(parsed)) return [];

  const seen = new Set<string>();
  return parsed.filter(isValidLine).flatMap(({ productId, quantity }) => {
    if (seen.has(productId)) return [];
    seen.add(productId);
    return [{ productId, quantity }];
  });
}

function writeStoredLines(lines: readonly CartLine[]): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Storage blocked or full: the cart still works for this tab, it just won't survive a reload.
  }
}
