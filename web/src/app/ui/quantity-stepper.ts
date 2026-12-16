import { Component, input, output } from '@angular/core';
import { Icon } from './icon';

/**
 * design-system.md "Quantity stepper": − / value / +. A button at its bound is aria-disabled, not disabled:
 * a disabled button loses focus right after the click that reached the bound.
 */
@Component({
  selector: 'app-quantity-stepper',
  imports: [Icon],
  template: `
    <button
      type="button"
      aria-label="Decrease quantity"
      [attr.aria-disabled]="atMin() || null"
      (click)="step(-1)"
    >
      <app-icon name="minus" [size]="16" />
    </button>
    <output>{{ value() }}</output>
    <button
      type="button"
      aria-label="Increase quantity"
      [attr.aria-disabled]="atMax() || null"
      (click)="step(1)"
    >
      <app-icon name="plus" [size]="16" />
    </button>
  `,
  styleUrl: './quantity-stepper.scss',
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class QuantityStepper {
  readonly value = input.required<number>();
  readonly min = input(1);
  readonly max = input(Number.MAX_SAFE_INTEGER);
  /** Accessible name of the group, e.g. "Quantity, Linea Icon Pack". */
  readonly label = input.required<string>();
  readonly valueChange = output<number>();

  protected atMin(): boolean {
    return this.value() <= this.min();
  }

  protected atMax(): boolean {
    return this.value() >= this.max();
  }

  protected step(by: 1 | -1): void {
    if (by < 0 ? this.atMin() : this.atMax()) return;
    this.valueChange.emit(this.value() + by);
  }
}
