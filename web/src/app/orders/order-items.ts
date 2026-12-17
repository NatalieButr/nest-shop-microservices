import { Component, input } from '@angular/core';
import { OrderView, ProductCategory, ProductView } from '../api/models';
import { CATEGORIES } from '../catalog/category';
import { MoneyPipe } from '../shared/money';
import { Icon } from '../ui/icon';

/** One order item for display. Cents. */
export interface OrderLine {
  productId: string;
  name: string;
  /** null: the product is no longer in the catalog. */
  category: ProductCategory | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/**
 * Names and categories from the catalog, prices from the order: the order keeps the price at order time,
 * the catalog may have changed since (specs/004-checkout, "API").
 */
export function orderLines(
  order: OrderView,
  find: (id: string) => ProductView | undefined,
): OrderLine[] {
  return order.items.map(({ productId, quantity, unitPrice }) => {
    const product = find(productId);
    return {
      productId,
      name: product?.name ?? 'Unknown product',
      category: product?.category ?? null,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity,
    };
  });
}

/** AC-2.2: items, quantities, unit prices and the total. Presentational. */
@Component({
  selector: 'app-order-items',
  imports: [Icon, MoneyPipe],
  templateUrl: './order-items.html',
  styleUrl: './order-items.scss',
})
export class OrderItems {
  readonly lines = input.required<OrderLine[]>();
  /** The order's totalAmount, as charged: not re-added here. */
  readonly total = input.required<number>();
  protected readonly categories = CATEGORIES;
}
