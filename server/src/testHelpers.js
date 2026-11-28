import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { summarizeAqi } from './lib/aqi.js';
import { conflict } from './lib/errors.js';
import { createPasswordHasher } from './lib/password.js';
import { createTokenService } from './lib/tokens.js';
import { createAiService } from './services/ai.js';
import { createTtlCache } from './services/cache.js';

export const CSRF = { 'X-Requested-With': 'Smogwise' };
export const silentLogger = { debug() {}, info() {}, warn() {}, error() {} };

export function sampleAir(aqi = 182, overrides = {}) {
  return {
    location: { district: 'South Delhi', region: 'Delhi', country: 'India', lat: 28.53, lon: 77.22 },
    aqi,
    scale: 'India National AQI (CPCB)',
    category: summarizeAqi(aqi),
    prominent: 'PM2.5',
    pollutants: [{ key: 'pm25', label: 'PM2.5', value: 98.4, unit: 'µg/m³' }],
    observedAt: '2026-11-22T08:00',
    source: 'test',
    ...overrides,
  };
}

/** In-memory implementations of the repository interfaces. */
export function createMemoryRepos() {
  const users = new Map();
  const chats = new Map();
  const messages = [];
  const contributions = [];
  let messageSeq = 1;
  let clock = Date.parse('2026-11-22T00:00:00Z');
  const tick = () => new Date((clock += 1000)).toISOString();
  const strip = ({ passwordHash: _hash, ...user }) => ({ ...user });

  const userRepo = {
    async create({ username, email, passwordHash }) {
      for (const u of users.values()) {
        if (u.email === email) throw conflict('That email is already registered.');
        if (u.username.toLowerCase() === username.toLowerCase()) {
          throw conflict('That username is already taken.');
        }
      }
      const user = {
        id: randomUUID(),
        username,
        email,
        avatar: null,
        lifestyle: {},
        tokenVersion: 0,
        createdAt: tick(),
        passwordHash,
      };
      users.set(user.id, user);
      return strip(user);
    },
    async findById(id) {
      const user = users.get(id);
      return user ? strip(user) : null;
    },
    async findCredentialsByEmail(email) {
      const user = [...users.values()].find((u) => u.email === email);
      return user ? { user: strip(user), passwordHash: user.passwordHash } : null;
    },
    async getPasswordHash(id) {
      return users.get(id)?.passwordHash ?? null;
    },
    async update(id, fields) {
      const user = users.get(id);
      if (fields.email && [...users.values()].some((u) => u.id !== id && u.email === fields.email)) {
        throw conflict('That email is already registered.');
      }
      Object.assign(user, fields);
      return strip(user);
    },
    async updatePassword(id, passwordHash) {
      const user = users.get(id);
      user.passwordHash = passwordHash;
      user.tokenVersion += 1;
      return strip(user);
    },
    async remove(id) {
      for (const [chatId, chat] of chats) if (chat.userId === id) chats.delete(chatId);
      return users.delete(id);
    },
  };

  const chatView = ({ userId: _u, ...chat }) => ({ ...chat });
  const chatRepo = {
    async listForUser(userId) {
      return [...chats.values()]
        .filter((c) => c.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(chatView);
    },
    async create(userId, title) {
      const now = tick();
      const chat = { id: randomUUID(), userId, title, createdAt: now, updatedAt: now };
      chats.set(chat.id, chat);
      return chatView(chat);
    },
    async findForUser(chatId, userId) {
      const chat = chats.get(chatId);
      return chat && chat.userId === userId ? chatView(chat) : null;
    },
    async rename(chatId, userId, title) {
      const chat = chats.get(chatId);
      if (!chat || chat.userId !== userId) return null;
      Object.assign(chat, { title, updatedAt: tick() });
      return chatView(chat);
    },
    async remove(chatId, userId) {
      const chat = chats.get(chatId);
      if (!chat || chat.userId !== userId) return false;
      return chats.delete(chatId);
    },
    async listMessages(chatId, limit = 100) {
      return messages
        .filter((m) => m.chatId === chatId)
        .slice(-limit)
        .map(({ chatId: _c, ...m }) => ({ ...m }));
    },
    async addMessage(chatId, role, content) {
      const message = { id: String(messageSeq++), chatId, role, content, createdAt: tick() };
      messages.push(message);
      chats.get(chatId).updatedAt = message.createdAt;
      const { chatId: _c, ...rest } = message;
      return rest;
    },
  };

  const contributionRepo = {
    async listRange(userId, from, to) {
      return contributions
        .filter((c) => c.userId === userId && c.day >= from && c.day <= to)
        .map(({ userId: _u, ...c }) => ({ ...c }));
    },
    async replaceDay(userId, day, items) {
      for (let i = contributions.length - 1; i >= 0; i -= 1) {
        if (contributions[i].userId === userId && contributions[i].day === day) contributions.splice(i, 1);
      }
      const saved = items.map((item) => ({
        id: randomUUID(),
        day,
        label: item.label,
        source: item.source,
        impact: item.impact ?? null,
      }));
      contributions.push(...saved.map((c) => ({ ...c, userId })));
      return saved;
    },
  };

  return { users: userRepo, chats: chatRepo, contributions: contributionRepo, _users: users };
}

export function createFakeAir(air = sampleAir()) {
  return {
    getAirQuality: async () => air,
    searchPlaces: async (query) => [
      { name: query, region: 'Delhi', country: 'India', lat: 28.61, lon: 77.21 },
    ],
  };
}

export function buildTestApp(overrides = {}) {
  const config = loadConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173' });
  const repos = createMemoryRepos();
  const deps = {
    config,
    logger: silentLogger,
    ...repos,
    air: createFakeAir(),
    ai: createAiService({
      client: null,
      model: 'test',
      cache: createTtlCache({ ttlMs: 1000 }),
      logger: silentLogger,
    }),
    passwords: createPasswordHasher({ rounds: 4 }),
    tokens: createTokenService({ secret: config.jwtSecret, ttlSeconds: 3600 }),
    rateLimits: {
      auth: { windowMs: 60_000, limit: 1000 },
      ai: { windowMs: 60_000, limit: 1000 },
    },
    now: () => new Date('2026-11-22T12:00:00Z'),
    ...overrides,
  };
  return { app: createApp(deps), deps, repos };
}

export const VALID_SIGNUP = {
  username: 'meera_k',
  email: 'meera@example.com',
  password: 'cleanAir2026!',
  acceptPrivacy: true,
};

/** Returns a supertest agent that is signed in (cookie jar persisted). */
export async function signedInAgent(app, signup = VALID_SIGNUP) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/signup').set(CSRF).send(signup);
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.user };
}
