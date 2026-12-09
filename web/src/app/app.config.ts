import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Same origin as /api (dev proxy, nginx in Docker): the session cookie is sent automatically.
    // 001-auth adds sessionExpiredInterceptor here.
    provideHttpClient(withFetch(), withInterceptors([])),
  ],
};
