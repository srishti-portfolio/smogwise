import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  currentStreak,
  dateForKey,
  formatLongDate,
  formatMonth,
  fromISODate,
  isSameMonth,
  MONTH_NAMES,
  monthGrid,
  monthRange,
  startOfMonth,
  toISODate,
  yearOptions,
} from './calendar.js';

describe('calendar', () => {
  const nov22 = new Date(2026, 10, 22); // a Sunday

  it('converts local dates to and from ISO days', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(fromISODate('2026-11-22').getDate()).toBe(22);
    expect(toISODate(startOfMonth(nov22))).toBe('2026-11-01');
  });

  it('adds days across months and clamps month arithmetic', () => {
    expect(toISODate(addDays(new Date(2026, 10, 30), 1))).toBe('2026-12-01');
    expect(toISODate(addMonths(new Date(2026, 0, 31), 1))).toBe('2026-02-28');
    expect(toISODate(addMonths(new Date(2026, 0, 15), -1))).toBe('2025-12-15');
  });

  it('builds Monday-first month grids with padding days', () => {
    const weeks = monthGrid(2026, 10);
    expect(weeks).toHaveLength(6);
    expect(weeks[0][0].iso).toBe('2026-10-26');
    expect(weeks[0][6]).toMatchObject({ iso: '2026-11-01', inMonth: true });
    expect(weeks[0][0].inMonth).toBe(false);
    expect(weeks.flat().filter((d) => d.inMonth)).toHaveLength(30);
  });

  it('returns month ranges and readable labels', () => {
    expect(monthRange(nov22)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthRange(new Date(2028, 1, 10))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(formatMonth(nov22)).toBe('November 2026');
    expect(formatLongDate(nov22)).toMatch(/Sunday.*22.*November.*2026/);
  });

  it('counts the current streak ending today or yesterday', () => {
    const days = ['2026-11-20', '2026-11-21', '2026-11-22'];
    expect(currentStreak(days, '2026-11-22')).toBe(3);
    expect(currentStreak(new Set(['2026-11-20', '2026-11-21']), '2026-11-22')).toBe(2);
    expect(currentStreak(['2026-11-19'], '2026-11-22')).toBe(0);
  });

  it.each([
    ['ArrowLeft', '2026-11-21'],
    ['ArrowRight', '2026-11-23'],
    ['ArrowUp', '2026-11-15'],
    ['ArrowDown', '2026-11-29'],
    ['Home', '2026-11-16'],
    ['End', '2026-11-22'],
    ['PageUp', '2026-10-22'],
    ['PageDown', '2026-12-22'],
  ])('maps %s to %s', (key, expected) => {
    expect(toISODate(dateForKey(key, nov22))).toBe(expected);
  });

  it('offers month names and a year range that always includes the visible year', () => {
    expect(MONTH_NAMES).toHaveLength(12);
    expect(yearOptions(2026, 2026)).toEqual([2021, 2022, 2023, 2024, 2025, 2026, 2027]);
    expect(yearOptions(2026, 2018, 2)).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027]);
    expect(yearOptions(2026, 2030, 0).at(-1)).toBe(2030);
  });

  it('compares months including the year', () => {
    expect(isSameMonth(new Date(2026, 10, 1), new Date(2026, 10, 30))).toBe(true);
    expect(isSameMonth(new Date(2026, 10, 1), new Date(2025, 10, 1))).toBe(false);
  });

  it('ignores unrelated keys', () => {
    expect(dateForKey('a', nov22)).toBeNull();
  });
});
