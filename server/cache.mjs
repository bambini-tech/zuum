/* A small in-memory cache: every entry expires, and the cache never holds
   more than `max` entries (the oldest go first). Two visitors asking for the
   same thing at once share one upstream call (`inflight`). A stale copy can
   be served when the upstream fails or the day's credits are spent. */

export class Cache {
  constructor(max = 2000, now = () => Date.now()) {
    this.max = max;
    this.now = now;
    this.map = new Map();
    this.inflight = new Map();
  }

  get(key) {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.exp <= this.now()) return undefined;
    return e.val;
  }

  /** The last value even if expired, for when nothing fresher can be had. */
  stale(key) {
    const e = this.map.get(key);
    return e ? e.val : undefined;
  }

  set(key, val, ttlMs) {
    this.map.delete(key);
    this.map.set(key, { val, exp: this.now() + ttlMs });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }

  /** The cached value, or one call of `fn` shared by everyone asking meanwhile. */
  async wrap(key, ttlMs, fn) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    if (this.inflight.has(key)) return this.inflight.get(key);
    const p = (async () => {
      try {
        const val = await fn();
        this.set(key, val, ttlMs);
        return val;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, p);
    return p;
  }

  get size() { return this.map.size; }
}
