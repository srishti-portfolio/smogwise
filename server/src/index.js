import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db/pool.js';
import { createLogger } from './lib/logger.js';
import { createPasswordHasher } from './lib/password.js';
import { createTokenService } from './lib/tokens.js';
import { createChatRepository } from './repositories/chats.js';
import { createContributionRepository } from './repositories/contributions.js';
import { createUserRepository } from './repositories/users.js';
import { createAiService } from './services/ai.js';
import { createAirQualityService } from './services/airQuality.js';
import { createTtlCache } from './services/cache.js';

// Composition root: the only place that touches real infrastructure.
const config = loadConfig();
const logger = createLogger({ level: config.isProd ? 'info' : 'debug' });
const pool = createPool(config.databaseUrl);

const app = createApp({
  config,
  logger,
  users: createUserRepository(pool),
  chats: createChatRepository(pool),
  contributions: createContributionRepository(pool),
  air: createAirQualityService({
    cache: createTtlCache({ ttlMs: 10 * 60 * 1000 }),
    // CPCB publishes hourly; one nationwide snapshot every 15 min serves every user.
    stationCache: createTtlCache({ ttlMs: 15 * 60 * 1000, maxEntries: 2 }),
    dataGovKey: config.dataGovApiKey,
  }),
  ai: createAiService({
    client: config.geminiApiKey ? new GoogleGenAI({ apiKey: config.geminiApiKey }) : null,
    model: config.geminiModel,
    fallbackModel: config.geminiFallbackModel,
    cache: createTtlCache({ ttlMs: 20 * 60 * 1000, maxEntries: 300 }),
    logger,
  }),
  passwords: createPasswordHasher({ rounds: config.bcryptRounds }),
  tokens: createTokenService({ secret: config.jwtSecret, ttlSeconds: config.sessionTtlSeconds }),
});

const server = app.listen(config.port, (error) => {
  // Express 5 passes listen errors here (e.g. EADDRINUSE when the port is taken).
  if (error) {
    logger.error('server_failed', { port: config.port, code: error.code, message: error.message });
    pool.end().finally(() => process.exit(1));
    return;
  }
  logger.info('server_started', { port: config.port, ai: Boolean(config.geminiApiKey) });
});

function shutdown(signal) {
  logger.info('server_stopping', { signal });
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
