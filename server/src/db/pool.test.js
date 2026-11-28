import { describe, expect, it, vi } from 'vitest';
import { createPool } from './pool.js';

vi.mock('pg', () => ({
  default: {
    Pool: vi.fn(function Pool(options) {
      this.options = options;
    }),
  },
}));

describe('createPool', () => {
  it('requires a connection string', () => {
    expect(() => createPool('')).toThrow('DATABASE_URL is required');
    expect(() => createPool(undefined)).toThrow('DATABASE_URL is required');
  });

  it('connects to Neon over verified TLS', () => {
    const url = 'postgresql://user:pw@ep-calm-sky-pooler.ap-southeast-1.aws.neon.tech/smogwise?sslmode=require';
    const { options } = createPool(url);
    expect(options).toEqual({
      connectionString: url,
      ssl: { rejectUnauthorized: true },
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  });

  it.each(['postgresql://localhost:5432/smogwise', 'postgresql://127.0.0.1/smogwise'])(
    'skips TLS for a local database (%s)',
    (url) => {
      expect(createPool(url).options.ssl).toBe(false);
    },
  );
});
