import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { AccessTokenResponse } from '../../models/access-token-response';
import { LoginDto } from '../../models/login-dto';

export interface AuthLogin$Params {
  body: LoginDto;
}

export function authLogin(
  http: HttpClient,
  rootUrl: string,
  params: AuthLogin$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<AccessTokenResponse>> {
  const rb = new RequestBuilder(rootUrl, authLogin.PATH, 'post');
  if (params) {
    rb.body(params.body, 'application/json');
  }

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<AccessTokenResponse>;
    }),
  );
}

authLogin.PATH = '/api/auth/login';
