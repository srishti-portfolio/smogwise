import { describe, expect, it, vi } from 'vitest';
import { titleFrom } from './chats.js';
import { buildTestApp, CSRF, signedInAgent } from '../testHelpers.js';

const OTHER_USER = { username: 'arjun', email: 'arjun@example.com', password: 'smogFree123!', acceptPrivacy: true };

const DELHI = { lat: 28.6139, lon: 77.209 };

describe('/api/chats', () => {
  it('creates, lists, messages, renames and deletes conversations', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);

    const created = await agent.post('/api/chats').set(CSRF).send({});
    expect(created.status).toBe(201);
    const { id } = created.body.chat;
    expect(created.body.chat.title).toBe('New conversation');

    const sent = await agent
      .post(`/api/chats/${id}/messages`)
      .set(CSRF)
      .send({ content: 'Is it safe to cycle to work today?', ...DELHI });
    expect(sent.status).toBe(201);
    expect(sent.body.messages.map((m) => m.role)).toEqual(['user', 'model']);
    expect(sent.body.chat.title).toBe('Is it safe to cycle to work today?');
    expect(sent.body.source).toBe('fallback');

    const thread = await agent.get(`/api/chats/${id}`);
    expect(thread.body.messages).toHaveLength(2);

    const list = await agent.get('/api/chats');
    expect(list.body.chats).toHaveLength(1);

    const renamed = await agent.patch(`/api/chats/${id}`).set(CSRF).send({ title: 'Cycling' });
    expect(renamed.body.chat.title).toBe('Cycling');

    expect((await agent.delete(`/api/chats/${id}`).set(CSRF)).status).toBe(204);
    expect((await agent.get(`/api/chats/${id}`)).status).toBe(404);
  });

  it('only auto-titles the first message of an untitled chat', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const { id } = (await agent.post('/api/chats').set(CSRF).send({ title: 'Mine' })).body.chat;
    const sent = await agent.post(`/api/chats/${id}/messages`).set(CSRF).send({ content: 'hello there' });
    expect(sent.body.chat.title).toBe('Mine');
  });

  it("prevents users from reading or changing someone else's chat", async () => {
    const { app } = buildTestApp();
    const { agent: owner } = await signedInAgent(app);
    const { agent: intruder } = await signedInAgent(app, OTHER_USER);
    const { id } = (await owner.post('/api/chats').set(CSRF).send({ title: 'Private' })).body.chat;

    expect((await intruder.get(`/api/chats/${id}`)).status).toBe(404);
    expect((await intruder.patch(`/api/chats/${id}`).set(CSRF).send({ title: 'pwned' })).status).toBe(404);
    expect((await intruder.post(`/api/chats/${id}/messages`).set(CSRF).send({ content: 'hi' })).status).toBe(404);
    expect((await intruder.delete(`/api/chats/${id}`).set(CSRF)).status).toBe(404);
    expect((await intruder.get('/api/chats')).body.chats).toEqual([]);
    expect((await owner.get(`/api/chats/${id}`)).body.chat.title).toBe('Private');
  });

  it('validates ids and message content', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    expect((await agent.get('/api/chats/not-a-uuid')).status).toBe(400);
    const { id } = (await agent.post('/api/chats').set(CSRF).send({})).body.chat;
    expect((await agent.post(`/api/chats/${id}/messages`).set(CSRF).send({ content: '   ' })).status).toBe(400);
    expect(
      (await agent.post(`/api/chats/${id}/messages`).set(CSRF).send({ content: 'x'.repeat(2001) })).status,
    ).toBe(400);
  });

  it('sends recent history to the AI so it remembers the conversation', async () => {
    const chat = vi.fn().mockResolvedValue({ text: 'reply', source: 'gemini' });
    const { app } = buildTestApp({ ai: { enabled: true, chat } });
    const { agent } = await signedInAgent(app);
    const { id } = (await agent.post('/api/chats').set(CSRF).send({})).body.chat;
    await agent.post(`/api/chats/${id}/messages`).set(CSRF).send({ content: 'first' });
    await agent.post(`/api/chats/${id}/messages`).set(CSRF).send({ content: 'second' });
    const history = chat.mock.calls[1][0];
    expect(history.map((m) => m.content)).toEqual(['first', 'reply', 'second']);
  });

  it('titles long first messages with an ellipsis', () => {
    expect(titleFrom('short')).toBe('short');
    expect(titleFrom(`${'a'.repeat(60)}\nmore`)).toHaveLength(48);
    expect(titleFrom(`${'a'.repeat(60)}`).endsWith('…')).toBe(true);
  });
});
