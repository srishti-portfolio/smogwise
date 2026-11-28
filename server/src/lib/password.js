import bcrypt from 'bcryptjs';

/**
 * Password hashing with bcrypt. `rounds` is injectable so tests stay fast
 * while production uses a strong work factor.
 */
export function createPasswordHasher({ rounds = 12 } = {}) {
  // Pre-computed hash used to equalise timing when an account does not exist,
  // so response time does not reveal which emails are registered.
  const dummyHash = bcrypt.hashSync('timing-equaliser-not-a-real-password', rounds);

  return {
    hash: (plain) => bcrypt.hash(plain, rounds),
    async verify(plain, hash) {
      if (!hash) {
        await bcrypt.compare(plain, dummyHash);
        return false;
      }
      return bcrypt.compare(plain, hash);
    },
  };
}
