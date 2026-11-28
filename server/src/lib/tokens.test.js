import { describe, expect, it } from 'vitest';
import { createTokenService } from './tokens.js';

describe('token service', () => {
  const tokens = createTokenService({ secret: 's'.repeat(40), ttlSeconds: 60 });

  it('round-trips the user id and token version', () => {
    const claims = tokens.verify(tokens.sign({ id: 'u1', tokenVersion: 3 }));
    expect(claims).toMatchObject({ sub: 'u1', ver: 3, iss: 'smogwise-api', aud: 'smogwise-web' });
  });

  it('rejects tokens signed with another secret', () => {
    const other = createTokenService({ secret: 'o'.repeat(40), ttlSeconds: 60 });
    expect(() => tokens.verify(other.sign({ id: 'u1', tokenVersion: 0 }))).toThrow();
  });

  it('rejects expired tokens', () => {
    const expired = createTokenService({ secret: 's'.repeat(40), ttlSeconds: -10 });
    expect(() => tokens.verify(expired.sign({ id: 'u1', tokenVersion: 0 }))).toThrow(/expired/);
  });

  it('requires a secret', () => {
    expect(() => createTokenService({ secret: '' })).toThrow();
  });
});
