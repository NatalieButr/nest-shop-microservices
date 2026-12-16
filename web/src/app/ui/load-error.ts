import { Component, input, output } from '@angular/core';
import { Button } from './button';
import { Icon } from './icon';

let nextId = 0;

/** web.pen "Catalog — error": the request failed, the page offers to try again. Catalog (002), cart (003). */
@Component({
  selector: 'app-load-error',
  imports: [Button, Icon],
  template: `
    <span class="icon"><app-icon name="cloud-off" [size]="28" /></span>
    <h2 [id]="headingId">{{ heading() }}</h2>
    <p>{{ text() }}</p>
    <button appButton kind="secondary" type="button" (click)="retry.emit()">Try again</button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-16) 0;
      text-align: center;
    }

    .icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 56px;
      height: 56px;
      border-radius: var(--radius-full);
      background: var(--color-danger-soft);
      color: var(--color-danger);
    }

    h2 {
      font-size: 24px;
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
    }
  `,
  host: { role: 'alert', '[attr.aria-labelledby]': 'headingId' },
})
export class LoadError {
  readonly heading = input.required<string>();
  readonly text = input('Check your connection and try again.');
  readonly retry = output();

  protected readonly headingId = `load-error-${nextId++}`;
}
