import { describe, expect, it } from 'vitest';
import { createPasswordHasher } from './password.js';

describe('password hasher', () => {
  const hasher = createPasswordHasher({ rounds: 4 });

  it('hashes and verifies passwords', async () => {
    const hash = await hasher.hash('cleanAir2026');
    expect(hash).not.toContain('cleanAir2026');
    expect(await hasher.verify('cleanAir2026', hash)).toBe(true);
    expect(await hasher.verify('wrong-pass1', hash)).toBe(false);
  });

  it('returns false (after doing equivalent work) when there is no hash', async () => {
    expect(await hasher.verify('anything1', null)).toBe(false);
  });
});
