import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '@api/api';
import { ordersFindAll } from '@api/functions';
import { Button } from '@shared/ui/button';
import { EmptyState } from '@shared/ui/empty-state';
import { LoadError } from '@shared/ui/load-error';
import { OrderRow } from '../../components/order-row/order-row';

type View = 'loading' | 'error' | 'empty' | 'list';

/** specs/005-account US-1: the signed-in customer's orders, newest first (the API's order). */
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

  protected readonly view = computed<View>(() => {
    if (this.orders.status() === 'error') {
      const error = this.orders.error();
      // 401: sessionExpiredInterceptor is already taking the user to sign in.
      return error instanceof HttpErrorResponse && error.status === 401 ? 'loading' : 'error';
    }
    if (!this.orders.hasValue()) return 'loading';
    return this.orders.value().length ? 'list' : 'empty';
  });
}
