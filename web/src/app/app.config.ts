import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from '@core/auth/services/auth.service';
import { sessionExpiredInterceptor } from '@core/auth/interceptors/session-expired.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Same origin as /api (dev proxy, nginx in Docker): the session cookie is sent automatically.
    provideHttpClient(withFetch(), withInterceptors([sessionExpiredInterceptor])),
    // Start-up waits for the session, so a reload never flashes the signed-out UI (AC-2.3).
    provideAppInitializer(() => inject(AuthService).loadSession()),
  ],
};
