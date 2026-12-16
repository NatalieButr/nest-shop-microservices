import { computed, Injectable, signal } from '@angular/core';

export interface CartLine {
  productId: string;
  quantity: number;
}

/**
 * The cart lives in the browser only (specs/000-product). It stores ids and quantities, never prices:
 * names and prices always come from the current catalog (003 AC-1.3).
 * 002 needs add / has / count; quantities, remove, localStorage and clearing on sign-out come with 003.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly cartLines = signal<readonly CartLine[]>([]);

  readonly lines = this.cartLines.asReadonly();
  /** Items, not lines: two of one product count as 2 (header badge). */
  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  private readonly ids = computed(() => new Set(this.lines().map((line) => line.productId)));

  has(productId: string): boolean {
    return this.ids().has(productId);
  }

  /** Quantity 1. Already in the cart → nothing (AC-2.2: the card links to the cart instead). */
  add(productId: string): void {
    if (this.has(productId)) return;
    this.cartLines.update((lines) => [...lines, { productId, quantity: 1 }]);
  }
}
