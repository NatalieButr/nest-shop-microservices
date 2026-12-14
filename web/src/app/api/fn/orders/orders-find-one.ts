import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { OrderView } from '../../models/order-view';

export interface OrdersFindOne$Params {
  id: string;
}

export function ordersFindOne(
  http: HttpClient,
  rootUrl: string,
  params: OrdersFindOne$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<OrderView>> {
  const rb = new RequestBuilder(rootUrl, ordersFindOne.PATH, 'get');
  if (params) {
    rb.path('id', params.id, {});
  }

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<OrderView>;
    }),
  );
}

ordersFindOne.PATH = '/api/orders/{id}';
