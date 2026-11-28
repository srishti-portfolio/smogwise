import pg from 'pg';

/**
 * Connection pool for Neon. Render runs a long-lived process, so a regular
 * pooled TCP connection is the most efficient choice. Use Neon's *pooled*
 * connection string (host contains "-pooler") in DATABASE_URL.
 */
export function createPool(connectionString) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  return new pg.Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: true },
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}
