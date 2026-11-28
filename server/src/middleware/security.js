import { forbidden } from '../lib/errors.js';

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'Smogwise';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF guard: state-changing requests must carry a custom header. Browsers
 * cannot attach custom headers to cross-site form posts, and CORS blocks them
 * on cross-origin fetches — combined with SameSite=Strict cookies.
 */
export function requireCsrfHeader(req, _res, next) {
  if (SAFE_METHODS.has(req.method) || req.get(CSRF_HEADER) === CSRF_VALUE) return next();
  next(forbidden('Missing or invalid request header.'));
}

/** API responses contain personal data: never let shared caches keep them. */
export function noStore(_req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}
