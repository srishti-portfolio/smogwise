import { describe, expect, it, vi } from 'vitest';
import { sampleAir } from '../testHelpers.js';
import { createContextResolver } from './context.js';

const user = { id: 'u1', lifestyle: { commute: 'car', sensitive: ['children'] } };

function setup(getAirQuality = vi.fn(async () => sampleAir(250))) {
  const logger = { warn: vi.fn() };
  return { resolve: createContextResolver({ air: { getAirQuality }, logger }), getAirQuality, logger };
}

describe('createContextResolver', () => {
  it('combines live air quality with the household profile', async () => {
    const { resolve, getAirQuality } = setup();
    const context = await resolve(user, { lat: 28.61, lon: 77.21 });
    expect(getAirQuality).toHaveBeenCalledWith(28.61, 77.21);
    expect(context.air.aqi).toBe(250);
    expect(context.lifestyle).toEqual(user.lifestyle);
  });

  it('skips the air lookup when no location was shared', async () => {
    const { resolve, getAirQuality } = setup();
    expect(await resolve(user)).toEqual({ air: null, lifestyle: user.lifestyle });
    expect(await resolve(user, { lat: 'x', lon: 77 })).toEqual({ air: null, lifestyle: user.lifestyle });
    expect(getAirQuality).not.toHaveBeenCalled();
  });

  it('still answers when the air-quality provider is down', async () => {
    const { resolve, logger } = setup(vi.fn(async () => Promise.reject(new Error('CPCB timeout'))));
    const context = await resolve(user, { lat: 28.61, lon: 77.21 });
    expect(context.air).toBeNull();
    expect(logger.warn).toHaveBeenCalledWith('air_context_unavailable', { reason: 'CPCB timeout' });
  });

  it('uses an empty profile for users who have not filled one in', async () => {
    const { resolve } = setup();
    expect((await resolve({ id: 'u2' })).lifestyle).toEqual({});
  });
});
