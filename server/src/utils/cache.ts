export interface Prunable {
  pruneExpired(): void;
}

const cacheRegistry = new Set<Prunable>();

export function registerPrunable(target: Prunable): void {
  cacheRegistry.add(target);
}

/**
 * Bounded in-memory TTL/LRU cache with single-flight (in-flight promise) deduplication.
 * Prevents thundering-herd probes / upstream API calls and unbounded memory growth.
 */
export class TtlCache<V> implements Prunable {
  private store = new Map<string, { value: V; expiresAt: number }>();
  private inflight = new Map<string, Promise<V>>();

  constructor(
    private readonly defaultTtlMs: number,
    private readonly maxEntries = 2000
  ) {
    cacheRegistry.add(this);
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, ttlMs = this.defaultTtlMs): void {
    // Re-insert so Map iteration order tracks most-recent writes (LRU)
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    this.enforceLimit();
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  deleteByPrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  async getOrLoad(key: string, loader: () => Promise<V>, ttlMs = this.defaultTtlMs): Promise<V> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      return pending;
    }

    const promise = loader()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }

  pruneExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
      }
    }
  }

  private enforceLimit(): void {
    if (this.store.size <= this.maxEntries) return;
    this.pruneExpired();
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }
}

export function pruneAllCaches(): void {
  for (const cache of cacheRegistry) {
    cache.pruneExpired();
  }
}
