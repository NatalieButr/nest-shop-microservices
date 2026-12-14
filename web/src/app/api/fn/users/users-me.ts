import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { PublicUser } from '../../models/public-user';

export type UsersMe$Params = Record<string, never>;

export function usersMe(
  http: HttpClient,
  rootUrl: string,
  params?: UsersMe$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<PublicUser>> {
  const rb = new RequestBuilder(rootUrl, usersMe.PATH, 'get');

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<PublicUser>;
    }),
  );
}

usersMe.PATH = '/api/users/me';
