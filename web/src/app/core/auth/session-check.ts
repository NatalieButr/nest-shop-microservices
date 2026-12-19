import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Marks a call whose 401 is an expected answer (login, "who am I?"), not an expired session:
 * sessionExpiredInterceptor leaves it alone. Set at the call site, so a new auth endpoint
 * can't slip through a URL list. Own file: AuthService and the interceptor both need it.
 */
export const SESSION_CHECK = new HttpContextToken<boolean>(() => false);

export const sessionCheck = () => new HttpContext().set(SESSION_CHECK, true);
