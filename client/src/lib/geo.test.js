import { describe, expect, it, vi } from 'vitest';
import { describeGeoError, getPosition, roundCoord } from './geo.js';

describe('geo', () => {
  it('rounds coordinates to two decimals before they leave the device', async () => {
    expect(roundCoord(28.61392)).toBe(28.61);
    const geolocation = {
      getCurrentPosition: vi.fn((ok) => ok({ coords: { latitude: 28.61392, longitude: 77.20902 } })),
    };
    await expect(getPosition(geolocation)).resolves.toEqual({ lat: 28.61, lon: 77.21 });
    expect(geolocation.getCurrentPosition.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: false });
  });

  it('rejects with the browser error', async () => {
    const geolocation = { getCurrentPosition: vi.fn((_ok, fail) => fail({ code: 1 })) };
    await expect(getPosition(geolocation)).rejects.toEqual({ code: 1 });
  });

  it.each([
    [{ code: 1 }, /turned off/],
    [{ code: 2 }, /unavailable/],
    [{ code: 3 }, /too long/],
    [{ message: 'Custom' }, /Custom/],
    [undefined, /could not get/],
  ])('explains geolocation error %#', (error, pattern) => {
    expect(describeGeoError(error)).toMatch(pattern);
  });
});
