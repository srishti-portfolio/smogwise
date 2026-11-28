import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createRequireAuth, createSessionHelpers } from './middleware/auth.js';
import { createErrorHandler, notFoundHandler } from './middleware/error.js';
import { createRateLimiters, DEFAULT_LIMITS } from './middleware/rateLimit.js';
import { noStore, requireCsrfHeader } from './middleware/security.js';
import { createAirRouter } from './routes/air.js';
import { createAssistRouter } from './routes/assist.js';
import { createAuthRouter } from './routes/auth.js';
import { createChatsRouter } from './routes/chats.js';
import { createContextResolver } from './routes/context.js';
import { createContributionsRouter } from './routes/contributions.js';
import { createMeRouter } from './routes/me.js';

/**
 * Builds the Express app from injected dependencies (composition root lives in
 * index.js). Everything external — DB, Gemini, AQI providers — is swappable, so
 * the whole HTTP surface is testable without network or database.
 */
export function createApp({
  config,
  logger,
  users,
  chats,
  contributions,
  air,
  ai,
  passwords,
  tokens,
  rateLimits = DEFAULT_LIMITS,
  now,
}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  const session = createSessionHelpers({ config, tokens });
  const requireAuth = createRequireAuth({ users, tokens });
  const limiters = createRateLimiters(rateLimits);
  const resolveContext = createContextResolver({ air, logger });

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', ai: ai.enabled }));

  app.use('/api', noStore, requireCsrfHeader);
  app.use(
    '/api/auth',
    createAuthRouter({ users, passwords, session, requireAuth, limiter: limiters.auth }),
  );
  app.use('/api/air', requireAuth, createAirRouter({ air }));
  app.use('/api/assist', requireAuth, createAssistRouter({ ai, resolveContext, limiter: limiters.ai }));
  app.use(
    '/api/chats',
    requireAuth,
    createChatsRouter({ chats, ai, resolveContext, limiter: limiters.ai }),
  );
  app.use('/api/contributions', requireAuth, createContributionsRouter({ contributions, now }));
  app.use('/api/me', requireAuth, createMeRouter({ users, passwords, session }));

  app.use('/api', notFoundHandler);
  app.use(createErrorHandler({ logger }));

  return app;
}
