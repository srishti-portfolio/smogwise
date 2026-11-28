/**
 * Small in-memory LRU cache with per-entry TTL and in-flight request
 * de-duplication: concurrent `wrap` calls for the same key share one promise,
 * so a burst of users in the same district triggers a single upstream call.
 */
export function createTtlCache({ ttlMs, maxEntries = 500, now = Date.now }) {
  const store = new Map();
  const inflight = new Map();

  function get(key) {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now()) {
      store.delete(key);
      return undefined;
    }
    // Refresh recency.
    store.delete(key);
    store.set(key, entry);
    return entry.value;
  }

  function set(key, value) {
    store.delete(key);
    store.set(key, { value, expiresAt: now() + ttlMs });
    if (store.size > maxEntries) {
      store.delete(store.keys().next().value);
    }
  }

  async function wrap(key, produce) {
    const cached = get(key);
    if (cached !== undefined) return cached;
    if (inflight.has(key)) return inflight.get(key);

    const pending = (async () => {
      try {
        const value = await produce();
        set(key, value);
        return value;
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, pending);
    return pending;
  }

  return {
    get,
    set,
    wrap,
    clear: () => store.clear(),
    get size() {
      return store.size;
    },
  };
}
