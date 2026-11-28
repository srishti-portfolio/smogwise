import { unauthorized } from '../lib/errors.js';

export const SESSION_COOKIE = 'sw_session';

function cookieOptions({ isProd, sessionTtlSeconds }) {
  return {
    httpOnly: true, // not readable from JavaScript → immune to token theft via XSS
    secure: isProd,
    sameSite: 'strict', // never sent on cross-site requests → CSRF defence in depth
    path: '/',
    maxAge: sessionTtlSeconds * 1000,
  };
}

export function createSessionHelpers({ config, tokens }) {
  return {
    start(res, user) {
      res.cookie(SESSION_COOKIE, tokens.sign(user), cookieOptions(config));
    },
    end(res) {
      const { maxAge: _ignored, ...options } = cookieOptions(config);
      res.clearCookie(SESSION_COOKIE, options);
    },
  };
}

/**
 * Authentication middleware. Verifies the signed session cookie and reloads the
 * user so that revoked sessions (password change, deleted account) fail at once.
 */
export function createRequireAuth({ users, tokens }) {
  return async function requireAuth(req, _res, next) {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) throw unauthorized();

    let claims;
    try {
      claims = tokens.verify(token);
    } catch {
      throw unauthorized('Your session has expired. Please sign in again.');
    }

    const user = await users.findById(claims.sub);
    if (!user || user.tokenVersion !== claims.ver) {
      throw unauthorized('Your session has expired. Please sign in again.');
    }

    req.user = user;
    next();
  };
}
