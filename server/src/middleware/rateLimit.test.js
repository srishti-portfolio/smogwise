import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRateLimiters, DEFAULT_LIMITS } from './rateLimit.js';

const TIGHT = { auth: { windowMs: 60_000, limit: 2 }, ai: { windowMs: 60_000, limit: 2 } };

function appWith(limiterName, { status = 200 } = {}) {
  const app = express();
  app.use((req, _res, next) => {
    const user = req.get('x-test-user');
    if (user) req.user = { id: user };
    next();
  });
  app.post('/', createRateLimiters(TIGHT)[limiterName], (_req, res) => res.status(status).json({ ok: true }));
  return app;
}

describe('DEFAULT_LIMITS', () => {
  it('allows 20 auth attempts per 15 minutes and 20 AI calls per minute', () => {
    expect(DEFAULT_LIMITS.auth).toEqual({ windowMs: 15 * 60 * 1000, limit: 20 });
    expect(DEFAULT_LIMITS.ai).toEqual({ windowMs: 60 * 1000, limit: 20 });
    expect(Object.isFrozen(DEFAULT_LIMITS)).toBe(true);
  });

  it('is used when no limits are passed', () => {
    const limiters = createRateLimiters();
    expect(typeof limiters.auth).toBe('function');
    expect(typeof limiters.ai).toBe('function');
  });
});

describe('auth limiter (brute-force protection)', () => {
  it('blocks repeated failed attempts with a friendly JSON 429', async () => {
    const app = appWith('auth', { status: 401 });
    await request(app).post('/');
    await request(app).post('/');
    const res = await request(app).post('/');
    expect(res.status).toBe(429);
    expect(res.body.error.message).toMatch(/Too many attempts/);
    expect(res.headers.ratelimit).toBeDefined();
  });

  it('does not count successful sign-ins', async () => {
    const app = appWith('auth', { status: 200 });
    for (let i = 0; i < 4; i += 1) {
      expect((await request(app).post('/')).status).toBe(200);
    }
  });
});

describe('AI limiter (protects the Gemini quota)', () => {
  it('limits each signed-in user separately', async () => {
    const app = appWith('ai');
    await request(app).post('/').set('x-test-user', 'u1');
    await request(app).post('/').set('x-test-user', 'u1');
    const blocked = await request(app).post('/').set('x-test-user', 'u1');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/slow down/);

    expect((await request(app).post('/').set('x-test-user', 'u2')).status).toBe(200);
  });

  it('falls back to the client IP when there is no user', async () => {
    const app = appWith('ai');
    await request(app).post('/');
    await request(app).post('/');
    expect((await request(app).post('/')).status).toBe(429);
  });
});
