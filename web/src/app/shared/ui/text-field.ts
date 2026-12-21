import { booleanAttribute, Component, computed, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { switchMap } from 'rxjs';
import { Icon } from './icon';

let nextId = 0;

/**
 * Design system Text field: label above, hint or error below, linked to the input with aria-describedby.
 * Errors show once the field is touched (blur or a submit attempt that calls markAllAsTouched()).
 */
@Component({
  selector: 'app-text-field',
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './text-field.html',
  styleUrl: './text-field.scss',
})
export class TextField {
  readonly label = input.required<string>();
  readonly control = input.required<FormControl<string>>();
  /** Message per validator key, e.g. `{ required: 'Enter your email' }`. The first matching key wins. */
  readonly messages = input<Record<string, string>>({});
  /** Errors that belong to the form group but are shown here (e.g. "passwords do not match"). */
  readonly extraErrors = input<ValidationErrors | null>(null);
  readonly hint = input<string>();
  readonly type = input<'text' | 'email' | 'password'>('text');
  readonly autocomplete = input<string>();
  readonly placeholder = input<string>();
  /** Password fields only: a button that shows and hides what was typed. */
  readonly revealable = input(false, { transform: booleanAttribute });

  protected readonly revealed = signal(false);
  protected readonly canReveal = computed(() => this.revealable() && this.type() === 'password');
  protected readonly inputType = computed(() =>
    this.canReveal() && this.revealed() ? 'text' : this.type(),
  );

  protected readonly id = `field-${nextId++}`;

  // FormControl state is not a signal: re-read it on every control event (value, status, touched).
  private readonly _controlEvent = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c.events)),
  );

  protected readonly error = computed(() => {
    this._controlEvent();
    const control = this.control();
    if (!control.touched) return null;
    const errors = { ...control.errors, ...this.extraErrors() };
    const key = Object.keys(this.messages()).find((k) => k in errors);
    return key ? this.messages()[key] : null;
  });
}
