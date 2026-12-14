import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { ProductView } from '../../models/product-view';

export type ProductsFindAll$Params = Record<string, never>;

export function productsFindAll(
  http: HttpClient,
  rootUrl: string,
  params?: ProductsFindAll$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<ProductView[]>> {
  const rb = new RequestBuilder(rootUrl, productsFindAll.PATH, 'get');

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<ProductView[]>;
    }),
  );
}

productsFindAll.PATH = '/api/products';
