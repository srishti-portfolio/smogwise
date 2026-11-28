import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createContributionsRouter, latestAllowedDay } from './contributions.js';
import { buildTestApp, CSRF, signedInAgent } from '../testHelpers.js';

const OTHER_USER = { username: 'arjun', email: 'arjun@example.com', password: 'smogFree123!', acceptPrivacy: true };

describe('/api/contributions', () => {
  it('saves and lists a day of clean-air actions', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const put = await agent
      .put('/api/contributions/2026-11-22')
      .set(CSRF)
      .send({
        items: [
          { label: 'Took the metro', source: 'ai', impact: '2 kg CO₂' },
          { label: 'Fixed a leaky window', source: 'custom' },
        ],
      });
    expect(put.status).toBe(200);
    expect(put.body.contributions).toHaveLength(2);

    const list = await agent.get('/api/contributions?from=2026-11-01&to=2026-11-30');
    expect(list.body.contributions.map((c) => c.label)).toEqual(['Took the metro', 'Fixed a leaky window']);
  });

  it('replaces the day rather than appending', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    await agent.put('/api/contributions/2026-11-22').set(CSRF).send({ items: [{ label: 'A thing', source: 'custom' }] });
    await agent.put('/api/contributions/2026-11-22').set(CSRF).send({ items: [] });
    const list = await agent.get('/api/contributions?from=2026-11-22&to=2026-11-22');
    expect(list.body.contributions).toEqual([]);
  });

  it('rejects future dates and bad ranges', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const future = await agent.put('/api/contributions/2026-12-25').set(CSRF).send({ items: [] });
    expect(future.status).toBe(400);
    expect(future.body.error.message).toMatch(/future/);
    expect((await agent.put('/api/contributions/2026-13-01').set(CSRF).send({ items: [] })).status).toBe(400);
    expect((await agent.get('/api/contributions?from=2026-11-30&to=2026-11-01')).status).toBe(400);
  });

  it('keeps each user’s log private', async () => {
    const { app } = buildTestApp();
    const { agent: a } = await signedInAgent(app);
    const { agent: b } = await signedInAgent(app, OTHER_USER);
    await a.put('/api/contributions/2026-11-22').set(CSRF).send({ items: [{ label: 'Secret', source: 'custom' }] });
    const res = await b.get('/api/contributions?from=2026-11-01&to=2026-11-30');
    expect(res.body.contributions).toEqual([]);
  });

  it('allows "today" in the furthest-ahead time zone', () => {
    expect(latestAllowedDay(new Date('2026-11-22T12:00:00Z'))).toBe('2026-11-23');
    expect(latestAllowedDay(new Date('2026-11-22T05:00:00Z'))).toBe('2026-11-22');
  });
});

describe('createContributionsRouter', () => {
  it('uses the real clock when no clock is given', async () => {
    const contributions = { replaceDay: vi.fn(async () => []), listRange: vi.fn() };
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: 'u1' };
      next();
    });
    app.use(createContributionsRouter({ contributions }));
    app.use((err, _req, res, _next) => res.status(err.status ?? 500).json({ message: err.message }));

    const today = new Date().toISOString().slice(0, 10);
    expect((await request(app).put(`/${today}`).send({ items: [] })).status).toBe(200);
    expect(contributions.replaceDay).toHaveBeenCalledWith('u1', today, []);
    expect((await request(app).put('/2999-01-01').send({ items: [] })).status).toBe(400);
  });
});
