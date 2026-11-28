import { describe, expect, it, vi } from 'vitest';
import { buildTestApp, createFakeAir, CSRF, signedInAgent } from '../testHelpers.js';

const DELHI = { lat: 28.6139, lon: 77.209 };

describe('/api/assist', () => {
  it('returns general suggestions with impacts', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/assist/suggestions').set(CSRF).send(DELHI);
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('fallback');
    expect(res.body.suggestions[0]).toEqual({
      title: expect.any(String),
      detail: expect.any(String),
      impact: expect.any(String),
    });
  });

  it('returns an indoor or outdoor plan', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const outdoor = await agent.post('/api/assist/plan').set(CSRF).send({ ...DELHI, mode: 'outdoor' });
    expect(outdoor.body.mode).toBe('outdoor');
    expect(outdoor.body.suggestions.length).toBeGreaterThan(0);
    const bad = await agent.post('/api/assist/plan').set(CSRF).send({ ...DELHI, mode: 'space' });
    expect(bad.status).toBe(400);
  });

  it('suggests contribution actions, even without a location', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/assist/actions').set(CSRF).send({});
    expect(res.status).toBe(200);
    expect(res.body.actions.length).toBeGreaterThan(0);
  });

  it('keeps working when the AQI provider is down', async () => {
    const { app } = buildTestApp({
      air: {
        ...createFakeAir(),
        getAirQuality: async () => {
          throw new Error('down');
        },
      },
    });
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/assist/suggestions').set(CSRF).send(DELHI);
    expect(res.status).toBe(200);
    expect(res.body.suggestions.length).toBeGreaterThan(0);
  });

  it('passes the user lifestyle to the AI', async () => {
    const suggestions = vi.fn().mockResolvedValue({ suggestions: [], source: 'gemini' });
    const { app } = buildTestApp({ ai: { enabled: true, suggestions } });
    const { agent } = await signedInAgent(app);
    await agent.patch('/api/me').set(CSRF).send({ lifestyle: { sensitive: ['children'], commute: 'car' } });
    await agent.post('/api/assist/suggestions').set(CSRF).send(DELHI);
    expect(suggestions.mock.calls[0][0].lifestyle).toEqual({ sensitive: ['children'], commute: 'car' });
    expect(suggestions.mock.calls[0][0].air.aqi).toBe(182);
  });

  it('rate-limits AI requests per user', async () => {
    const { app } = buildTestApp({
      rateLimits: { auth: { windowMs: 60_000, limit: 100 }, ai: { windowMs: 60_000, limit: 1 } },
    });
    const { agent } = await signedInAgent(app);
    await agent.post('/api/assist/actions').set(CSRF).send({});
    expect((await agent.post('/api/assist/actions').set(CSRF).send({})).status).toBe(429);
  });
});
