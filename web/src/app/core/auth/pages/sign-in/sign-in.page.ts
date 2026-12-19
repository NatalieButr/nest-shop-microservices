import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { AuthService } from '../../services/auth.service';
import { emailValidators } from '../../validators/credentials';
import { OrderExplainer } from '../../components/order-explainer/order-explainer';
import { safeReturnUrl } from '../../utils/return-url';

type FormError = 'wrongCredentials' | 'tooManyAttempts' | 'failed';

/** specs/001-auth US-2. Query params come in as inputs (withComponentInputBinding). */
@Component({
  selector: 'app-sign-in-page',
  imports: [ReactiveFormsModule, RouterLink, Alert, Button, TextField, OrderExplainer],
  templateUrl: './sign-in.page.html',
  styleUrl: '../auth-page.scss',
})
export class SignInPage {
  private readonly _auth = inject(AuthService);
  private readonly _router = inject(Router);

  /** Set by authGuard and sessionExpiredInterceptor; checked by safeReturnUrl before use. */
  readonly returnUrl = input<string>();
  /** `expired` when sessionExpiredInterceptor signed the user out (AC-4.2). */
  readonly reason = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    // Sign-up passes the email in the navigation state, not in the URL (it would end up in history).
    email: [this._emailFromNavigation(), emailValidators],
    // No length rules: they are for new passwords and may change after an account was created.
    password: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  protected readonly formError = signal<FormError | null>(null);
  /** The notice explains the last sign-out until the user tries again. */
  private readonly _attempted = signal(false);
  protected readonly sessionExpired = computed(
    () => this.reason() === 'expired' && !this._attempted(),
  );

  protected readonly messages = {
    email: {
      required: 'Enter your email',
      pattern: 'Enter a valid email',
      maxlength: 'Email is too long',
    },
    password: { required: 'Enter your password' },
  };

  protected async submit(): Promise<void> {
    if (this.submitting()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.submitting.set(true);
    this._attempted.set(true);
    this.formError.set(null);

    try {
      await this._auth.login(this.form.getRawValue());
    } catch (error) {
      this.formError.set(this._formErrorOf(error));
      this.submitting.set(false);
      return;
    }

    try {
      await this._router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } finally {
      this.submitting.set(false);
    }
  }

  private _formErrorOf(error: unknown): FormError {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    // Same message for an unknown email and a wrong password (AC-2.2): the API does the same.
    if (status === 401) return 'wrongCredentials';
    // The gateway's rate limit on login: retrying right away only extends the wait.
    if (status === 429) return 'tooManyAttempts';
    return 'failed';
  }

  private _emailFromNavigation(): string {
    const email: unknown = this._router.currentNavigation()?.extras.state?.['email'];
    return typeof email === 'string' ? email : '';
  }
}
