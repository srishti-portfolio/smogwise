import jwt from 'jsonwebtoken';

const ISSUER = 'smogwise-api';
const AUDIENCE = 'smogwise-web';

/**
 * Signed session tokens. The `ver` claim mirrors users.token_version so that
 * changing a password (or deleting an account) revokes every existing session.
 */
export function createTokenService({ secret, ttlSeconds }) {
  if (!secret) throw new Error('Token secret is required');

  return {
    ttlSeconds,
    sign(user) {
      return jwt.sign({ sub: user.id, ver: user.tokenVersion }, secret, {
        algorithm: 'HS256',
        expiresIn: ttlSeconds,
        issuer: ISSUER,
        audience: AUDIENCE,
      });
    },
    verify(token) {
      return jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
    },
  };
}
