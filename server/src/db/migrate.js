import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createPool } from './pool.js';

const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

/** Applies the idempotent schema. Exported for tests and programmatic use. */
export async function migrate(db, readSchema = () => readFile(SCHEMA_PATH, 'utf8')) {
  const sql = await readSchema();
  await db.query(sql);
}

const isEntrypoint = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isEntrypoint) {
  await import('dotenv/config');
  const pool = createPool(process.env.DATABASE_URL);
  try {
    await migrate(pool);
    console.log('Database schema is up to date.');
  } finally {
    await pool.end();
  }
}
