import { describe, expect, it } from 'vitest';
import { formatObserved, gaugePercent, placeLine } from './aqi.js';

describe('aqi helpers', () => {
  it('positions the gauge marker on a clamped 0–500 scale', () => {
    expect(gaugePercent(250)).toBe(50);
    expect(gaugePercent(-5)).toBe(0);
    expect(gaugePercent(900)).toBe(100);
    expect(gaugePercent(Number.NaN)).toBe(0);
  });

  it('describes how fresh a reading is', () => {
    const now = new Date('2026-11-22T10:00:00Z');
    expect(formatObserved('2026-11-22T09:59:40Z', now)).toBe('just now');
    expect(formatObserved('2026-11-22T09:35:00Z', now)).toBe('25 min ago');
    expect(formatObserved('2026-11-22T07:00:00Z', now)).toMatch(/\d{2}:\d{2}/);
    expect(formatObserved('garbage', now)).toBe('recently');
  });

  it('joins region and country', () => {
    expect(placeLine({ region: 'Delhi', country: 'India' })).toBe('Delhi, India');
    expect(placeLine({ region: null, country: 'India' })).toBe('India');
    expect(placeLine(undefined)).toBe('');
  });
});
