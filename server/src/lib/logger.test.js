import { describe, expect, it, vi } from 'vitest';
import { createLogger } from './logger.js';

describe('logger', () => {
  it('writes structured JSON at or above the threshold', () => {
    const sink = { log: vi.fn(), error: vi.fn() };
    const logger = createLogger({ level: 'info', sink });
    logger.debug('hidden');
    logger.info('shown', { a: 1 });
    logger.error('failed');
    expect(sink.log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sink.log.mock.calls[0][0])).toMatchObject({ level: 'info', event: 'shown', a: 1 });
    expect(sink.error).toHaveBeenCalledTimes(1);
  });

  it('can be silenced and falls back to info for unknown levels', () => {
    const sink = { log: vi.fn(), error: vi.fn() };
    createLogger({ level: 'silent', sink }).error('x');
    expect(sink.error).not.toHaveBeenCalled();
    const fallback = createLogger({ level: 'nope', sink });
    fallback.debug('x');
    fallback.warn('y');
    expect(sink.log).toHaveBeenCalledTimes(1);
  });
});
