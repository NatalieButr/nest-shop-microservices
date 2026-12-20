import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { OrderPage } from '../../models/order-page';

export interface OrdersFindAll$Params {
  /**
   * Orders per page, 1–100.
   */
  limit?: number;

  /**
   * `nextCursor` of the previous page; omit for the first page.
   */
  cursor?: string;
}

export function ordersFindAll(
  http: HttpClient,
  rootUrl: string,
  params?: OrdersFindAll$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<OrderPage>> {
  const rb = new RequestBuilder(rootUrl, ordersFindAll.PATH, 'get');
  if (params) {
    rb.query('limit', params.limit, {});
    rb.query('cursor', params.cursor, {});
  }

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<OrderPage>;
    }),
  );
}

ordersFindAll.PATH = '/api/orders';
