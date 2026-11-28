import { describe, expect, it } from 'vitest';
import { actionSuggestions, chatFallback, generalSuggestions, levelOf, planSuggestions } from './rules.js';
import { sampleAir } from '../testHelpers.js';

const titles = (list) => list.map((s) => s.title);

describe('levelOf', () => {
  it('maps AQI to severity levels', () => {
    expect(levelOf(sampleAir(20))).toBe(0);
    expect(levelOf(sampleAir(180))).toBe(2);
    expect(levelOf(sampleAir(259))).toBe(3);
    expect(levelOf(sampleAir(420))).toBe(5);
  });

  it('assumes a cautious middle level when air is unknown', () => {
    expect(levelOf(null)).toBe(2);
    expect(levelOf({ aqi: Number.NaN })).toBe(2);
  });
});

describe('generalSuggestions', () => {
  it('always returns well-formed suggestions with an impact', () => {
    for (const aqi of [10, 75, 130, 180, 260, 400]) {
      const list = generalSuggestions({ air: sampleAir(aqi) });
      expect(list.length).toBeGreaterThan(0);
      expect(list.length).toBeLessThanOrEqual(5);
      list.forEach((s) => {
        expect(s.title).toBeTruthy();
        expect(s.detail).toBeTruthy();
        expect(s.impact).toBeTruthy();
      });
    }
  });

  it('recommends masks in unhealthy air but airing out on clean days', () => {
    expect(titles(generalSuggestions({ air: sampleAir(220) }))).toContain('Wear a sealed N95 or FFP2 outside');
    const clean = titles(generalSuggestions({ air: sampleAir(30) }));
    expect(clean).toContain('Air out your home while the air is clean');
    expect(clean).not.toContain('Wear a sealed N95 or FFP2 outside');
  });

  it('tailors advice to the household', () => {
    const list = titles(
      generalSuggestions({ air: sampleAir(180), lifestyle: { sensitive: ['respiratory', 'children'] } }),
    );
    expect(list).toContain('Keep your inhaler and action plan close');
    expect(list).toContain('Protect children on the school run');

    const biomass = titles(generalSuggestions({ air: sampleAir(60), lifestyle: { cooking: 'biomass' } }));
    expect(biomass).toContain('Ventilate hard while cooking on solid fuel');
  });

  it('works with no arguments', () => {
    expect(generalSuggestions().length).toBeGreaterThan(0);
  });
});

describe('planSuggestions', () => {
  it('gives indoor hacks, adapting to purifier ownership', () => {
    const noPurifier = titles(planSuggestions({ air: sampleAir(200), mode: 'indoor' }));
    expect(noPurifier).toContain('Build a DIY box-fan filter');
    const purifier = titles(
      planSuggestions({ air: sampleAir(200), mode: 'indoor', lifestyle: { hasPurifier: true } }),
    );
    expect(purifier).toContain('Run your purifier on high where you sleep');
    expect(purifier).not.toContain('Build a DIY box-fan filter');
  });

  it('gives outdoor advice, steering away from cycling in very bad air', () => {
    const bad = titles(planSuggestions({ air: sampleAir(350), mode: 'outdoor' }));
    expect(bad).toContain('Choose metro or bus over cycling today');
    expect(bad).not.toContain('Walk or cycle short trips');
    const okay = titles(planSuggestions({ air: sampleAir(80), mode: 'outdoor' }));
    expect(okay).toContain('Walk or cycle short trips');
  });

  it('adds commute-specific outdoor tips', () => {
    expect(titles(planSuggestions({ mode: 'outdoor', lifestyle: { commute: 'car' } }))).toContain(
      'Recirculate cabin air and share the ride',
    );
    expect(titles(planSuggestions({ mode: 'outdoor', lifestyle: { commute: 'two_wheeler' } }))).toContain(
      'Wear your mask under the helmet',
    );
  });

  it('defaults to indoor when called without arguments', () => {
    expect(planSuggestions().length).toBeGreaterThan(0);
  });
});

describe('actionSuggestions', () => {
  it('returns up to six checkable actions with impacts', () => {
    const list = actionSuggestions();
    expect(list.length).toBe(6);
    list.forEach((a) => expect(a).toEqual({ label: expect.any(String), impact: expect.any(String) }));
  });

  it('includes car-specific actions for drivers', () => {
    const labels = actionSuggestions({ lifestyle: { commute: 'car' } }).map((a) => a.label);
    expect(labels).toContain('Carpooled with a neighbour or colleague');
    expect(labels).toContain('Switched off the engine instead of idling');
  });
});

describe('chatFallback', () => {
  it('chooses outdoor advice for outdoor questions and mentions the AQI', () => {
    const reply = chatFallback('Can I walk my kids to school?', { air: sampleAir(250) });
    expect(reply).toMatch(/AQI in South Delhi is 250/);
    expect(reply).toMatch(/heading out/);
    expect(reply.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(3);
  });

  it('chooses indoor advice otherwise and works without air data', () => {
    const reply = chatFallback('How do I clean the air in my bedroom?');
    expect(reply).toMatch(/staying in/);
    expect(reply).not.toMatch(/AQI in/);
  });
});
