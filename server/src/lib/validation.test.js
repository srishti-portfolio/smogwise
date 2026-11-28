import { describe, expect, it } from 'vitest';
import {
  avatarSchema,
  contributionRangeSchema,
  contributionsPutSchema,
  isoDaySchema,
  lifestyleSchema,
  parse,
  passwordChangeSchema,
  profileUpdateSchema,
  signupSchema,
} from './validation.js';

const ok = (schema, value) => schema.safeParse(value).success;

describe('signupSchema', () => {
  const valid = { username: 'meera_k', email: ' Meera@Example.COM ', password: 'abc12345!', acceptPrivacy: true };

  it('normalises email to trimmed lowercase', () => {
    expect(signupSchema.parse(valid).email).toBe('meera@example.com');
  });

  it.each([
    ['short username', { username: 'ab' }],
    ['username with spaces', { username: 'bad name' }],
    ['script tag username', { username: '<script>' }],
    ['invalid email', { email: 'not-an-email' }],
    ['short password', { password: 'a1b2' }],
    ['password without number', { password: 'abcdefg!' }],
    ['password without letter', { password: '12345678!' }],
    ['password without special character', { password: 'abcd1234' }],
    ['privacy not accepted', { acceptPrivacy: false }],
  ])('rejects %s', (_name, patch) => {
    expect(ok(signupSchema, { ...valid, ...patch })).toBe(false);
  });
});

describe('lifestyleSchema', () => {
  it('deduplicates groups and defaults to empty', () => {
    expect(lifestyleSchema.parse({ sensitive: ['children', 'children'] }).sensitive).toEqual(['children']);
    expect(lifestyleSchema.parse({}).sensitive).toEqual([]);
  });

  it('rejects unknown keys and values', () => {
    expect(ok(lifestyleSchema, { commute: 'teleport' })).toBe(false);
    expect(ok(lifestyleSchema, { isAdmin: true })).toBe(false);
  });
});

describe('avatarSchema', () => {
  it('accepts small base64 images', () => {
    expect(ok(avatarSchema, 'data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
  });

  it.each([
    'data:image/svg+xml;base64,PHN2Zz4=',
    'javascript:alert(1)',
    'data:image/png;base64,abc"><script>',
    `data:image/png;base64,${'A'.repeat(400_001)}`,
  ])('rejects unsafe or oversized value %#', (value) => {
    expect(ok(avatarSchema, value)).toBe(false);
  });
});

describe('profileUpdateSchema', () => {
  it('requires at least one real field', () => {
    expect(ok(profileUpdateSchema, {})).toBe(false);
    expect(ok(profileUpdateSchema, { currentPassword: 'x' })).toBe(false);
    expect(ok(profileUpdateSchema, { username: 'new_name' })).toBe(true);
  });

  it('blocks mass-assignment of protected columns', () => {
    expect(ok(profileUpdateSchema, { username: 'ok_name', tokenVersion: 9 })).toBe(false);
  });
});

describe('passwordChangeSchema', () => {
  it('rejects reusing the current password', () => {
    expect(ok(passwordChangeSchema, { currentPassword: 'abc12345!', newPassword: 'abc12345!' })).toBe(false);
    expect(ok(passwordChangeSchema, { currentPassword: 'abc12345!', newPassword: 'xyz98765!' })).toBe(true);
  });
});

describe('dates and contributions', () => {
  it('validates real calendar days', () => {
    expect(ok(isoDaySchema, '2026-02-28')).toBe(true);
    expect(ok(isoDaySchema, '2026-02-30')).toBe(false);
    expect(ok(isoDaySchema, '22-11-2026')).toBe(false);
  });

  it('limits contribution ranges', () => {
    expect(ok(contributionRangeSchema, { from: '2026-11-01', to: '2026-11-30' })).toBe(true);
    expect(ok(contributionRangeSchema, { from: '2026-11-30', to: '2026-11-01' })).toBe(false);
    expect(ok(contributionRangeSchema, { from: '2026-01-01', to: '2026-12-31' })).toBe(false);
  });

  it('deduplicates contribution labels case-insensitively', () => {
    const { items } = contributionsPutSchema.parse({
      items: [
        { label: 'Took the metro', source: 'ai' },
        { label: 'took the METRO', source: 'custom' },
        { label: 'Composted leaves', source: 'custom', impact: null },
      ],
    });
    expect(items.map((i) => i.label)).toEqual(['Took the metro', 'Composted leaves']);
  });
});

describe('parse helper', () => {
  it('returns parsed data on success', () => {
    expect(parse(isoDaySchema, '2026-11-22')).toBe('2026-11-22');
  });

  it('throws a 400 HttpError with field details', () => {
    try {
      parse(signupSchema, { username: 'ab' });
      expect.unreachable();
    } catch (err) {
      expect(err.status).toBe(400);
      expect(err.details.some((d) => d.field === 'username')).toBe(true);
    }
  });

  it('uses a null field for root-level issues', () => {
    try {
      parse(profileUpdateSchema, {});
    } catch (err) {
      expect(err.details[0]).toEqual({ field: null, message: 'Nothing to update.' });
    }
  });
});
