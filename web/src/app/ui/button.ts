import { booleanAttribute, Component, input } from '@angular/core';

/**
 * Design system Button on a native <button> (keyboard, form submit and disabled for free),
 * or on <a> for navigation that looks like a button (`loading`/`disabled` are for <button> only).
 * `loading` keeps the width, shows a spinner and blocks clicks (AC-1.5: no double submit).
 */
@Component({
  // Attribute selector on purpose: keeps the native <button> (like Angular Material's mat-button).
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[appButton], a[appButton]',
  template: `
    @if (loading()) {
      <span class="spinner" aria-hidden="true"></span>
    }
    <ng-content />
  `,
  styleUrl: './button.scss',
  host: {
    '[class]': "'button button--' + kind()",
    // An attribute, not the property: <a> has no `disabled` property.
    '[attr.disabled]': '(disabled() || loading()) || null',
    '[attr.aria-busy]': 'loading() || null',
  },
})
export class Button {
  readonly kind = input<'primary' | 'secondary' | 'ghost'>('primary');
  readonly loading = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
}
