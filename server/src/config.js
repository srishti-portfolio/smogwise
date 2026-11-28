const DEV_SECRET = 'dev-only-insecure-secret-do-not-use-in-production';

function toInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Reads and validates runtime configuration. Pure function of `env` so it can be tested.
 * Fails fast in production when a secret is missing or weak.
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const isProd = nodeEnv === 'production';
  const jwtSecret = env.JWT_SECRET ?? '';

  if (isProd && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  }
  if (isProd && !env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required in production');
  }

  return Object.freeze({
    nodeEnv,
    isProd,
    port: toInt(env.PORT, 4000),
    databaseUrl: env.DATABASE_URL ?? '',
    jwtSecret: jwtSecret || DEV_SECRET,
    sessionTtlSeconds: toInt(env.SESSION_TTL_SECONDS, 60 * 60 * 24 * 7),
    bcryptRounds: toInt(env.BCRYPT_ROUNDS, 12),
    clientOrigins: (env.CLIENT_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    geminiApiKey: env.GEMINI_API_KEY ?? '',
    geminiModel: env.GEMINI_MODEL || 'gemini-3.5-flash',
    geminiFallbackModel: env.GEMINI_FALLBACK_MODEL || 'gemini-3.1-flash-lite',
    dataGovApiKey: env.DATA_GOV_IN_API_KEY ?? '',
    trustProxy: toInt(env.TRUST_PROXY, 1),
  });
}
