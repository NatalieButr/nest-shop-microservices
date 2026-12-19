import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { AuthService } from '../../services/auth.service';
import {
  emailValidators,
  newPasswordValidators,
  passwordsMatch,
} from '../../validators/credentials';
import { OrderExplainer } from '../../components/order-explainer/order-explainer';

type FormError = 'emailTaken' | 'tooManyAttempts' | 'failed';

/** specs/001-auth US-1. Sign-up = register, then login (two API calls). */
@Component({
  selector: 'app-sign-up-page',
  imports: [ReactiveFormsModule, RouterLink, Alert, Button, TextField, OrderExplainer],
  templateUrl: './sign-up.page.html',
  styleUrl: '../auth-page.scss',
})
export class SignUpPage {
  private readonly _auth = inject(AuthService);
  private readonly _router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      email: ['', emailValidators],
      password: ['', newPasswordValidators],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected readonly submitting = signal(false);
  protected readonly formError = signal<FormError | null>(null);

  protected readonly messages = {
    email: {
      required: 'Enter your email',
      pattern: 'Enter a valid email',
      maxlength: 'Email is too long',
    },
    password: {
      required: 'Enter a password',
      minlength: 'At least 8 characters',
      maxlength: 'At most 72 characters',
    },
    confirmPassword: {
      required: 'Repeat the password',
      passwordsMismatch: 'Passwords do not match',
    },
  };

  protected async submit(): Promise<void> {
    if (this.submitting()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    // confirmPassword stays in the browser: the API rejects unknown fields (AC-1.4).
    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.formError.set(null);

    try {
      await this._auth.register({ email, password });
    } catch (error) {
      this.formError.set(this._formErrorOf(error));
      this.submitting.set(false);
      return;
    }

    try {
      await this._auth.login({ email, password });
      await this._router.navigateByUrl('/');
    } catch {
      // The account exists, only the sign-in failed: let the user sign in by hand.
      await this._router.navigate(['/sign-in'], { state: { email } });
    } finally {
      this.submitting.set(false);
    }
  }

  private _formErrorOf(error: unknown): FormError {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    if (status === 409) return 'emailTaken';
    // The gateway's rate limit on register.
    if (status === 429) return 'tooManyAttempts';
    return 'failed';
  }
}
