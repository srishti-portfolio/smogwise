import rateLimit from 'express-rate-limit';

const message = (text) => ({ error: { message: text } });

export const DEFAULT_LIMITS = Object.freeze({
  auth: { windowMs: 15 * 60 * 1000, limit: 20 },
  ai: { windowMs: 60 * 1000, limit: 20 },
});

export function createRateLimiters(limits = DEFAULT_LIMITS) {
  return {
    /** Brute-force protection for login/signup, keyed by client IP. */
    auth: rateLimit({
      ...limits.auth,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skipSuccessfulRequests: true,
      message: message('Too many attempts. Please wait a few minutes and try again.'),
    }),
    /** Protects the Gemini quota, keyed by authenticated user. */
    ai: rateLimit({
      ...limits.ai,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      keyGenerator: (req) => req.user?.id ?? req.ip,
      message: message('You are sending requests very quickly. Please slow down.'),
    }),
  };
}
