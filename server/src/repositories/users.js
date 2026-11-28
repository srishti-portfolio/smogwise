import { mapUniqueViolation } from '../lib/errors.js';

const COLUMNS = 'id, username, email, avatar, lifestyle, token_version, created_at';

export function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    avatar: row.avatar ?? null,
    lifestyle: row.lifestyle ?? {},
    tokenVersion: row.token_version,
    createdAt: row.created_at,
  };
}

/** Shape safe to send to the browser — never includes hashes or token versions. */
export function publicUser(user) {
  const { id, username, email, avatar, lifestyle, createdAt } = user;
  return { id, username, email, avatar, lifestyle, createdAt };
}

const UPDATABLE = { username: 'username', email: 'email', avatar: 'avatar', lifestyle: 'lifestyle' };

export function createUserRepository(db) {
  async function run(text, params) {
    try {
      return await db.query(text, params);
    } catch (err) {
      throw mapUniqueViolation(err);
    }
  }

  return {
    async create({ username, email, passwordHash }) {
      const { rows } = await run(
        `INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
        [username, email, passwordHash],
      );
      return toUser(rows[0]);
    },

    async findById(id) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
      return toUser(rows[0]);
    },

    async findCredentialsByEmail(email) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS}, password_hash FROM users WHERE email = $1`,
        [email],
      );
      return rows[0] ? { user: toUser(rows[0]), passwordHash: rows[0].password_hash } : null;
    },

    async getPasswordHash(id) {
      const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [id]);
      return rows[0]?.password_hash ?? null;
    },

    /** Partial update of whitelisted columns only. */
    async update(id, fields) {
      const entries = Object.entries(fields).filter(([key]) => key in UPDATABLE);
      if (entries.length === 0) return this.findById(id);
      const sets = entries.map(([key], i) => `${UPDATABLE[key]} = $${i + 2}`);
      const values = entries.map(([key, value]) => (key === 'lifestyle' ? JSON.stringify(value) : value));
      const { rows } = await run(
        `UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, ...values],
      );
      return toUser(rows[0]);
    },

    /** Changes the hash and bumps token_version, revoking all other sessions. */
    async updatePassword(id, passwordHash) {
      const { rows } = await db.query(
        `UPDATE users SET password_hash = $2, token_version = token_version + 1, updated_at = now()
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, passwordHash],
      );
      return toUser(rows[0]);
    },

    async remove(id) {
      const { rowCount } = await db.query('DELETE FROM users WHERE id = $1', [id]);
      return rowCount > 0;
    },
  };
}
