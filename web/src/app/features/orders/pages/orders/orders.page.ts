import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '@api/api';
import { ordersFindAll } from '@api/functions';
import { OrderPage, OrderView } from '@api/models';
import { Button } from '@shared/ui/button';
import { EmptyState } from '@shared/ui/empty-state';
import { LoadError } from '@shared/ui/load-error';
import { OrderRow } from '../../components/order-row/order-row';

type View = 'loading' | 'error' | 'empty' | 'list';

/** specs/005-account US-1: the signed-in customer's orders, newest first (the API's order), 20 at a time (AC-1.6). */
@Component({
  selector: 'app-orders-page',
  imports: [RouterLink, Button, EmptyState, LoadError, OrderRow],
  templateUrl: './orders.page.html',
  styleUrl: './orders.page.scss',
})
export class OrdersPage {
  private readonly _api = inject(Api);

  /** Loaded on every visit, not cached: a PENDING order may be PAID by now. */
  protected readonly placeholders = [1, 2, 3];

  protected readonly orders = resource({ loader: () => this._api.invoke(ordersFindAll) });

  /** Pages loaded with "Show more"; reset whenever the first page (re)loads. */
  private readonly _more = linkedSignal<
    OrderPage | undefined,
    { items: OrderView[]; nextCursor: string | null }
  >({
    source: () => this.orders.value(),
    computation: (first) => ({ items: [], nextCursor: first?.nextCursor ?? null }),
  });

  protected readonly list = computed(() => [
    ...(this.orders.value()?.items ?? []),
    ...this._more().items,
  ]);
  protected readonly hasMore = computed(() => this._more().nextCursor !== null);
  protected readonly loadingMore = signal(false);
  protected readonly loadMoreFailed = signal(false);

  protected async loadMore(): Promise<void> {
    const cursor = this._more().nextCursor;
    if (!cursor || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.loadMoreFailed.set(false);
    try {
      const page = await this._api.invoke(ordersFindAll, { cursor });
      this._more.update((more) => ({
        items: [...more.items, ...page.items],
        nextCursor: page.nextCursor,
      }));
    } catch {
      // The orders already shown stay; "Show more" tries again.
      this.loadMoreFailed.set(true);
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected readonly view = computed<View>(() => {
    if (this.orders.status() === 'error') {
      const error = this.orders.error();
      // 401: sessionExpiredInterceptor is already taking the user to sign in.
      return error instanceof HttpErrorResponse && error.status === 401 ? 'loading' : 'error';
    }
    if (!this.orders.hasValue()) return 'loading';
    return this.orders.value().items.length ? 'list' : 'empty';
  });
}
