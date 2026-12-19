import { Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

/** design-system.md "Empty state": icon, one line, one action (projected). Cart (003), orders (005). */
@Component({
  selector: 'app-empty-state',
  imports: [Icon],
  template: `
    <span class="icon"><app-icon [name]="icon()" [size]="28" /></span>
    <h2>{{ heading() }}</h2>
    <p>{{ text() }}</p>
    <ng-content />
  `,
  styles: `
    // web.pen "Cart — empty".
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-4);
      padding: 80px 0;
      text-align: center;
    }

    .icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 64px;
      height: 64px;
      border-radius: var(--radius-full);
      background: var(--color-surface);
      color: var(--color-text-muted);
    }

    h2 {
      font-size: 24px;
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
    }
  `,
})
export class EmptyState {
  readonly icon = input.required<IconName>();
  readonly heading = input.required<string>();
  readonly text = input.required<string>();
}
