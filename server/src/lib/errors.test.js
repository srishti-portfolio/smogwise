import { describe, expect, it } from 'vitest';
import { HttpError, mapUniqueViolation } from './errors.js';

describe('errors', () => {
  it('maps Postgres unique violations to friendly 409s', () => {
    expect(mapUniqueViolation({ code: '23505', constraint: 'users_email_key' }).message).toMatch(/email/);
    expect(mapUniqueViolation({ code: '23505', constraint: 'users_username_key' }).message).toMatch(/username/);
    const generic = mapUniqueViolation({ code: '23505' });
    expect(generic).toBeInstanceOf(HttpError);
    expect(generic.status).toBe(409);
  });

  it('passes other errors through untouched', () => {
    const err = new Error('boom');
    expect(mapUniqueViolation(err)).toBe(err);
  });
});
