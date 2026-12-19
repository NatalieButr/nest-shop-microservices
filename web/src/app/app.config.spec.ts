import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { appConfig } from './app.config';
import { AuthService } from '@core/auth/services/auth.service';

/** 001-auth T1: the session is loaded before the app renders (no flash of "signed out" on reload). */
describe('appConfig', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
  });

  it('loads the session on app start and waits for it', async () => {
    const http = TestBed.inject(HttpTestingController);
    const init = TestBed.inject(ApplicationInitStatus);

    http.expectOne('/api/users/me').flush({
      id: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
      email: 'natalie@example.com',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
    await init.donePromise;

    expect(TestBed.inject(AuthService).isSignedIn()).toBe(true);
    http.verify();
  });
});
