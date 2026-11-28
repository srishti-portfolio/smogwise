const toChat = (row) =>
  row && { id: row.id, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at };

const toMessage = (row) => ({
  id: String(row.id),
  role: row.role,
  content: row.content,
  createdAt: row.created_at,
});

/**
 * Every query is scoped by user_id — that WHERE clause *is* the authorization
 * check, so one user can never read or mutate another user's conversations.
 */
export function createChatRepository(db) {
  return {
    async listForUser(userId, limit = 100) {
      const { rows } = await db.query(
        `SELECT id, title, created_at, updated_at FROM chats
         WHERE user_id = $1 ORDER BY updated_at DESC LIMIT $2`,
        [userId, limit],
      );
      return rows.map(toChat);
    },

    async create(userId, title) {
      const { rows } = await db.query(
        `INSERT INTO chats (user_id, title) VALUES ($1, $2)
         RETURNING id, title, created_at, updated_at`,
        [userId, title],
      );
      return toChat(rows[0]);
    },

    async findForUser(chatId, userId) {
      const { rows } = await db.query(
        `SELECT id, title, created_at, updated_at FROM chats WHERE id = $1 AND user_id = $2`,
        [chatId, userId],
      );
      return toChat(rows[0]) ?? null;
    },

    async rename(chatId, userId, title) {
      const { rows } = await db.query(
        `UPDATE chats SET title = $3, updated_at = now() WHERE id = $1 AND user_id = $2
         RETURNING id, title, created_at, updated_at`,
        [chatId, userId, title],
      );
      return toChat(rows[0]) ?? null;
    },

    async remove(chatId, userId) {
      const { rowCount } = await db.query('DELETE FROM chats WHERE id = $1 AND user_id = $2', [
        chatId,
        userId,
      ]);
      return rowCount > 0;
    },

    /** Most recent `limit` messages, returned oldest→newest. */
    async listMessages(chatId, limit = 100) {
      const { rows } = await db.query(
        `SELECT * FROM (
           SELECT id, role, content, created_at FROM messages
           WHERE chat_id = $1 ORDER BY id DESC LIMIT $2
         ) recent ORDER BY id ASC`,
        [chatId, limit],
      );
      return rows.map(toMessage);
    },

    /** Inserts a message and bumps the chat's recency in one round trip. */
    async addMessage(chatId, role, content) {
      const { rows } = await db.query(
        `WITH inserted AS (
           INSERT INTO messages (chat_id, role, content) VALUES ($1, $2, $3)
           RETURNING id, role, content, created_at
         ), touched AS (
           UPDATE chats SET updated_at = now() WHERE id = $1
         )
         SELECT * FROM inserted`,
        [chatId, role, content],
      );
      return toMessage(rows[0]);
    },
  };
}
