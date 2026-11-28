import { Router } from 'express';
import { notFound } from '../lib/errors.js';
import {
  chatCreateSchema,
  chatRenameSchema,
  messageSchema,
  parse,
  uuidSchema,
} from '../lib/validation.js';

export const DEFAULT_CHAT_TITLE = 'New conversation';
const HISTORY_WINDOW = 20;

export function titleFrom(content) {
  const firstLine = content.split('\n')[0].trim();
  return firstLine.length > 48 ? `${firstLine.slice(0, 47).trimEnd()}…` : firstLine;
}

export function createChatsRouter({ chats, ai, resolveContext, limiter }) {
  const router = Router();

  /** Loads a chat owned by the current user, or 404s (never reveals others' chats). */
  async function ownedChat(req) {
    const chatId = parse(uuidSchema, req.params.id);
    const chat = await chats.findForUser(chatId, req.user.id);
    if (!chat) throw notFound('Conversation not found.');
    return chat;
  }

  router.get('/', async (req, res) => {
    res.json({ chats: await chats.listForUser(req.user.id) });
  });

  router.post('/', async (req, res) => {
    const { title } = parse(chatCreateSchema, req.body ?? {});
    const chat = await chats.create(req.user.id, title ?? DEFAULT_CHAT_TITLE);
    res.status(201).json({ chat });
  });

  router.get('/:id', async (req, res) => {
    const chat = await ownedChat(req);
    res.json({ chat, messages: await chats.listMessages(chat.id) });
  });

  router.patch('/:id', async (req, res) => {
    const chat = await ownedChat(req);
    const { title } = parse(chatRenameSchema, req.body);
    res.json({ chat: await chats.rename(chat.id, req.user.id, title) });
  });

  router.delete('/:id', async (req, res) => {
    const chat = await ownedChat(req);
    await chats.remove(chat.id, req.user.id);
    res.status(204).end();
  });

  router.post('/:id/messages', limiter, async (req, res) => {
    let chat = await ownedChat(req);
    const { content, lat, lon } = parse(messageSchema, req.body);

    const history = await chats.listMessages(chat.id, HISTORY_WINDOW);
    const userMessage = await chats.addMessage(chat.id, 'user', content);

    if (history.length === 0 && chat.title === DEFAULT_CHAT_TITLE) {
      chat = (await chats.rename(chat.id, req.user.id, titleFrom(content))) ?? chat;
    }

    const ctx = await resolveContext(req.user, { lat, lon });
    const reply = await ai.chat([...history, { role: 'user', content }], ctx);
    const modelMessage = await chats.addMessage(chat.id, 'model', reply.text);

    res.status(201).json({ chat, messages: [userMessage, modelMessage], source: reply.source });
  });

  return router;
}
