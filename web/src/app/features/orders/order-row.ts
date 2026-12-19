import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderView } from '@api/models';
import { MoneyPipe } from '@shared/money';
import { shortOrderId } from '@shared/order-id';
import { Icon } from '@shared/ui/icon';
import { StatusBadge } from '@shared/ui/status-badge';

/** Quantities, not lines: 2 × icon pack + 1 gift card = "3 items", like the cart badge (003). */
export function itemCount(order: OrderView): string {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/** 005-account AC-1.1, AC-1.2: one order in "My orders", the whole row is the link to its page. */
@Component({
  selector: 'app-order-row',
  imports: [DatePipe, RouterLink, MoneyPipe, Icon, StatusBadge],
  template: `
    <a [routerLink]="['/orders', order().id]">
      <!-- Hidden commas: the link's accessible name reads "Order #…, date, 3 items, $34.98, Paid". -->
      <span class="head">
        <span class="visually-hidden">Order </span>
        <span class="id">{{ shortId() }}</span>
        <span class="visually-hidden">, </span>
        <time [attr.datetime]="order().createdAt">{{
          order().createdAt | date: 'MMM d, y, HH:mm'
        }}</time>
      </span>
      <span class="visually-hidden">, </span>
      <span class="count">{{ count() }}</span>
      <span class="visually-hidden">, </span>
      <span class="total">{{ order().totalAmount | money }}</span>
      <span class="visually-hidden">, </span>
      <app-status-badge [status]="order().status" />
      <app-icon class="chevron" name="chevron-right" />
    </a>
  `,
  styleUrl: './order-row.scss',
})
export class OrderRow {
  readonly order = input.required<OrderView>();
  protected readonly shortId = computed(() => shortOrderId(this.order().id));
  protected readonly count = computed(() => itemCount(this.order()));
}
