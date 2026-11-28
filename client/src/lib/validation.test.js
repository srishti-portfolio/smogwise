import { describe, expect, it } from 'vitest';
import {
  errorsFromApi,
  passwordChecks,
  validateEmail,
  validateLogin,
  validateNewPassword,
  validateSignup,
  validateUsername,
} from './validation.js';

describe('validation', () => {
  it('validates usernames like the server', () => {
    expect(validateUsername('')).toMatch(/Choose/);
    expect(validateUsername('ab')).toMatch(/at least 3/);
    expect(validateUsername('a'.repeat(31))).toMatch(/at most 30/);
    expect(validateUsername('bad name')).toMatch(/letters, numbers/);
    expect(validateUsername('meera_k')).toBeNull();
  });

  it('validates emails', () => {
    expect(validateEmail('')).toMatch(/Enter your email/);
    expect(validateEmail('nope')).toMatch(/valid email/);
    expect(validateEmail(`${'a'.repeat(250)}@x.co`)).toMatch(/valid email/);
    expect(validateEmail(' a@b.co ')).toBeNull();
  });

  it('reports password requirements', () => {
    expect(passwordChecks('abc').map((c) => c.met)).toEqual([false, true, false, false]);
    expect(passwordChecks('abc1!').map((c) => c.id)).toEqual(['length', 'letter', 'number', 'special']);
    expect(passwordChecks('abc1!').find((c) => c.id === 'special').met).toBe(true);
    expect(passwordChecks().every((c) => !c.met)).toBe(true);
    expect(validateNewPassword('')).toMatch(/Create/);
    expect(validateNewPassword('abcdefgh')).toMatch(/number/);
    expect(validateNewPassword('abcdefg1')).toMatch(/special character/);
    expect(validateNewPassword('a'.repeat(129) + '1')).toMatch(/at most/);
    expect(validateNewPassword('cleanAir2026!')).toBeNull();
  });

  it('collects only failing fields for signup and login', () => {
    expect(validateSignup({ username: 'meera', email: 'a@b.co', password: 'abc12345!', acceptPrivacy: true })).toEqual({});
    expect(Object.keys(validateSignup({ username: '', email: '', password: '', acceptPrivacy: false }))).toEqual([
      'username',
      'email',
      'password',
      'acceptPrivacy',
    ]);
    expect(validateLogin({ email: 'a@b.co', password: '' })).toEqual({ password: 'Enter your password.' });
  });

  it('maps API errors to fields or a form message', () => {
    expect(
      errorsFromApi({
        message: 'Bad',
        details: [
          { field: 'email', message: 'Taken' },
          { field: 'email', message: 'Second' },
          { field: null, message: 'x' },
        ],
      }),
    ).toEqual({ fields: { email: 'Taken' }, form: null });
    expect(errorsFromApi({ message: 'Server down' })).toEqual({ fields: {}, form: 'Server down' });
    expect(errorsFromApi(undefined).form).toBe('Something went wrong.');
  });
});
