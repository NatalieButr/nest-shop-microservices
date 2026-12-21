import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TextField } from './text-field';

@Component({
  imports: [TextField],
  template: `
    <app-text-field label="Password" type="password" revealable [control]="password" />
    <app-text-field label="Plain password" type="password" [control]="plain" />
    <app-text-field label="Email" type="email" revealable [control]="email" />
  `,
})
class Host {
  readonly password = new FormControl('correct-horse', { nonNullable: true });
  readonly plain = new FormControl('', { nonNullable: true });
  readonly email = new FormControl('', { nonNullable: true });
}

/** 001-auth T8 — show / hide the password (AC-1.6). */
describe('TextField password reveal', () => {
  let el: HTMLElement;

  beforeEach(async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  });

  const field = (index: number) => el.querySelectorAll('app-text-field')[index];
  const input = (index: number) => field(index).querySelector('input')!;
  const toggle = (index: number) => field(index).querySelector<HTMLButtonElement>('button');

  it('hides the password and offers a button that controls the input', () => {
    expect(input(0).type).toBe('password');
    const button = toggle(0)!;
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Show password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-controls')).toBe(input(0).id);
  });

  it('shows the password on click and hides it on the next click, keeping the value', async () => {
    toggle(0)!.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(input(0).type).toBe('text');
    expect(input(0).value).toBe('correct-horse');
    expect(toggle(0)!.getAttribute('aria-pressed')).toBe('true');

    toggle(0)!.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(input(0).type).toBe('password');
    expect(toggle(0)!.getAttribute('aria-pressed')).toBe('false');
  });

  it('has no button unless the field is a revealable password field', () => {
    expect(toggle(1)).toBeNull();
    expect(toggle(2)).toBeNull();
  });
});
