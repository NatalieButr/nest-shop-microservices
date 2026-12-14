import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

export type AuthLogout$Params = Record<string, never>;

export function authLogout(
  http: HttpClient,
  rootUrl: string,
  params?: AuthLogout$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<void>> {
  const rb = new RequestBuilder(rootUrl, authLogout.PATH, 'post');

  return http.request(rb.build({ responseType: 'text', accept: '*/*', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r.clone({ body: undefined }) as StrictHttpResponse<void>;
    }),
  );
}

authLogout.PATH = '/api/auth/logout';
