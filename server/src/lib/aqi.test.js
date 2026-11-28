import { describe, expect, it } from 'vitest';
import { AQI_BANDS, aqiFromSubIndices, computeIndianAqi, getBand, subIndex, summarizeAqi } from './aqi.js';

describe('India National AQI bands (CPCB)', () => {
  it.each([
    [0, 'good'],
    [50, 'good'],
    [51, 'satisfactory'],
    [101, 'moderate'],
    [200, 'moderate'],
    [201, 'poor'],
    [350, 'very-poor'],
    [401, 'severe'],
    [999, 'severe'],
  ])('AQI %i is %s', (aqi, key) => {
    expect(getBand(aqi).key).toBe(key);
  });

  it('rejects invalid AQI values', () => {
    expect(() => getBand(-1)).toThrow(RangeError);
    expect(() => getBand(Number.NaN)).toThrow(RangeError);
  });

  it('summarizes with hazards and a high flag that is JSON-safe', () => {
    const summary = summarizeAqi(259);
    expect(summary).toMatchObject({ key: 'poor', label: 'Poor', isHigh: true });
    expect(summary.hazards.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
    expect(summarizeAqi(100).isHigh).toBe(false);
  });

  it('has bands in ascending order with hazards for each', () => {
    AQI_BANDS.forEach((band, i) => {
      expect(band.hazards.length).toBeGreaterThan(0);
      if (i > 0) expect(band.max).toBeGreaterThan(AQI_BANDS[i - 1].max);
    });
  });
});

describe('CPCB sub-index calculation', () => {
  it('matches the CPCB worked example (PM2.5 45 µg/m³ → 75)', () => {
    expect(subIndex('pm25', 45)).toBe(75);
  });

  it.each([
    ['pm25', 30, 50],
    ['pm25', 90, 200],
    ['pm25', 250, 400],
    ['pm10', 100, 100],
    ['pm10', 300, 250],
    ['no2', 180, 200],
    ['o3', 168, 200],
    ['co', 2, 100],
    ['so2', 800, 300],
    ['nh3', 1200, 300],
    ['pm25', 0, 0],
  ])('%s at %d gives sub-index %d', (pollutant, concentration, expected) => {
    expect(subIndex(pollutant, concentration)).toBe(expected);
  });

  it('caps the severe band at 500', () => {
    expect(subIndex('pm25', 380)).toBe(500);
    expect(subIndex('pm25', 999)).toBe(500);
  });

  it('rejects unknown pollutants and invalid concentrations', () => {
    expect(subIndex('lead', 1)).toBeNaN();
    expect(subIndex('pm25', -1)).toBeNaN();
    expect(subIndex('pm25', Number.NaN)).toBeNaN();
  });

  it('takes the worst sub-index as the AQI and names the main pollutant', () => {
    expect(aqiFromSubIndices({ pm25: 259, pm10: 238, co: 42, so2: Number.NaN })).toEqual({ aqi: 259, prominent: 'pm25' });
    expect(computeIndianAqi({ pm25: 45, pm10: 300, no2: 20 })).toEqual({ aqi: 250, prominent: 'pm10' });
  });

  it('requires a particulate reading, as CPCB does', () => {
    expect(aqiFromSubIndices({ no2: 120, o3: 80 })).toBeNull();
    expect(computeIndianAqi({ pm25: Number.NaN, co: 1 })).toBeNull();
  });
});
