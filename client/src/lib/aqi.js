export const AQI_SCALE_MAX = 500;

export const AQI_SCALE_LABEL = 'India AQI · CPCB';

/** India National AQI bands on a 0–500 scale; widths are proportional to each band's range. */
export const GAUGE_SEGMENTS = [
  { key: 'good', from: 0, to: 50 },
  { key: 'satisfactory', from: 50, to: 100 },
  { key: 'moderate', from: 100, to: 200 },
  { key: 'poor', from: 200, to: 300 },
  { key: 'very-poor', from: 300, to: 400 },
  { key: 'severe', from: 400, to: 500 },
];

export const GAUGE_TICKS = [0, 50, 100, 200, 300, 400, 500];

export function gaugePercent(aqi) {
  if (!Number.isFinite(aqi)) return 0;
  return (Math.min(Math.max(aqi, 0), AQI_SCALE_MAX) / AQI_SCALE_MAX) * 100;
}

export function formatObserved(iso, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';
  const minutes = Math.round((now - date) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export const placeLine = (location) =>
  [location?.region, location?.country].filter(Boolean).join(', ');
