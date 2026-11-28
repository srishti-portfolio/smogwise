import { describe, expect, it, vi } from 'vitest';
import { createChatRepository } from './chats.js';

function fakeDb(...results) {
  const query = vi.fn();
  results.forEach((r) => {
    if (r instanceof Error) query.mockRejectedValueOnce(r);
    else query.mockResolvedValueOnce({ rows: [], rowCount: 0, ...r });
  });
  return { query };
}

const sqlOf = (db, call = 0) => db.query.mock.calls[call][0];

const paramsOf = (db, call = 0) => db.query.mock.calls[call][1];

describe('chat repository', () => {
  const CHAT_ROW = { id: 'c1', title: 'Hi', created_at: 't0', updated_at: 't1' };

  it('scopes every query to the owning user', async () => {
    const db = fakeDb({ rows: [CHAT_ROW] }, { rows: [CHAT_ROW] }, { rows: [] }, { rows: [CHAT_ROW] }, { rowCount: 1 });
    const repo = createChatRepository(db);
    expect(await repo.listForUser('u1')).toEqual([{ id: 'c1', title: 'Hi', createdAt: 't0', updatedAt: 't1' }]);
    expect((await repo.findForUser('c1', 'u1')).id).toBe('c1');
    expect(await repo.findForUser('c1', 'intruder')).toBeNull();
    expect((await repo.rename('c1', 'u1', 'New')).id).toBe('c1');
    expect(await repo.remove('c1', 'u1')).toBe(true);
    for (let i = 0; i < 5; i += 1) expect(sqlOf(db, i)).toMatch(/user_id = \$2|user_id = \$1/);
    expect(paramsOf(db, 2)).toEqual(['c1', 'intruder']);
  });

  it('returns null when renaming a chat the user does not own', async () => {
    const db = fakeDb({ rows: [] });
    expect(await createChatRepository(db).rename('c1', 'x', 'T')).toBeNull();
  });

  it('creates chats', async () => {
    const db = fakeDb({ rows: [CHAT_ROW] });
    expect((await createChatRepository(db).create('u1', 'Hi')).title).toBe('Hi');
    expect(paramsOf(db)).toEqual(['u1', 'Hi']);
  });

  it('lists the latest messages in chronological order', async () => {
    const db = fakeDb({ rows: [{ id: 7, role: 'user', content: 'a', created_at: 't' }] });
    const messages = await createChatRepository(db).listMessages('c1', 20);
    expect(messages).toEqual([{ id: '7', role: 'user', content: 'a', createdAt: 't' }]);
    expect(sqlOf(db)).toMatch(/ORDER BY id DESC LIMIT \$2[\s\S]*ORDER BY id ASC/);
  });

  it('adds a message and touches the chat in one statement', async () => {
    const db = fakeDb({ rows: [{ id: 8, role: 'model', content: 'b', created_at: 't' }] });
    const message = await createChatRepository(db).addMessage('c1', 'model', 'b');
    expect(message.id).toBe('8');
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(sqlOf(db)).toMatch(/UPDATE chats SET updated_at = now\(\)/);
  });
});
