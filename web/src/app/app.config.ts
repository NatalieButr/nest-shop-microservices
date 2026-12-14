import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './auth/auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Same origin as /api (dev proxy, nginx in Docker): the session cookie is sent automatically.
    // 001-auth adds sessionExpiredInterceptor here.
    provideHttpClient(withFetch(), withInterceptors([])),
    // Start-up waits for the session, so a reload never flashes the signed-out UI (AC-2.3).
    provideAppInitializer(() => inject(AuthService).loadSession()),
  ],
};
