import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// index.js is the composition root: it wires real infrastructure together and
// starts listening as soon as it is imported. These mocks stand in for the
// network, database and process so the wiring itself can be verified.
const mocks = vi.hoisted(() => {
  const server = { close: vi.fn((done) => done()) };
  const app = { listen: vi.fn((_port, ready) => (ready(), server)) };
  const pool = { end: vi.fn(async () => {}) };
  return {
    server,
    app,
    pool,
    config: {},
    createApp: vi.fn(() => app),
    createPool: vi.fn(() => pool),
    GoogleGenAI: vi.fn(function GoogleGenAI(options) {
      this.options = options;
      this.models = { generateContent: vi.fn() };
    }),
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
});

vi.mock('dotenv/config', () => ({}));
vi.mock('@google/genai', () => ({ GoogleGenAI: mocks.GoogleGenAI }));
vi.mock('./app.js', () => ({ createApp: mocks.createApp }));
vi.mock('./db/pool.js', () => ({ createPool: mocks.createPool }));
vi.mock('./config.js', () => ({ loadConfig: () => mocks.config }));
vi.mock('./lib/logger.js', () => ({ createLogger: () => mocks.logger }));

const BASE_CONFIG = {
  isProd: true,
  port: 4321,
  databaseUrl: 'postgresql://neon.example/smogwise',
  jwtSecret: 'x'.repeat(40),
  sessionTtlSeconds: 3600,
  bcryptRounds: 4,
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash',
  geminiFallbackModel: 'gemini-3.1-flash-lite',
  dataGovApiKey: '',
};

let signalHandlers;

async function boot(config = {}) {
  Object.assign(mocks.config, BASE_CONFIG, config);
  vi.resetModules();
  await import('./index.js');
  return mocks.createApp.mock.calls.at(-1)[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  signalHandlers = {};
  vi.spyOn(process, 'on').mockImplementation((event, handler) => {
    signalHandlers[event] = handler;
    return process;
  });
  vi.spyOn(process, 'exit').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('server entry point', () => {
  it('connects to the database and wires every dependency into the app', async () => {
    const deps = await boot();
    expect(mocks.createPool).toHaveBeenCalledWith(BASE_CONFIG.databaseUrl);
    expect(deps.config).toBe(mocks.config);
    for (const key of ['users', 'chats', 'contributions', 'air', 'ai', 'passwords', 'tokens', 'logger']) {
      expect(deps[key], key).toBeDefined();
    }
    expect(typeof deps.users.findById).toBe('function');
    expect(typeof deps.air.getAirQuality).toBe('function');
  });

  it('listens on the configured port and logs the start', async () => {
    await boot();
    expect(mocks.app.listen).toHaveBeenCalledWith(4321, expect.any(Function));
    expect(mocks.logger.info).toHaveBeenCalledWith('server_started', { port: 4321, ai: false });
  });

  it('reports a port that is already in use and exits with an error', async () => {
    const taken = Object.assign(new Error('listen EADDRINUSE: address already in use :::4321'), { code: 'EADDRINUSE' });
    mocks.app.listen.mockImplementationOnce((_port, ready) => (ready(taken), mocks.server));
    await boot();
    expect(mocks.logger.error).toHaveBeenCalledWith('server_failed', {
      port: 4321,
      code: 'EADDRINUSE',
      message: taken.message,
    });
    expect(mocks.logger.info).not.toHaveBeenCalledWith('server_started', expect.anything());
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(1));
    expect(mocks.pool.end).toHaveBeenCalled();
  });


  it('runs with offline guidance when no Gemini key is set', async () => {
    const deps = await boot({ geminiApiKey: '' });
    expect(mocks.GoogleGenAI).not.toHaveBeenCalled();
    expect(deps.ai.enabled).toBe(false);
  });

  it('creates the Gemini client when a key is set', async () => {
    const deps = await boot({ geminiApiKey: 'test-key' });
    expect(mocks.GoogleGenAI).toHaveBeenCalledWith({ apiKey: 'test-key' });
    expect(deps.ai.enabled).toBe(true);
  });

  it.each(['SIGTERM', 'SIGINT'])('shuts down gracefully on %s', async (signal) => {
    await boot();
    signalHandlers[signal]();
    expect(mocks.logger.info).toHaveBeenCalledWith('server_stopping', { signal });
    expect(mocks.server.close).toHaveBeenCalled();
    expect(mocks.pool.end).toHaveBeenCalled();
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
  });

  it('forces an exit if connections do not close within 10 seconds', async () => {
    vi.useFakeTimers();
    mocks.server.close.mockImplementationOnce(() => {});
    await boot();
    signalHandlers.SIGTERM();
    expect(process.exit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
