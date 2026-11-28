import { describe, expect, it, vi } from 'vitest';
import { badGateway } from '../lib/errors.js';
import { buildTestApp, createFakeAir, CSRF, sampleAir, signedInAgent } from '../testHelpers.js';

const DELHI = { lat: 28.6139, lon: 77.209 };

describe('/api/air', () => {
  it('returns real-time air quality for rounded coordinates', async () => {
    const getAirQuality = vi.fn().mockResolvedValue(sampleAir(305));
    const { app } = buildTestApp({ air: { ...createFakeAir(), getAirQuality } });
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/air/current').set(CSRF).send(DELHI);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ aqi: 305, category: { key: 'very-poor', label: 'Very Poor', isHigh: true } });
    expect(getAirQuality).toHaveBeenCalledWith(28.6139, 77.209);
  });

  it('validates coordinates', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/air/current').set(CSRF).send({ lat: 200, lon: 'x' });
    expect(res.status).toBe(400);
  });

  it('propagates upstream outages as 502', async () => {
    const { app } = buildTestApp({
      air: {
        ...createFakeAir(),
        getAirQuality: async () => {
          throw badGateway('Air-quality data unavailable for this location');
        },
      },
    });
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/air/current').set(CSRF).send(DELHI);
    expect(res.status).toBe(502);
    expect(res.body.error.message).toMatch(/unavailable/);
  });

  it('searches places by name', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/air/places').set(CSRF).send({ query: 'Delhi' });
    expect(res.status).toBe(200);
    expect(res.body.places[0]).toMatchObject({ name: 'Delhi', lat: 28.61 });
    expect((await agent.post('/api/air/places').set(CSRF).send({ query: 'x' })).status).toBe(400);
  });
});
