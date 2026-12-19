import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { AuthService } from '@core/auth/services/auth.service';
import { fakeCatalog } from '@testing/catalog';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal(null) } },
        fakeCatalog().provider,
      ],
    }).compileComponents();
  });

  it('renders the header, then the router outlet inside <main>', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const main = root.querySelector('main');
    expect(main?.querySelector('router-outlet')).not.toBeNull();
    expect(root.querySelector('app-header + main')).not.toBeNull();
  });
});
