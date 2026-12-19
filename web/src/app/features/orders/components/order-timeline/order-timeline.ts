import { Component, computed, input } from '@angular/core';
import { OrderStatus } from '@api/models';
import { Icon, IconName } from '@shared/ui/icon';

type StepState = 'done' | 'current' | 'upcoming' | 'success' | 'danger';

interface Step {
  title: string;
  icon: IconName;
  state: StepState;
}

/** What a screen reader hears before each step title: the state is not shown by colour alone. */
const SPOKEN: Record<StepState, string> = {
  done: 'Done:',
  current: 'In progress:',
  upcoming: 'Not yet:',
  success: 'Done:',
  danger: 'Failed:',
};

const created: Step = { title: 'Order created', icon: 'receipt', state: 'done' };
const processed: Step = { title: 'Payment processed', icon: 'check', state: 'done' };

const STEPS: Record<OrderStatus, Step[]> = {
  [OrderStatus.PENDING]: [
    created,
    { title: 'Payment in progress', icon: 'loader-circle', state: 'current' },
    { title: 'Payment result', icon: 'circle-check', state: 'upcoming' },
  ],
  [OrderStatus.PAID]: [
    created,
    processed,
    { title: 'Paid', icon: 'circle-check', state: 'success' },
  ],
  [OrderStatus.CANCELLED]: [
    created,
    processed,
    { title: 'Cancelled', icon: 'circle-x', state: 'danger' },
  ],
};

/** Design system "Order timeline": created → paying → paid / cancelled, the saga made visible. */
@Component({
  selector: 'app-order-timeline',
  imports: [Icon],
  template: `
    <ol aria-label="Order progress">
      @for (step of steps(); track step.title; let last = $last) {
        <li
          [attr.data-state]="step.state"
          [attr.aria-current]="isCurrent(step, last) ? 'step' : null"
        >
          <span class="marker"><app-icon [name]="step.icon" [size]="16" /></span>
          <span class="visually-hidden">{{ spoken[step.state] }}</span>
          <span class="title">{{ step.title }}</span>
        </li>
      }
    </ol>
  `,
  styleUrl: './order-timeline.scss',
})
export class OrderTimeline {
  readonly status = input.required<OrderStatus>();
  protected readonly steps = computed(() => STEPS[this.status()]);
  protected readonly spoken = SPOKEN;

  /** The running step while pending, the final one after. */
  protected isCurrent(step: Step, last: boolean): boolean {
    return step.state === 'current' || (last && step.state !== 'upcoming');
  }
}
