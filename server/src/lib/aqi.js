/**
 * India's National Air Quality Index (NAQI), as published by the Central
 * Pollution Control Board (CPCB). Six bands on a 0–500 scale; health
 * statements paraphrase CPCB's guidance. `key` doubles as a CSS hook on the client.
 */
export const AQI_SCALE = 'India National AQI (CPCB)';

export const AQI_BANDS = Object.freeze([
  {
    key: 'good',
    max: 50,
    label: 'Good',
    hazards: ['Minimal health impact. A good day to air out your home.'],
  },
  {
    key: 'satisfactory',
    max: 100,
    label: 'Satisfactory',
    hazards: ['Sensitive people may feel minor breathing discomfort.'],
  },
  {
    key: 'moderate',
    max: 200,
    label: 'Moderate',
    hazards: [
      'People with asthma or other lung disease may have breathing discomfort.',
      'People with heart disease, children and older adults may feel discomfort.',
    ],
  },
  {
    key: 'poor',
    max: 300,
    label: 'Poor',
    hazards: [
      'Most people may feel breathing discomfort on prolonged exposure.',
      'People with heart disease are at greater risk.',
    ],
  },
  {
    key: 'very-poor',
    max: 400,
    label: 'Very Poor',
    hazards: [
      'Prolonged exposure can cause respiratory illness.',
      'Effects are stronger in people with lung or heart disease.',
    ],
  },
  {
    key: 'severe',
    max: Number.POSITIVE_INFINITY,
    label: 'Severe',
    hazards: [
      'Even healthy people can have respiratory effects.',
      'Serious risk for people with lung or heart disease, even during light activity. Stay indoors.',
    ],
  },
]);

export const HIGH_AQI_THRESHOLD = 100;

export function getBand(aqi) {
  if (!Number.isFinite(aqi) || aqi < 0) {
    throw new RangeError(`AQI must be a non-negative number, received ${aqi}`);
  }
  return AQI_BANDS.find((band) => aqi <= band.max);
}

/** JSON-safe summary of the band for API responses. */
export function summarizeAqi(aqi) {
  const { key, label, hazards } = getBand(aqi);
  return { key, label, hazards: [...hazards], isHigh: aqi > HIGH_AQI_THRESHOLD };
}

/* ------------------------------------------------------------------------
 * Sub-index calculation (CPCB 2014 breakpoints)
 * Concentrations: µg/m³, except CO in mg/m³. Averaging: 24 h, except CO and
 * O₃ (8 h). Above the last published breakpoint the "Severe" band continues
 * at the previous band's slope and the sub-index is capped at 500.
 * ---------------------------------------------------------------------- */

const INDEX_STEPS = [50, 100, 200, 300, 400, 500];

export const BREAKPOINTS = Object.freeze({
  pm25: [30, 60, 90, 120, 250, 380],
  pm10: [50, 100, 250, 350, 430, 510],
  no2: [40, 80, 180, 280, 400, 520],
  o3: [50, 100, 168, 208, 748, 1288],
  co: [1, 2, 10, 17, 34, 51],
  so2: [40, 80, 380, 800, 1600, 2400],
  nh3: [200, 400, 800, 1200, 1800, 2400],
});

export const POLLUTANT_LABELS = Object.freeze({
  pm25: 'PM2.5',
  pm10: 'PM10',
  no2: 'NO₂',
  o3: 'O₃',
  co: 'CO',
  so2: 'SO₂',
  nh3: 'NH₃',
});

/** Linear interpolation within the CPCB band containing `concentration`. */
export function subIndex(pollutant, concentration) {
  const breakpoints = BREAKPOINTS[pollutant];
  if (!breakpoints || !Number.isFinite(concentration) || concentration < 0) return Number.NaN;
  const band = breakpoints.findIndex((upper) => concentration <= upper);
  if (band === -1) return 500;
  const concLow = band === 0 ? 0 : breakpoints[band - 1];
  const indexLow = band === 0 ? 0 : INDEX_STEPS[band - 1];
  const indexHigh = INDEX_STEPS[band];
  const value = indexLow + ((indexHigh - indexLow) * (concentration - concLow)) / (breakpoints[band] - concLow);
  return Math.round(value);
}

/**
 * Overall AQI = the highest pollutant sub-index. CPCB requires a particulate
 * reading (PM2.5 or PM10), so without one there is no valid AQI.
 * @param {Record<string, number>} subIndices pollutant key → sub-index
 */
export function aqiFromSubIndices(subIndices) {
  const valid = Object.entries(subIndices).filter(([, value]) => Number.isFinite(value));
  if (!valid.some(([key]) => key === 'pm25' || key === 'pm10')) return null;
  const [prominent, aqi] = valid.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  return { aqi: Math.round(aqi), prominent };
}

/** Computes the AQI from averaged concentrations. */
export function computeIndianAqi(concentrations) {
  const subIndices = Object.fromEntries(
    Object.entries(concentrations).map(([key, value]) => [key, subIndex(key, value)]),
  );
  return aqiFromSubIndices(subIndices);
}
