import { Component, input, output } from '@angular/core';
import { CheckoutError } from '../../types/checkout-error';
import { MoneyPipe } from '@shared/money';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Icon } from '@shared/ui/icon';

/** web.pen "Cart": summary panel. Presentational: the page passes count, total (cents), session and checkout state. */
@Component({
  selector: 'app-order-summary',
  imports: [Alert, Button, Icon, MoneyPipe],
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.scss',
  host: { role: 'region', 'aria-labelledby': 'order-summary-title' },
})
export class OrderSummary {
  readonly count = input.required<number>();
  readonly total = input.required<number>();
  readonly signedIn = input.required<boolean>();
  /** 004 AC-1.3: the order is being created. */
  readonly placing = input(false);
  readonly error = input<CheckoutError | null>(null);
  readonly placeOrder = output();
}
