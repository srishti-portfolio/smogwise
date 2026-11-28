import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTokenService } from '../lib/tokens.js';
import { buildTestApp, CSRF, signedInAgent, VALID_SIGNUP } from '../testHelpers.js';

const sessionCookie = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('sw_session='));

describe('POST /api/auth/signup', () => {
  it('creates an account and sets a hardened session cookie', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/signup').set(CSRF).send(VALID_SIGNUP);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ username: 'meera_k', email: 'meera@example.com', avatar: null });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('tokenVersion');

    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\//);
  });

  it('stores only a bcrypt hash, never the password', async () => {
    const { app, repos } = buildTestApp();
    await request(app).post('/api/auth/signup').set(CSRF).send(VALID_SIGNUP);
    const [stored] = repos._users.values();
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored.passwordHash).not.toContain(VALID_SIGNUP.password);
  });

  it('returns field-level errors for invalid input', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/auth/signup')
      .set(CSRF)
      .send({ username: 'x', email: 'nope', password: 'short', acceptPrivacy: true });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['username', 'email', 'password']));
  });

  it('requires accepting the privacy policy', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/signup').set(CSRF).send({ ...VALID_SIGNUP, acceptPrivacy: false });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/privacy policy/i);
  });

  it('rejects duplicate emails and usernames with 409', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/signup').set(CSRF).send(VALID_SIGNUP);
    const dupEmail = await request(app)
      .post('/api/auth/signup')
      .set(CSRF)
      .send({ ...VALID_SIGNUP, username: 'other', email: 'MEERA@example.com' });
    expect(dupEmail.status).toBe(409);
    const dupName = await request(app)
      .post('/api/auth/signup')
      .set(CSRF)
      .send({ ...VALID_SIGNUP, username: 'MEERA_K', email: 'new@example.com' });
    expect(dupName.status).toBe(409);
  });
});

describe('POST /api/auth/login', () => {
  it('signs in with correct credentials (email is case-insensitive)', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/signup').set(CSRF).send(VALID_SIGNUP);
    const res = await request(app)
      .post('/api/auth/login')
      .set(CSRF)
      .send({ email: 'Meera@Example.com', password: VALID_SIGNUP.password });
    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toBeTruthy();
  });

  it('gives the same generic error for a wrong password and an unknown email', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/signup').set(CSRF).send(VALID_SIGNUP);
    const wrong = await request(app).post('/api/auth/login').set(CSRF).send({ email: VALID_SIGNUP.email, password: 'nope12345' });
    const unknown = await request(app).post('/api/auth/login').set(CSRF).send({ email: 'ghost@example.com', password: 'nope12345' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(sessionCookie(wrong)).toBeUndefined();
  });

  it('rate-limits repeated failed attempts', async () => {
    const { app } = buildTestApp({
      rateLimits: { auth: { windowMs: 60_000, limit: 2 }, ai: { windowMs: 60_000, limit: 100 } },
    });
    const attempt = () =>
      request(app).post('/api/auth/login').set(CSRF).send({ email: 'a@example.com', password: 'bad12345' });
    await attempt();
    await attempt();
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/Too many attempts/);
  });
});

describe('session lifecycle', () => {
  it('GET /me returns the current user only when signed in', async () => {
    const { app } = buildTestApp();
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const { agent } = await signedInAgent(app);
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('meera_k');
  });

  it('logout clears the cookie', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/auth/logout').set(CSRF);
    expect(res.status).toBe(204);
    expect(sessionCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('rejects tampered or foreign tokens', async () => {
    const { app } = buildTestApp();
    const forged = createTokenService({ secret: 'attacker'.repeat(5), ttlSeconds: 60 }).sign({ id: 'x', tokenVersion: 0 });
    const res = await request(app).get('/api/auth/me').set('Cookie', `sw_session=${forged}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/);
  });

  it('rejects valid tokens for users that no longer exist', async () => {
    const { app, deps } = buildTestApp();
    const token = deps.tokens.sign({ id: '00000000-0000-4000-8000-000000000000', tokenVersion: 0 });
    expect((await request(app).get('/api/auth/me').set('Cookie', `sw_session=${token}`)).status).toBe(401);
  });

  it('revokes old sessions after a password change', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const second = request.agent(app);
    await second.post('/api/auth/login').set(CSRF).send({ email: VALID_SIGNUP.email, password: VALID_SIGNUP.password });

    const change = await agent
      .put('/api/me/password')
      .set(CSRF)
      .send({ currentPassword: VALID_SIGNUP.password, newPassword: 'evenCleaner99!' });
    expect(change.status).toBe(200);

    expect((await agent.get('/api/auth/me')).status).toBe(200); // re-issued cookie
    expect((await second.get('/api/auth/me')).status).toBe(401); // other device signed out
  });
});
