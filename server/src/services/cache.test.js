import { describe, expect, it, vi } from 'vitest';
import { createTtlCache } from './cache.js';

describe('createTtlCache', () => {
  it('returns cached values until they expire', () => {
    let time = 0;
    const cache = createTtlCache({ ttlMs: 100, now: () => time });
    cache.set('a', 1);
    expect(cache.get('a')).toBe(1);
    time = 100;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('evicts the least recently used entry when full', () => {
    const cache = createTtlCache({ ttlMs: 1000, maxEntries: 2 });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a'); // a becomes most recent
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('wrap computes once and serves subsequent calls from cache', async () => {
    const cache = createTtlCache({ ttlMs: 1000 });
    const produce = vi.fn().mockResolvedValue('v');
    expect(await cache.wrap('k', produce)).toBe('v');
    expect(await cache.wrap('k', produce)).toBe('v');
    expect(produce).toHaveBeenCalledTimes(1);
  });

  it('wrap de-duplicates concurrent in-flight requests', async () => {
    const cache = createTtlCache({ ttlMs: 1000 });
    let resolve;
    const produce = vi.fn(() => new Promise((r) => (resolve = r)));
    const first = cache.wrap('k', produce);
    const second = cache.wrap('k', produce);
    resolve('shared');
    expect(await Promise.all([first, second])).toEqual(['shared', 'shared']);
    expect(produce).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const cache = createTtlCache({ ttlMs: 1000 });
    const produce = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('up');
    await expect(cache.wrap('k', produce)).rejects.toThrow('down');
    expect(await cache.wrap('k', produce)).toBe('up');
  });

  it('can be cleared', () => {
    const cache = createTtlCache({ ttlMs: 1000 });
    cache.set('a', 1);
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
