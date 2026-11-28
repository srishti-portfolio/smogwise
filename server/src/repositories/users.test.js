import { describe, expect, it, vi } from 'vitest';
import { createUserRepository, publicUser, toUser } from './users.js';

const USER_ROW = {
  id: 'u1',
  username: 'meera_k',
  email: 'meera@example.com',
  avatar: null,
  lifestyle: { commute: 'car' },
  token_version: 2,
  created_at: '2026-11-22T00:00:00Z',
};

function fakeDb(...results) {
  const query = vi.fn();
  results.forEach((r) => {
    if (r instanceof Error) query.mockRejectedValueOnce(r);
    else query.mockResolvedValueOnce({ rows: [], rowCount: 0, ...r });
  });
  return { query };
}

const sqlOf = (db, call = 0) => db.query.mock.calls[call][0];

const paramsOf = (db, call = 0) => db.query.mock.calls[call][1];

describe('user mapping', () => {
  it('maps rows and strips private fields for the browser', () => {
    const user = toUser(USER_ROW);
    expect(user.tokenVersion).toBe(2);
    expect(publicUser(user)).toEqual({
      id: 'u1',
      username: 'meera_k',
      email: 'meera@example.com',
      avatar: null,
      lifestyle: { commute: 'car' },
      createdAt: '2026-11-22T00:00:00Z',
    });
    expect(toUser(undefined)).toBeNull();
    expect(toUser({ ...USER_ROW, lifestyle: null, avatar: undefined }).lifestyle).toEqual({});
  });
});

describe('user repository', () => {
  it('creates users with parameterised SQL', async () => {
    const db = fakeDb({ rows: [USER_ROW] });
    const user = await createUserRepository(db).create({ username: 'meera_k', email: 'meera@example.com', passwordHash: 'h' });
    expect(user.id).toBe('u1');
    expect(sqlOf(db)).toMatch(/INSERT INTO users/);
    expect(paramsOf(db)).toEqual(['meera_k', 'meera@example.com', 'h']);
    expect(sqlOf(db)).not.toMatch(/password_hash\s*,?\s*$/m); // RETURNING excludes the hash
  });

  it('turns unique violations into 409 conflicts', async () => {
    const db = fakeDb(Object.assign(new Error('dup'), { code: '23505', constraint: 'users_email_key' }));
    await expect(createUserRepository(db).create({ username: 'a', email: 'b', passwordHash: 'c' })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('finds users by id and credentials by email', async () => {
    const db = fakeDb({ rows: [USER_ROW] }, { rows: [{ ...USER_ROW, password_hash: 'hash' }] }, { rows: [] });
    const repo = createUserRepository(db);
    expect((await repo.findById('u1')).username).toBe('meera_k');
    expect(await repo.findCredentialsByEmail('meera@example.com')).toMatchObject({ passwordHash: 'hash', user: { id: 'u1' } });
    expect(await repo.findCredentialsByEmail('nobody@example.com')).toBeNull();
  });

  it('reads password hashes', async () => {
    const db = fakeDb({ rows: [{ password_hash: 'h' }] }, { rows: [] });
    const repo = createUserRepository(db);
    expect(await repo.getPasswordHash('u1')).toBe('h');
    expect(await repo.getPasswordHash('missing')).toBeNull();
  });

  it('updates only whitelisted columns and serialises lifestyle', async () => {
    const db = fakeDb({ rows: [USER_ROW] });
    await createUserRepository(db).update('u1', { username: 'new', lifestyle: { commute: 'walk' }, token_version: 99 });
    expect(sqlOf(db)).toMatch(/SET username = \$2, lifestyle = \$3, updated_at = now\(\)/);
    expect(sqlOf(db)).not.toMatch(/token_version =/);
    expect(paramsOf(db)).toEqual(['u1', 'new', '{"commute":"walk"}']);
  });

  it('skips the UPDATE when there is nothing to change', async () => {
    const db = fakeDb({ rows: [USER_ROW] });
    await createUserRepository(db).update('u1', { nope: 1 });
    expect(sqlOf(db)).toMatch(/^SELECT/);
  });

  it('bumps the token version when changing passwords', async () => {
    const db = fakeDb({ rows: [{ ...USER_ROW, token_version: 3 }] });
    const user = await createUserRepository(db).updatePassword('u1', 'newhash');
    expect(sqlOf(db)).toMatch(/token_version = token_version \+ 1/);
    expect(user.tokenVersion).toBe(3);
  });

  it('deletes users', async () => {
    const db = fakeDb({ rowCount: 1 }, { rowCount: 0 });
    const repo = createUserRepository(db);
    expect(await repo.remove('u1')).toBe(true);
    expect(await repo.remove('u1')).toBe(false);
  });
});
