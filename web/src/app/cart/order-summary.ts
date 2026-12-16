import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../shared/money';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

/** web.pen "Cart": summary panel. Presentational: the page passes count, total (cents) and session. */
@Component({
  selector: 'app-order-summary',
  imports: [RouterLink, Button, Icon, MoneyPipe],
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.scss',
  host: { role: 'region', 'aria-labelledby': 'order-summary-title' },
})
export class OrderSummary {
  readonly count = input.required<number>();
  readonly total = input.required<number>();
  readonly signedIn = input.required<boolean>();
}
