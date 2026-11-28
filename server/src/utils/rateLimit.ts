import { registerPrunable } from './cache.js';

/**
 * Lightweight bounded sliding-window rate limiter keyed by IP / action.
 */
export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxEntries = 5000
  ) {
    registerPrunable(this);
  }

  consume(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      // Refresh insertion order for LRU tracking
      this.hits.delete(key);
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    this.hits.delete(key);
    this.hits.set(key, recent);

    if (this.hits.size > this.maxEntries) {
      this.pruneExpired(cutoff);
      while (this.hits.size > this.maxEntries) {
        const oldestKey = this.hits.keys().next().value;
        if (oldestKey === undefined) break;
        this.hits.delete(oldestKey);
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  pruneExpired(cutoff = Date.now() - this.windowMs): void {
    for (const [k, list] of this.hits.entries()) {
      const active = list.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.hits.delete(k);
      } else if (active.length !== list.length) {
        this.hits.set(k, active);
      }
    }
  }
}
