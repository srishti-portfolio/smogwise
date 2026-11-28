import { describe, expect, it, vi } from 'vitest';
import {
  createAirQualityService,
  groupStations,
  haversineKm,
  parseCpcbTime,
  pickDistrict,
  roundCoord,
} from './airQuality.js';
import { createTtlCache } from './cache.js';

const json = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

const NOMINATIM = { address: { state_district: 'East Delhi', state: 'Delhi', country: 'India' } };

/** Real record shape from data.gov.in (avg_value is the CPCB sub-index). */

const record = (station, lat, lon, pollutant, avg) => ({
  country: 'India',
  state: 'Delhi',
  city: 'Delhi',
  station,
  last_update: '22-11-2026 02:00:00',
  latitude: String(lat),
  longitude: String(lon),
  pollutant_id: pollutant,
  min_value: '1',
  max_value: '999',
  avg_value: String(avg),
});

const ANAND_VIHAR = [
  record('Anand Vihar, Delhi - DPCC', 28.647622, 77.315809, 'PM2.5', 259),
  record('Anand Vihar, Delhi - DPCC', 28.647622, 77.315809, 'PM10', 238),
  record('Anand Vihar, Delhi - DPCC', 28.647622, 77.315809, 'CO', 42),
  record('Anand Vihar, Delhi - DPCC', 28.647622, 77.315809, 'SO2', 'NA'),
];

const FAR_STATION = [record('Agra - UPPCB', 27.17, 78.0, 'PM2.5', 180)];

const NO_PM_STATION = [record('Gas only', 28.65, 77.31, 'NO2', 400)];

const hours = (count, start = '2026-11-21T09:00') =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(`${start}:00Z`);
    d.setUTCHours(d.getUTCHours() + i);
    return d.toISOString().slice(0, 16);
  });

/** 48 hourly values: first 24 (yesterday) and the latest 24 differ, so averaging windows are observable. */

function openMeteo({ pm25 = 100, pm10 = 200, co = 2000 } = {}) {
  const time = hours(48);
  const fill = (old, recent) => [...Array(24).fill(old), ...Array(24).fill(recent)];
  return {
    current: { time: time[47] },
    hourly: {
      time,
      pm2_5: fill(10, pm25),
      pm10: fill(10, pm10),
      nitrogen_dioxide: fill(10, 40),
      ozone: fill(10, 50),
      carbon_monoxide: fill(10, co),
      sulphur_dioxide: fill(10, 20),
      ammonia: Array(48).fill(null),
    },
  };
}

function router(routes) {
  return vi.fn(async (url) => {
    const match = Object.entries(routes).find(([prefix]) => url.startsWith(prefix));
    if (!match) throw new Error(`unexpected url ${url}`);
    const handler = match[1];
    return typeof handler === 'function' ? handler(url) : json(handler);
  });
}

const service = (fetchImpl, extra = {}) =>
  createAirQualityService({ fetchImpl, cache: createTtlCache({ ttlMs: 60_000 }), ...extra });

const CPCB = 'https://api.data.gov.in';

const METEO = 'https://air-quality-api.open-meteo.com';

const OSM = 'https://nominatim.openstreetmap.org';

const NEAR_ANAND_VIHAR = [28.6412, 77.3021];

describe('helpers', () => {
  it('rounds coordinates to ~1 km', () => {
    expect(roundCoord(28.613939)).toBe(28.61);
    expect(roundCoord(-33.86882)).toBe(-33.87);
  });

  it('measures great-circle distance', () => {
    expect(haversineKm({ lat: 28.6139, lon: 77.209 }, { lat: 19.076, lon: 72.8777 })).toBeCloseTo(1150, -1);
    expect(haversineKm({ lat: 1, lon: 1 }, { lat: 1, lon: 1 })).toBe(0);
  });

  it('parses CPCB timestamps as IST', () => {
    expect(parseCpcbTime('22-11-2026 02:00:00')).toBe('2026-11-22T02:00:00+05:30');
    expect(parseCpcbTime('garbage')).toBeNull();
    expect(parseCpcbTime(undefined)).toBeNull();
  });

  it('groups per-pollutant rows into stations, skipping NA values and bad rows', () => {
    const [station, ...rest] = groupStations([
      ...ANAND_VIHAR,
      record('Unknown pollutant', 28, 77, 'PB', 5),
      { ...record('No coords', 'x', 'y', 'PM2.5', 5) },
    ]);
    expect(rest).toEqual([]);
    expect(station).toMatchObject({
      name: 'Anand Vihar, Delhi - DPCC',
      city: 'Delhi',
      updated: '2026-11-22T02:00:00+05:30',
      subIndices: { pm25: 259, pm10: 238, co: 42 },
    });
  });

  it('picks the most district-like address field', () => {
    expect(pickDistrict({ county: 'Gurugram', state: 'Haryana' })).toBe('Gurugram');
    expect(pickDistrict({ city: 'Lucknow' })).toBe('Lucknow');
    expect(pickDistrict({ state: 'Punjab' })).toBe('Punjab');
    expect(pickDistrict({})).toBeNull();
    expect(pickDistrict()).toBeNull();
    expect(pickDistrict({ county: '   ', town: 'Panipat' })).toBe('Panipat');
  });
});

describe('getAirQuality with the official CPCB feed', () => {
  it('uses the nearest CPCB station and its sub-indices (India National AQI)', async () => {
    const fetchImpl = router({
      [CPCB]: { total: 6, records: [...ANAND_VIHAR, ...FAR_STATION, ...NO_PM_STATION] },
      [OSM]: NOMINATIM,
    });
    const result = await service(fetchImpl, { dataGovKey: 'key' }).getAirQuality(...NEAR_ANAND_VIHAR);

    expect(result).toMatchObject({
      aqi: 259,
      scale: 'India National AQI (CPCB)',
      category: { key: 'poor', label: 'Poor', isHigh: true },
      prominent: 'PM2.5',
      observedAt: '2026-11-22T02:00:00+05:30',
      location: { district: 'East Delhi', region: 'Delhi', country: 'India', lat: 28.64, lon: 77.3 },
    });
    expect(result.source).toMatch(/^CPCB station · Anand Vihar, Delhi - DPCC \(\d+\.\d km away\)$/);
    expect(result.pollutants).toEqual([
      { key: 'pm25', label: 'PM2.5', value: 259, unit: 'index' },
      { key: 'pm10', label: 'PM10', value: 238, unit: 'index' },
      { key: 'co', label: 'CO', value: 42, unit: 'index' },
    ]);
    const cpcbUrl = fetchImpl.mock.calls.find(([url]) => url.startsWith(CPCB))[0];
    expect(cpcbUrl).toContain('api-key=key');
    expect(cpcbUrl).toContain('limit=1000');
  });

  it('pages through the national feed and caches it for every user', async () => {
    const page = Array.from({ length: 1000 }, (_, i) => record(`Filler ${i}`, 10, 70, 'PM2.5', 50));
    const fetchImpl = router({
      [CPCB]: (url) => json({ total: 1003, records: url.includes('offset=0') ? page : ANAND_VIHAR }),
      [OSM]: NOMINATIM,
    });
    const stationCache = createTtlCache({ ttlMs: 60_000 });
    const svc = service(fetchImpl, { dataGovKey: 'key', stationCache });
    await svc.getAirQuality(...NEAR_ANAND_VIHAR);
    await svc.getAirQuality(28.66, 77.32); // different area, same snapshot

    const cpcbCalls = fetchImpl.mock.calls.filter(([url]) => url.startsWith(CPCB)).map(([url]) => url);
    expect(cpcbCalls).toHaveLength(2);
    expect(cpcbCalls[1]).toContain('offset=1000');
  });

  it('falls back to model data when no station is within range', async () => {
    const fetchImpl = router({ [CPCB]: { total: 1, records: FAR_STATION }, [METEO]: openMeteo(), [OSM]: NOMINATIM });
    const result = await service(fetchImpl, { dataGovKey: 'key' }).getAirQuality(...NEAR_ANAND_VIHAR);
    expect(result.source).toMatch(/Open-Meteo/);
  });

  it('falls back to model data when the CPCB feed is down', async () => {
    const fetchImpl = router({ [CPCB]: () => json({}, false, 503), [METEO]: openMeteo(), [OSM]: NOMINATIM });
    const result = await service(fetchImpl, { dataGovKey: 'key' }).getAirQuality(...NEAR_ANAND_VIHAR);
    expect(result.source).toMatch(/CPCB method/);
  });

  it('never calls the CPCB feed without a key', async () => {
    const fetchImpl = router({ [METEO]: openMeteo(), [OSM]: NOMINATIM });
    await service(fetchImpl).getAirQuality(...NEAR_ANAND_VIHAR);
    expect(fetchImpl.mock.calls.some(([url]) => url.startsWith(CPCB))).toBe(false);
  });

  it('uses the station city when reverse geocoding fails', async () => {
    const fetchImpl = router({ [CPCB]: { total: 4, records: ANAND_VIHAR }, [OSM]: () => json({}, false, 503) });
    const result = await service(fetchImpl, { dataGovKey: 'key' }).getAirQuality(...NEAR_ANAND_VIHAR);
    expect(result.location.district).toBe('Delhi');
  });
});

describe('getAirQuality with model data (CPCB method)', () => {
  it('converts 24-hour PM averages and 8-hour CO to India’s AQI', async () => {
    const fetchImpl = router({ [METEO]: openMeteo({ pm25: 100, pm10: 200, co: 2000 }), [OSM]: NOMINATIM });
    const result = await service(fetchImpl).getAirQuality(28.53412, 77.2213);

    // PM2.5 24-h avg = 100 µg/m³ → sub-index 233 (Poor); PM10 200 → 167; CO 2 mg/m³ → 100.
    expect(result).toMatchObject({ aqi: 233, prominent: 'PM2.5', category: { key: 'poor' } });
    expect(result.pollutants).toEqual(
      expect.arrayContaining([
        { key: 'pm25', label: 'PM2.5', value: 100, unit: 'µg/m³' },
        { key: 'co', label: 'CO', value: 2, unit: 'mg/m³' },
      ]),
    );
    expect(result.pollutants.some((p) => p.key === 'nh3')).toBe(false); // missing data stays missing
    expect(result.observedAt).toBe(openMeteo().current.time);
    // Precise coordinates never leave the server.
    expect(fetchImpl.mock.calls.every(([url]) => !url.includes('28.534'))).toBe(true);
    expect(fetchImpl.mock.calls[0][1].headers['User-Agent']).toMatch(/Smogwise/);
  });

  it('serves repeat lookups for the same area from cache', async () => {
    const fetchImpl = router({ [METEO]: openMeteo(), [OSM]: NOMINATIM });
    const svc = service(fetchImpl);
    await svc.getAirQuality(28.531, 77.221);
    await svc.getAirQuality(28.532, 77.222);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('labels an unidentified place generically', async () => {
    const fetchImpl = router({
      [METEO]: openMeteo(),
      [OSM]: () => {
        throw new Error('network');
      },
    });
    expect((await service(fetchImpl).getAirQuality(10, 10)).location.district).toBe('Your area');
  });

  it.each([
    ['an upstream error', () => json({}, false, 500)],
    ['no hourly data', () => json({ hourly: {} })],
    ['no particulate data', () => json({ ...openMeteo(), hourly: { ...openMeteo().hourly, pm2_5: [], pm10: [] } })],
  ])('throws a 502 on %s', async (_name, handler) => {
    const fetchImpl = router({ [METEO]: handler, [OSM]: NOMINATIM });
    await expect(service(fetchImpl).getAirQuality(0, 0)).rejects.toMatchObject({ status: 502 });
  });
});

describe('searchPlaces', () => {
  it('maps geocoding results to rounded places', async () => {
    const fetchImpl = router({
      'https://geocoding-api.open-meteo.com': {
        results: [{ name: 'Lucknow', admin1: 'Uttar Pradesh', country: 'India', latitude: 26.8467, longitude: 80.9462 }],
      },
    });
    const places = await service(fetchImpl).searchPlaces('Lucknow');
    expect(places).toEqual([{ name: 'Lucknow', region: 'Uttar Pradesh', country: 'India', lat: 26.85, lon: 80.95 }]);
    expect(fetchImpl.mock.calls[0][0]).toContain('name=Lucknow');
  });

  it('returns an empty list when nothing matches', async () => {
    const fetchImpl = router({ 'https://geocoding-api.open-meteo.com': {} });
    expect(await service(fetchImpl).searchPlaces('Nowhere')).toEqual([]);
  });
});
