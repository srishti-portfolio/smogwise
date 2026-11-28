const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD (not UTC — "today" means the user's today). */
export const toISODate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function fromISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date, amount) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + amount);
  return next;
}

/** Adds months, clamping the day (31 Jan + 1 month → 28/29 Feb). */
export function addMonths(date, amount) {
  const target = new Date(date.getFullYear(), date.getMonth() + amount, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

export const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const isSameMonth = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/**
 * Years offered in the calendar's year picker: the last `past` years up to
 * next year, always including the year currently on screen.
 */
export function yearOptions(todayYear, viewYear, past = 5) {
  const first = Math.min(todayYear - past, viewYear);
  const last = Math.max(todayYear + 1, viewYear);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export const WEEKDAYS = [
  { short: 'Mon', long: 'Monday' },
  { short: 'Tue', long: 'Tuesday' },
  { short: 'Wed', long: 'Wednesday' },
  { short: 'Thu', long: 'Thursday' },
  { short: 'Fri', long: 'Friday' },
  { short: 'Sat', long: 'Saturday' },
  { short: 'Sun', long: 'Sunday' },
];

/** Monday-first weeks covering the month, padded with neighbouring days. */
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weekCount = Math.ceil((offset + daysInMonth) / 7);
  let cursor = addDays(first, -offset);

  return Array.from({ length: weekCount }, () =>
    Array.from({ length: 7 }, () => {
      const day = { date: cursor, iso: toISODate(cursor), inMonth: cursor.getMonth() === month };
      cursor = addDays(cursor, 1);
      return day;
    }),
  );
}

export function monthRange(date) {
  const first = startOfMonth(date);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  return { from: toISODate(first), to: toISODate(last) };
}

export const formatMonth = (date) => date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export const formatLongDate = (date) =>
  date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Consecutive days with at least one logged action, ending today (or yesterday). */
export function currentStreak(loggedDays, todayIso) {
  const days = loggedDays instanceof Set ? loggedDays : new Set(loggedDays);
  let cursor = fromISODate(todayIso);
  if (!days.has(todayIso)) cursor = addDays(cursor, -1);
  let streak = 0;
  while (days.has(toISODate(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Keyboard navigation for the calendar grid (WAI-ARIA date-picker pattern). */
export function dateForKey(key, date) {
  switch (key) {
    case 'ArrowLeft':
      return addDays(date, -1);
    case 'ArrowRight':
      return addDays(date, 1);
    case 'ArrowUp':
      return addDays(date, -7);
    case 'ArrowDown':
      return addDays(date, 7);
    case 'Home':
      return addDays(date, -((date.getDay() + 6) % 7));
    case 'End':
      return addDays(date, 6 - ((date.getDay() + 6) % 7));
    case 'PageUp':
      return addMonths(date, -1);
    case 'PageDown':
      return addMonths(date, 1);
    default:
      return null;
  }
}
