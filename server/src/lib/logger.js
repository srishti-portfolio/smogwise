const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * Minimal structured JSON logger. Never pass passwords, tokens, emails or
 * coordinates in `meta` — logs are treated as non-private.
 */
export function createLogger({ level = 'info', sink = console } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;

  const write = (lvl, event, meta = {}) => {
    if (LEVELS[lvl] < threshold) return;
    const line = JSON.stringify({ level: lvl, event, time: new Date().toISOString(), ...meta });
    (lvl === 'error' ? sink.error : sink.log).call(sink, line);
  };

  return {
    debug: (event, meta) => write('debug', event, meta),
    info: (event, meta) => write('info', event, meta),
    warn: (event, meta) => write('warn', event, meta),
    error: (event, meta) => write('error', event, meta),
  };
}
