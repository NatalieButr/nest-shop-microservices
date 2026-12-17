import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Api } from '../api/api';
import { ordersFindOne } from '../api/functions';
import { OrderStatus, OrderView } from '../api/models';

/** AC-2.1: the status is checked every second while the payment is in progress. */
export const POLL_INTERVAL_MS = 1_000;
/** AC-2.4: after that, "Still processing" and a Refresh button. */
export const POLL_TIMEOUT_MS = 30_000;

export type OrderState =
  | { kind: 'loading' }
  | { kind: 'ready'; order: OrderView }
  | { kind: 'not-found' }
  | { kind: 'error' };

/**
 * Loads one order and polls it while it is PENDING (specs/004-checkout, plan "Tracking the order").
 * Provided by the order page: destroying the page stops the polling.
 *
 * The next request goes out POLL_INTERVAL_MS after the previous answer, so requests never overlap.
 * Each start (track, refresh) is a new round; answers of an older round are ignored.
 */
@Injectable()
export class OrderTracker {
  private readonly api = inject(Api);

  private readonly current = signal<OrderState>({ kind: 'loading' });
  private readonly timedOut = signal(false);

  readonly state = this.current.asReadonly();
  /** AC-2.4: polling stopped while the order is still PENDING. */
  readonly stillProcessing = this.timedOut.asReadonly();

  private id: string | null = null;
  private round = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  track(id: string): void {
    this.id = id;
    this.current.set({ kind: 'loading' });
    this.start();
  }

  /** "Refresh" after AC-2.4, "Try again" after a load error: a new round of up to POLL_TIMEOUT_MS. */
  refresh(): void {
    if (this.id === null) return;
    if (this.current().kind !== 'ready') this.current.set({ kind: 'loading' });
    this.start();
  }

  private start(): void {
    this.stop();
    this.timedOut.set(false);
    void this.check(this.id!, this.round, Date.now() + POLL_TIMEOUT_MS);
  }

  private stop(): void {
    this.round++;
    clearTimeout(this.timer);
  }

  private async check(id: string, round: number, deadline: number): Promise<void> {
    let order: OrderView | undefined;
    try {
      order = await this.api.invoke(ordersFindOne, { id });
    } catch (error) {
      if (round !== this.round) return;
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      // 400: a malformed id (the gateway's ParseUUIDPipe) is not found either.
      if (status === 404 || status === 400) return this.current.set({ kind: 'not-found' });
      if (status === 401) return; // sessionExpiredInterceptor takes over
      // A failed first load is shown; a failed check during polling is skipped, the next one may work.
      if (this.current().kind !== 'ready') return this.current.set({ kind: 'error' });
    }
    if (round !== this.round) return;

    if (order) {
      this.current.set({ kind: 'ready', order });
      if (order.status !== OrderStatus.PENDING) return;
    }
    if (Date.now() >= deadline) return this.timedOut.set(true);
    this.timer = setTimeout(() => void this.check(id, round, deadline), POLL_INTERVAL_MS);
  }
}
