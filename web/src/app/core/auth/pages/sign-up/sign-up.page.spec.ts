import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { SignUpPage } from './sign-up.page';

const EMAIL = 'natalie@example.com';
const PASSWORD = 'correct-horse';

const httpError = (status: number) => new HttpErrorResponse({ status });

/** A promise the test resolves by hand, to look at the page while a request is in flight. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

/** 001-auth T3 — sign up (AC-1.1 … AC-1.5). */
describe('SignUpPage', () => {
  let fixture: ComponentFixture<SignUpPage>;
  let page: HTMLElement;
  let router: Router;
  const auth = { register: vi.fn<AuthService['register']>(), login: vi.fn<AuthService['login']>() };

  beforeEach(async () => {
    auth.register.mockReset().mockResolvedValue();
    auth.login.mockReset().mockResolvedValue();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(SignUpPage);
    page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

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

  const fill = (email: string, password: string, confirm = password) => {
    type('Email', email);
    type('Password', password);
    type('Confirm password', confirm);
  };

  const submitButton = () => page.querySelector<HTMLButtonElement>('button[type=submit]')!;

  /** Submits and lets the async handler and change detection finish. */
  const submit = async () => {
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };

  const text = () => page.textContent ?? '';

  it('creates the account, signs in and opens the catalog (AC-1.1)', async () => {
    fill(EMAIL, PASSWORD);
    await submit();

    expect(auth.register).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(auth.login).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('shows field errors and does not send an invalid form (AC-1.2)', async () => {
    fill('natalie@example', 'short');
    await submit();

    expect(text()).toContain('Enter a valid email');
    expect(text()).toContain('At least 8 characters');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('shows errors of untouched fields on submit too', async () => {
    await submit();

    expect(text()).toContain('Enter your email');
    expect(text()).toContain('Enter a password');
    expect(text()).toContain('Repeat the password');
  });

  it('links the error to the input for screen readers', async () => {
    fill('natalie@example', PASSWORD);
    await submit();

    const email = input('Email');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(page.querySelector(`#${email.getAttribute('aria-describedby')}`)?.textContent).toContain(
      'Enter a valid email',
    );
  });

  it('tells the user when the email is already registered, with a link to sign in (AC-1.3)', async () => {
    auth.register.mockRejectedValue(httpError(409));
    fill(EMAIL, PASSWORD);
    await submit();

    const alert = page.querySelector('[role=alert]');
    expect(alert?.textContent).toContain('An account with this email already exists');
    expect(alert?.querySelector('a')?.getAttribute('href')).toBe('/sign-in');
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('asks to wait when the gateway rate-limits sign-up (429)', async () => {
    auth.register.mockRejectedValue(httpError(429));
    fill(EMAIL, PASSWORD);
    await submit();

    expect(page.querySelector('[role=alert]')?.textContent).toContain(
      'Too many sign-up attempts. Wait a minute',
    );
    expect(auth.login).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });

  it('shows a generic error for other failures', async () => {
    auth.register.mockRejectedValue(httpError(503));
    fill(EMAIL, PASSWORD);
    await submit();

    expect(page.querySelector('[role=alert]')?.textContent).toContain(
      'Something went wrong. Try again.',
    );
    expect(submitButton().disabled).toBe(false);
  });

  it('does not send the form when the passwords do not match (AC-1.4)', async () => {
    fill(EMAIL, PASSWORD, 'correct-hors');
    await submit();

    expect(text()).toContain('Passwords do not match');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('disables the button and shows progress while the request runs (AC-1.5)', async () => {
    const register = deferred();
    auth.register.mockReturnValue(register.promise);
    fill(EMAIL, PASSWORD);

    await submit();
    expect(submitButton().disabled).toBe(true);
    expect(submitButton().textContent).toContain('Creating account…');

    await submit();
    expect(auth.register).toHaveBeenCalledTimes(1);

    register.resolve();
    await submit();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('opens sign-in with the email filled in when only the login after sign-up fails', async () => {
    auth.login.mockRejectedValue(httpError(503));
    fill(EMAIL, PASSWORD);
    await submit();

    expect(router.navigate).toHaveBeenCalledWith(['/sign-in'], { state: { email: EMAIL } });
  });

  it('lets the customer show both passwords (AC-1.6)', () => {
    const toggles = page.querySelectorAll('button[aria-label="Show password"]');
    expect(toggles).toHaveLength(2);
    expect([...toggles].map((b) => b.getAttribute('aria-controls'))).toEqual([
      input('Password').id,
      input('Confirm password').id,
    ]);
  });
});
