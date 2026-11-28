import { AQI_SCALE, aqiFromSubIndices, computeIndianAqi, POLLUTANT_LABELS, summarizeAqi } from '../lib/aqi.js';
import { badGateway } from '../lib/errors.js';

const CPCB_RESOURCE = 'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';
const OPEN_METEO_AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const OPEN_METEO_GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';
const USER_AGENT = 'Smogwise/1.0 (community air-quality assistant)';

export const MAX_STATION_DISTANCE_KM = 40;
const CPCB_PAGE_SIZE = 1000;
const CPCB_MAX_PAGES = 10;
const DISPLAY_ORDER = ['pm25', 'pm10', 'no2', 'o3', 'co', 'so2', 'nh3'];

/** CPCB pollutant ids → our keys. */
const CPCB_POLLUTANTS = { 'PM2.5': 'pm25', PM10: 'pm10', NO2: 'no2', OZONE: 'o3', CO: 'co', SO2: 'so2', NH3: 'nh3' };

/** Number() turns null into 0 — a missing reading must stay missing, not become "clean air". */
const num = (value) =>
  value === null || value === undefined || value === '' || value === 'NA' ? Number.NaN : Number(value);

const clean = (value) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : null);

/** Round to 2 decimals (~1 km) — enough for a district, coarse enough for privacy. */
export const roundCoord = (value) => Math.round(value * 100) / 100;

export function haversineKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** CPCB timestamps are "DD-MM-YYYY HH:mm:ss" in IST. */
export function parseCpcbTime(value) {
  const match = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}:\d{2}:\d{2})$/.exec(value ?? '');
  return match ? `${match[3]}-${match[2]}-${match[1]}T${match[4]}+05:30` : null;
}

/** Collapses one-row-per-pollutant records into stations with sub-indices. */
export function groupStations(records) {
  const stations = new Map();
  for (const record of records) {
    const key = CPCB_POLLUTANTS[record.pollutant_id];
    const value = num(record.avg_value);
    const lat = num(record.latitude);
    const lon = num(record.longitude);
    if (!key || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const id = record.station;
    if (!stations.has(id)) {
      stations.set(id, {
        name: clean(record.station),
        city: clean(record.city),
        state: clean(record.state),
        lat,
        lon,
        updated: parseCpcbTime(record.last_update),
        subIndices: {},
      });
    }
    if (Number.isFinite(value)) stations.get(id).subIndices[key] = value;
  }
  return [...stations.values()];
}

function pollutantList(values, unitFor) {
  return DISPLAY_ORDER.filter((key) => Number.isFinite(values[key])).map((key) => ({
    key,
    label: POLLUTANT_LABELS[key],
    value: Math.round(values[key] * 10) / 10,
    unit: unitFor(key),
  }));
}

function average(series = [], end, hours) {
  const window = series.slice(Math.max(0, end - hours + 1), end + 1).map(num).filter(Number.isFinite);
  return window.length ? window.reduce((sum, v) => sum + v, 0) / window.length : Number.NaN;
}

/** Picks a "district-level" name from a Nominatim address. */
export function pickDistrict(address = {}) {
  return (
    clean(address.state_district) ??
    clean(address.county) ??
    clean(address.city_district) ??
    clean(address.city) ??
    clean(address.town) ??
    clean(address.village) ??
    clean(address.state)
  );
}

/**
 * @param {object} deps
 * @param {object} deps.cache        per-area results (short TTL)
 * @param {object} deps.stationCache nationwide CPCB snapshot (one fetch serves every user)
 * @param {string} [deps.dataGovKey] data.gov.in API key; without it only the fallback is used
 */
export function createAirQualityService({
  fetchImpl = globalThis.fetch,
  cache,
  stationCache = cache,
  dataGovKey = '',
  timeoutMs = 10_000,
}) {
  async function getJson(url, headers = {}) {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw badGateway(`Upstream responded with ${res.status}`);
    return res.json();
  }

  function cpcbStations() {
    return stationCache.wrap('cpcb:stations', async () => {
      const records = [];
      for (let page = 0; page < CPCB_MAX_PAGES; page += 1) {
        const params = new URLSearchParams({
          'api-key': dataGovKey,
          format: 'json',
          limit: String(CPCB_PAGE_SIZE),
          offset: String(page * CPCB_PAGE_SIZE),
        });
        const body = await getJson(`${CPCB_RESOURCE}?${params}`);
        const batch = body?.records ?? [];
        records.push(...batch);
        if (batch.length < CPCB_PAGE_SIZE || records.length >= Number(body?.total ?? 0)) break;
      }
      return groupStations(records);
    });
  }

  /** Official CPCB reading from the nearest station, or null if none is close enough. */
  async function fromCpcb(point) {
    const stations = await cpcbStations();
    let nearest = null;
    for (const station of stations) {
      const reading = aqiFromSubIndices(station.subIndices);
      if (!reading) continue;
      const distanceKm = haversineKm(point, station);
      if (distanceKm <= MAX_STATION_DISTANCE_KM && (!nearest || distanceKm < nearest.distanceKm)) {
        nearest = { station, reading, distanceKm };
      }
    }
    if (!nearest) return null;
    const { station, reading, distanceKm } = nearest;
    return {
      aqi: reading.aqi,
      prominent: POLLUTANT_LABELS[reading.prominent],
      pollutants: pollutantList(station.subIndices, () => 'index'),
      observedAt: station.updated ?? new Date().toISOString(),
      source: `CPCB station · ${station.name} (${distanceKm.toFixed(1)} km away)`,
      stationName: station.city,
    };
  }

  /** Model data converted to India's AQI with CPCB averaging periods. */
  async function fromOpenMeteo(point) {
    const params = new URLSearchParams({
      latitude: String(point.lat),
      longitude: String(point.lon),
      hourly: 'pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,sulphur_dioxide,ammonia',
      current: 'pm2_5',
      past_days: '1',
      forecast_days: '1',
      timezone: 'auto',
    });
    const body = await getJson(`${OPEN_METEO_AQ}?${params}`);
    const hourly = body?.hourly ?? {};
    const times = hourly.time ?? [];
    const now = body?.current?.time ?? new Date().toISOString().slice(0, 16);
    const end = times.reduce((last, time, i) => (time <= now ? i : last), -1);
    if (end < 0) throw badGateway('Air-quality data unavailable for this location');

    const concentrations = {
      pm25: average(hourly.pm2_5, end, 24),
      pm10: average(hourly.pm10, end, 24),
      no2: average(hourly.nitrogen_dioxide, end, 24),
      so2: average(hourly.sulphur_dioxide, end, 24),
      nh3: average(hourly.ammonia, end, 24),
      o3: average(hourly.ozone, end, 8),
      co: average(hourly.carbon_monoxide, end, 8) / 1000, // µg/m³ → mg/m³
    };
    const reading = computeIndianAqi(concentrations);
    if (!reading) throw badGateway('Air-quality data unavailable for this location');
    return {
      aqi: reading.aqi,
      prominent: POLLUTANT_LABELS[reading.prominent],
      pollutants: pollutantList(concentrations, (key) => (key === 'co' ? 'mg/m³' : 'µg/m³')),
      observedAt: times[end],
      source: 'Open-Meteo / Copernicus model, CPCB method',
      stationName: null,
    };
  }

  async function reading(point) {
    if (dataGovKey) {
      try {
        const official = await fromCpcb(point);
        if (official) return official;
      } catch {
        // CPCB feed unavailable: fall through to model data.
      }
    }
    return fromOpenMeteo(point);
  }

  async function reverseGeocode(point) {
    try {
      const params = new URLSearchParams({
        format: 'jsonv2',
        lat: String(point.lat),
        lon: String(point.lon),
        zoom: '10',
        addressdetails: '1',
      });
      const body = await getJson(`${NOMINATIM_REVERSE}?${params}`, { 'Accept-Language': 'en' });
      const address = body?.address ?? {};
      return { district: pickDistrict(address), region: clean(address.state), country: clean(address.country) };
    } catch {
      return { district: null, region: null, country: null };
    }
  }

  async function getAirQuality(rawLat, rawLon) {
    const point = { lat: roundCoord(rawLat), lon: roundCoord(rawLon) };
    return cache.wrap(`air:${point.lat},${point.lon}`, async () => {
      const [data, place] = await Promise.all([reading(point), reverseGeocode(point)]);
      return {
        location: { district: place.district ?? data.stationName ?? 'Your area', region: place.region, country: place.country, ...point },
        aqi: data.aqi,
        scale: AQI_SCALE,
        category: summarizeAqi(data.aqi),
        prominent: data.prominent,
        pollutants: data.pollutants,
        observedAt: data.observedAt,
        source: data.source,
      };
    });
  }

  async function searchPlaces(query) {
    const params = new URLSearchParams({ name: query, count: '5', language: 'en', format: 'json' });
    const body = await getJson(`${OPEN_METEO_GEOCODE}?${params}`);
    return (body?.results ?? []).map((place) => ({
      name: clean(place.name),
      region: clean(place.admin1),
      country: clean(place.country),
      lat: roundCoord(place.latitude),
      lon: roundCoord(place.longitude),
    }));
  }

  return { getAirQuality, searchPlaces };
}
