import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { CreateOrderDto } from '../../models/create-order-dto';
import { OrderView } from '../../models/order-view';

export interface OrdersCreate$Params {
  body: CreateOrderDto;
}

export function ordersCreate(
  http: HttpClient,
  rootUrl: string,
  params: OrdersCreate$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<OrderView>> {
  const rb = new RequestBuilder(rootUrl, ordersCreate.PATH, 'post');
  if (params) {
    rb.body(params.body, 'application/json');
  }

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<OrderView>;
    }),
  );
}

ordersCreate.PATH = '/api/orders';
