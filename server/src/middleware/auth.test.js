import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../lib/errors.js';
import { buildTestApp, CSRF } from '../testHelpers.js';
import { createRequireAuth, createSessionHelpers, SESSION_COOKIE } from './auth.js';

function fakeRes() {
  return { cookie: vi.fn(), clearCookie: vi.fn() };
}

describe('createSessionHelpers', () => {
  const tokens = { sign: vi.fn(() => 'signed.jwt.token') };

  it('starts a session with an HttpOnly, SameSite=Strict cookie', () => {
    const res = fakeRes();
    createSessionHelpers({ config: { isProd: true, sessionTtlSeconds: 3600 }, tokens }).start(res, { id: 'u1' });
    expect(tokens.sign).toHaveBeenCalledWith({ id: 'u1' });
    expect(res.cookie).toHaveBeenCalledWith(SESSION_COOKIE, 'signed.jwt.token', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 3_600_000,
    });
  });

  it('only marks the cookie Secure in production (local dev runs on http)', () => {
    const res = fakeRes();
    createSessionHelpers({ config: { isProd: false, sessionTtlSeconds: 60 }, tokens }).start(res, { id: 'u1' });
    expect(res.cookie.mock.calls[0][2].secure).toBe(false);
  });

  it('ends a session by clearing the cookie with matching options', () => {
    const res = fakeRes();
    createSessionHelpers({ config: { isProd: true, sessionTtlSeconds: 3600 }, tokens }).end(res);
    expect(res.clearCookie).toHaveBeenCalledWith(SESSION_COOKIE, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
    });
  });
});

describe('createRequireAuth', () => {
  const USER = { id: 'u1', username: 'meera_k', tokenVersion: 2 };

  function setup({ claims = { sub: 'u1', ver: 2 }, verifyThrows = false, user = USER } = {}) {
    const tokens = {
      verify: vi.fn(() => {
        if (verifyThrows) throw new Error('jwt expired');
        return claims;
      }),
    };
    const users = { findById: vi.fn(async () => user) };
    return { requireAuth: createRequireAuth({ users, tokens }), tokens, users };
  }

  async function run(requireAuth, cookies) {
    const req = { cookies };
    const next = vi.fn();
    await requireAuth(req, {}, next);
    return { req, next };
  }

  it('attaches the signed-in user and continues', async () => {
    const { requireAuth, users } = setup();
    const { req, next } = await run(requireAuth, { [SESSION_COOKIE]: 'token' });
    expect(users.findById).toHaveBeenCalledWith('u1');
    expect(req.user).toEqual(USER);
    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects requests without a session cookie', async () => {
    const { requireAuth } = setup();
    await expect(run(requireAuth, {})).rejects.toMatchObject({ status: 401, message: 'Please sign in to continue.' });
    await expect(run(requireAuth, undefined)).rejects.toBeInstanceOf(HttpError);
  });

  it('rejects an invalid or expired token', async () => {
    const { requireAuth, users } = setup({ verifyThrows: true });
    await expect(run(requireAuth, { [SESSION_COOKIE]: 'bad' })).rejects.toMatchObject({
      status: 401,
      message: expect.stringMatching(/expired/),
    });
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('rejects a token for a deleted account', async () => {
    const { requireAuth } = setup({ user: null });
    await expect(run(requireAuth, { [SESSION_COOKIE]: 'token' })).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a token issued before the password was changed (revoked session)', async () => {
    const { requireAuth } = setup({ claims: { sub: 'u1', ver: 1 } });
    await expect(run(requireAuth, { [SESSION_COOKIE]: 'token' })).rejects.toMatchObject({ status: 401 });
  });
});

describe('authorization: every feature route requires a session', () => {
  it.each([
    ['post', '/api/air/current'],
    ['post', '/api/air/places'],
    ['post', '/api/assist/suggestions'],
    ['get', '/api/chats'],
    ['get', '/api/contributions?from=2026-11-01&to=2026-11-30'],
    ['patch', '/api/me'],
  ])('%s %s → 401 when anonymous', async (method, url) => {
    const { app } = buildTestApp();
    const res = await request(app)[method](url).set(CSRF).send({});
    expect(res.status).toBe(401);
  });
});
