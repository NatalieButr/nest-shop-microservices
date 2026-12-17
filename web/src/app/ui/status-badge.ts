import { Component, computed, input } from '@angular/core';
import { OrderStatus } from '../api/models';
import { Icon, IconName } from './icon';

interface Look {
  label: string;
  tone: 'pending' | 'success' | 'danger';
  /** null: the animated dot (pending). */
  icon: IconName | null;
}

const LOOKS: Record<OrderStatus, Look> = {
  [OrderStatus.PENDING]: { label: 'Payment in progress', tone: 'pending', icon: null },
  [OrderStatus.PAID]: { label: 'Paid', tone: 'success', icon: 'circle-check' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', tone: 'danger', icon: 'circle-x' },
};

/** Design system "Status badge": a pill with an icon (or the pending dot) and a label, never colour alone. */
@Component({
  selector: 'app-status-badge',
  imports: [Icon],
  template: `
    @if (look().icon; as icon) {
      <app-icon [name]="icon" [size]="16" />
    } @else {
      <span class="dot" aria-hidden="true"></span>
    }
    {{ look().label }}
  `,
  styleUrl: './status-badge.scss',
  host: { '[class]': "'status-badge status-badge--' + look().tone" },
})
export class StatusBadge {
  readonly status = input.required<OrderStatus>();
  protected readonly look = computed(() => LOOKS[this.status()]);
}
