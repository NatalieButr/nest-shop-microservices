import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderStatus } from '@api/models';
import { CatalogService } from '@core/catalog/catalog.service';
import { shortOrderId } from '@shared/order-id';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { LoadError } from '@shared/ui/load-error';
import { StatusBadge } from '@shared/ui/status-badge';
import { OrderItems, orderLines } from '../../components/order-items/order-items';
import { OrderTimeline } from '../../components/order-timeline/order-timeline';
import { OrderTracker } from '../../state/order-tracker';

/** specs/004-checkout US-2: the order and its payment status, polled until paid or cancelled. */
@Component({
  selector: 'app-order-page',
  imports: [DatePipe, RouterLink, Alert, Button, LoadError, StatusBadge, OrderItems, OrderTimeline],
  templateUrl: './order.page.html',
  styleUrl: './order.page.scss',
  // One tracker per page: leaving the page stops the polling.
  providers: [OrderTracker],
})
export class OrderPage {
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly tracker = inject(OrderTracker);
  private readonly _catalog = inject(CatalogService);
  protected readonly Status = OrderStatus;
  private readonly _heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  /** The order once loaded and the catalog (product names) is no longer loading. */
  protected readonly order = computed(() => {
    const state = this.tracker.state();
    return state.kind === 'ready' && this._catalog.status() !== 'loading' ? state.order : null;
  });

  protected readonly view = computed(() => {
    const kind = this.tracker.state().kind;
    if (kind === 'ready') return this.order() ? 'ready' : 'loading';
    return kind;
  });

  protected readonly title = computed(() => {
    const order = this.order();
    if (order) return `Order ${shortOrderId(order.id)}`;
    return this.view() === 'not-found' ? 'Order not found' : 'Order';
  });

  protected readonly lines = computed(() => {
    const order = this.order();
    return order ? orderLines(order, (id) => this._catalog.find(id)) : [];
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.tracker.track(id));
    });
    // Arriving from "Place order": the new page is read out from its heading.
    afterNextRender(() => this._heading().nativeElement.focus());
  }
}
