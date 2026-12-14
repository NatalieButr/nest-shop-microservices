import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { StrictHttpResponse } from '../../strict-http-response';
import { RequestBuilder } from '../../request-builder';

import { PublicUser } from '../../models/public-user';
import { RegisterDto } from '../../models/register-dto';

export interface AuthRegister$Params {
  body: RegisterDto;
}

export function authRegister(
  http: HttpClient,
  rootUrl: string,
  params: AuthRegister$Params,
  context?: HttpContext,
): Observable<StrictHttpResponse<PublicUser>> {
  const rb = new RequestBuilder(rootUrl, authRegister.PATH, 'post');
  if (params) {
    rb.body(params.body, 'application/json');
  }

  return http.request(rb.build({ responseType: 'json', accept: 'application/json', context })).pipe(
    filter((r): r is HttpResponse<unknown> => r instanceof HttpResponse),
    map((r) => {
      return r as StrictHttpResponse<PublicUser>;
    }),
  );
}

authRegister.PATH = '/api/auth/register';
