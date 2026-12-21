import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../services/auth.service';
import { SignInPage } from './sign-in.page';

const EMAIL = 'natalie@example.com';
const PASSWORD = 'correct-horse';

const httpError = (status: number) => new HttpErrorResponse({ status });

/** A promise the test resolves by hand, to look at the page while a request is in flight. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

/** 001-auth T4 — sign in (AC-2.1, AC-2.2), "session expired" notice (AC-4.2). */
describe('SignInPage', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  let page: HTMLElement;
  const auth = { login: vi.fn<AuthService['login']>() };

  beforeEach(async () => {
    auth.login.mockReset().mockResolvedValue();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sign-in', component: SignInPage }], withComponentInputBinding()),
        { provide: AuthService, useValue: auth },
      ],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  /** Opens the page like the app does; `state` is the router navigation state. */
  const open = async (url = '/sign-in', state?: Record<string, unknown>) => {
    await router.navigateByUrl(url, { state });
    await harness.fixture.whenStable();
    page = harness.routeNativeElement!;
    // Only navigations made by the page itself from here on.
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  };

  const input = (label: string) => {
    const forId = [...page.querySelectorAll('label')].find(
      (l) => l.textContent?.trim() === label,
    )?.htmlFor;
    const el = forId ? page.querySelector<HTMLInputElement>(`#${forId}`) : null;
    if (!el) throw new Error(`No input labelled "${label}"`);
    return el;
  };

  const type = (label: string, value: string) => {
    const el = input(label);
    el.value = value;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('blur'));
  };

  const fill = (email: string, password: string) => {
    type('Email', email);
    type('Password', password);
  };

  const submitButton = () => page.querySelector<HTMLButtonElement>('button[type=submit]')!;

  /** Submits and lets the async handler and change detection finish. */
  const submit = async () => {
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await new Promise((r) => setTimeout(r));
    await harness.fixture.whenStable();
  };

  const alert = () => page.querySelector('app-alert');

  it('signs in and opens the catalog (AC-2.1)', async () => {
    await open();
    fill(EMAIL, PASSWORD);
    await submit();

    expect(auth.login).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('returns to the page the user wanted (AC-2.1)', async () => {
    await open('/sign-in?returnUrl=%2Forders%2F42');
    fill(EMAIL, PASSWORD);
    await submit();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/orders/42');
  });

  it('ignores a returnUrl that leads to another site', async () => {
    await open('/sign-in?returnUrl=%2F%2Fevil.example');
    fill(EMAIL, PASSWORD);
    await submit();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('shows the same message for a wrong email or password (AC-2.2)', async () => {
    auth.login.mockRejectedValue(httpError(401));
    await open();
    fill(EMAIL, PASSWORD);
    await submit();

    expect(alert()?.getAttribute('role')).toBe('alert');
    expect(alert()?.textContent).toContain('Wrong email or password');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });

  it('asks to wait when the gateway rate-limits sign-in (429)', async () => {
    auth.login.mockRejectedValue(httpError(429));
    await open();
    fill(EMAIL, PASSWORD);
    await submit();

    expect(alert()?.textContent).toContain('Too many sign-in attempts. Wait a minute');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });

  it('shows a generic error for other failures', async () => {
    auth.login.mockRejectedValue(httpError(503));
    await open();
    fill(EMAIL, PASSWORD);
    await submit();

    expect(alert()?.textContent).toContain('Something went wrong. Try again.');
  });

  it('shows field errors and does not send an invalid form', async () => {
    await open();
    fill('natalie@example', '');
    await submit();

    expect(page.textContent).toContain('Enter a valid email');
    expect(page.textContent).toContain('Enter your password');
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('does not check the password length: the rules may change after an account was created', async () => {
    await open();
    fill(EMAIL, 'short');
    await submit();

    expect(auth.login).toHaveBeenCalledWith({ email: EMAIL, password: 'short' });
  });

  it('disables the button and shows progress while the request runs', async () => {
    const login = deferred();
    auth.login.mockReturnValue(login.promise);
    await open();
    fill(EMAIL, PASSWORD);

    await submit();
    expect(submitButton().disabled).toBe(true);
    expect(submitButton().textContent).toContain('Signing in…');

    await submit();
    expect(auth.login).toHaveBeenCalledTimes(1);

    login.resolve();
    await submit();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('explains why the user was signed out (AC-4.2)', async () => {
    await open('/sign-in?reason=expired&returnUrl=%2Fcheckout');

    expect(alert()?.getAttribute('role')).toBe('status');
    expect(alert()?.textContent).toContain('Your session has expired. Sign in again.');
  });

  it('replaces the "session expired" notice with the result of the attempt', async () => {
    auth.login.mockRejectedValue(httpError(401));
    await open('/sign-in?reason=expired');
    fill(EMAIL, PASSWORD);
    await submit();

    expect(page.querySelectorAll('app-alert')).toHaveLength(1);
    expect(alert()?.textContent).toContain('Wrong email or password');
  });

  it('fills in the email passed from sign-up in the navigation state', async () => {
    await open('/sign-in', { email: EMAIL });

    expect(input('Email').value).toBe(EMAIL);
    expect(page.textContent).not.toContain('Enter your email');
  });

  it('links to sign up', async () => {
    await open();

    const link = [...page.querySelectorAll('a')].find((a) => a.textContent?.includes('Create one'));
    expect(link?.getAttribute('href')).toBe('/sign-up');
  });

  it('lets the customer show the password (AC-2.4)', () => {
    const toggle = page.querySelector('button[aria-label="Show password"]');
    expect(toggle?.getAttribute('aria-controls')).toBe(input('Password').id);
  });
});
