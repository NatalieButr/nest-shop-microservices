import { Component } from '@angular/core';
import { Icon, IconName } from '@shared/ui/icon';

/** Side panel on the auth pages: what the customer gets after signing in (the order saga, in plain words). */
@Component({
  selector: 'app-order-explainer',
  imports: [Icon],
  template: `
    <p class="caption">How an order works</p>
    <ol class="steps">
      @for (step of steps; track step.title) {
        <li class="step">
          <span class="dot" [class]="'dot dot--' + step.tone"><app-icon [name]="step.icon" /></span>
          <span>
            <strong class="title">{{ step.title }}</strong>
            <span class="description">{{ step.description }}</span>
          </span>
        </li>
      }
    </ol>
    <p class="footer">#3F2A91C4 · $49.00</p>
  `,
  styleUrl: './order-explainer.scss',
})
export class OrderExplainer {
  protected readonly steps: { icon: IconName; tone: string; title: string; description: string }[] =
    [
      {
        icon: 'receipt',
        tone: 'text',
        title: 'Order created',
        description: 'Your order is saved as PENDING.',
      },
      {
        icon: 'loader-circle',
        tone: 'pending',
        title: 'Payment in progress',
        description: 'A separate payment service charges it, asynchronously.',
      },
      {
        icon: 'circle-check',
        tone: 'success',
        title: 'Paid',
        description: 'The status updates live, no reload needed.',
      },
    ];
}
