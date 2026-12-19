import { FormControl, FormGroup } from '@angular/forms';
import { emailValidators, newPasswordValidators, passwordsMatch } from './credentials';

/** 001-auth T3 — AC-1.2, AC-1.4: the browser mirrors the API rules. */
describe('credential validators', () => {
  const email = (value: string) => new FormControl(value, emailValidators).errors;
  const password = (value: string) => new FormControl(value, newPasswordValidators).errors;

  it.each(['natalie@example.com', 'a.b+shop@mail.example.co'])('accepts the email %s', (value) => {
    expect(email(value)).toBeNull();
  });

  it.each(['', 'natalie', 'natalie@example', 'nat alie@example.com', '@example.com'])(
    'rejects the email "%s"',
    (value) => {
      expect(email(value)).not.toBeNull();
    },
  );

  it('accepts a password of 8 to 72 characters', () => {
    expect(password('x'.repeat(8))).toBeNull();
    expect(password('x'.repeat(72))).toBeNull();
  });

  it('rejects a password shorter than 8 or longer than 72 characters', () => {
    expect(password('x'.repeat(7))).toHaveProperty('minlength');
    expect(password('x'.repeat(73))).toHaveProperty('maxlength');
  });

  describe('passwordsMatch', () => {
    const group = (pass: string, confirm: string) =>
      new FormGroup(
        { password: new FormControl(pass), confirmPassword: new FormControl(confirm) },
        { validators: passwordsMatch },
      ).errors;

    it('passes when both are equal', () => {
      expect(group('correct-horse', 'correct-horse')).toBeNull();
    });

    it('fails when they differ', () => {
      expect(group('correct-horse', 'correct-hors')).toEqual({ passwordsMismatch: true });
    });

    it('stays silent while the confirmation is empty', () => {
      expect(group('correct-horse', '')).toBeNull();
    });
  });
});
