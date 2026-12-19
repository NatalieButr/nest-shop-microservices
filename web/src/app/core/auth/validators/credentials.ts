import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

/**
 * Stricter than Validators.email, which accepts "natalie@example" (no dot in the domain).
 * The API (class-validator IsEmail) rejects that, so the browser should too.
 */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Same rules as RegisterDto on the API: the browser check is for UX, the API check is the real one. */
export const emailValidators: ValidatorFn[] = [
  Validators.required,
  Validators.maxLength(254),
  Validators.pattern(EMAIL_PATTERN),
];

/** 8–72: bcrypt ignores everything after 72 bytes. */
export const newPasswordValidators: ValidatorFn[] = [
  Validators.required,
  Validators.minLength(8),
  Validators.maxLength(72),
];

/** Group validator (AC-1.4). Silent while the confirmation is empty: `required` covers that. */
export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password: unknown = group.get('password')?.value;
  const confirmPassword: unknown = group.get('confirmPassword')?.value;
  return confirmPassword && password !== confirmPassword ? { passwordsMismatch: true } : null;
}
