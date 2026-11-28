import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrate } from './migrate.js';

const pool = vi.hoisted(() => ({ query: vi.fn(async () => ({ rows: [] })), end: vi.fn(async () => {}) }));
vi.mock('dotenv/config', () => ({}));
vi.mock('./pool.js', () => ({ createPool: vi.fn(() => pool) }));

function fakeDb(...results) {
  const query = vi.fn();
  results.forEach((r) => {
    if (r instanceof Error) query.mockRejectedValueOnce(r);
    else query.mockResolvedValueOnce({ rows: [], rowCount: 0, ...r });
  });
  return { query };
}

const sqlOf = (db, call = 0) => db.query.mock.calls[call][0];

describe('migrate', () => {
  it('runs the schema SQL', async () => {
    const db = fakeDb({});
    await migrate(db, async () => 'CREATE TABLE x ();');
    expect(sqlOf(db)).toBe('CREATE TABLE x ();');
  });

  it('ships an idempotent schema file', async () => {
    const db = fakeDb({});
    await migrate(db);
    const sql = sqlOf(db);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS users/);
    expect(sql).toMatch(/ON DELETE CASCADE/);
    expect(sql).not.toMatch(/CREATE TABLE (?!IF NOT EXISTS)/);
  });
});

describe('npm run migrate (command-line entry point)', () => {
  const originalArgv1 = process.argv[1];

  afterEach(() => {
    process.argv[1] = originalArgv1;
    vi.restoreAllMocks();
  });

  async function runAsScript() {
    process.argv[1] = fileURLToPath(new URL('./migrate.js', import.meta.url));
    vi.resetModules();
    await import('./migrate.js');
  }

  it('applies the schema to DATABASE_URL and closes the pool', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    pool.query.mockClear();
    pool.end.mockClear();
    await runAsScript();
    expect(pool.query).toHaveBeenCalledWith(expect.stringMatching(/CREATE TABLE IF NOT EXISTS users/));
    expect(log).toHaveBeenCalledWith('Database schema is up to date.');
    expect(pool.end).toHaveBeenCalledOnce();
  });

  it('still closes the pool when the migration fails', async () => {
    pool.end.mockClear();
    pool.query.mockRejectedValueOnce(new Error('permission denied'));
    await expect(runAsScript()).rejects.toThrow('permission denied');
    expect(pool.end).toHaveBeenCalledOnce();
  });

  it('does nothing extra when imported as a module', async () => {
    pool.query.mockClear();
    vi.resetModules();
    await import('./migrate.js');
    expect(pool.query).not.toHaveBeenCalled();
  });
});
