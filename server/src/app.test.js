import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp, CSRF, VALID_SIGNUP } from './testHelpers.js';

describe('security middleware', () => {
  it('blocks state-changing requests without the CSRF header', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/signup').send(VALID_SIGNUP);
    expect(res.status).toBe(403);
  });

  it('sets security headers and disables caching of API responses', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/auth/me');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'none'/);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('only allows the configured CORS origin', async () => {
    const { app } = buildTestApp();
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects malformed and oversized JSON bodies cleanly', async () => {
    const { app } = buildTestApp();
    const malformed = await request(app)
      .post('/api/auth/login')
      .set(CSRF)
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.message).toMatch(/Malformed/);

    const huge = await request(app)
      .post('/api/auth/login')
      .set(CSRF)
      .send({ email: 'a@b.co', password: 'x'.repeat(600_000) });
    expect(huge.status).toBe(413);
  });

  it('returns JSON 404s for unknown API routes', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/not found/i);
  });

  it('hides internal errors behind a generic 500', async () => {
    const { app } = buildTestApp({
      users: {
        findCredentialsByEmail: async () => {
          throw new Error('connection refused: secret-host:5432');
        },
      },
    });
    const res = await request(app).post('/api/auth/login').set(CSRF).send({ email: 'a@b.co', password: 'abc12345' });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret-host');
  });

  it('reports health and AI availability', async () => {
    const { app } = buildTestApp();
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok', ai: false });
  });
});
