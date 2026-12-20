import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { AccessTokenResponse } from '../../models/access-token-response';

export type AuthRefresh$Params = Record<string, never>;

export function authRefresh(
  http: HttpClient,
  rootUrl: string,
  params?: AuthRefresh$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<AccessTokenResponse>> {
  const rb = new RequestBuilder(rootUrl, authRefresh.PATH, 'post');

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<AccessTokenResponse>;
    }),
  );
}

authRefresh.PATH = '/api/auth/refresh';
