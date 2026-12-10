/* A small in-memory cache: every entry expires, and the cache never holds
   more than `max` entries or `maxBytes` of answers. What was read least
   recently goes first, so the documents every visitor asks for stay. Two
   visitors asking for the same thing at once share one upstream call
   (`inflight`). A stale copy can be served when the upstream fails or the
   day's credits are spent.

   A failure is remembered for a short while (a "not found" for ten minutes,
   anything else for 30 s), so asking again for a token that does not exist,
   or during an outage, does not spend a credit on every request. Limits
   (a spent budget, a visitor's spent share) are never remembered: they
   belong to one moment or one visitor, not to the key. */

const jsonSize = v => { try { return JSON.stringify(v)?.length || 0; } catch { return 0; } };
const holdFor = e => (['budget', 'visitor', 'route'].includes(e?.code) ? 0 : e?.status === 404 ? 10 * 60_000 : 30_000);

export class Cache {
  constructor(max = 2000, now = () => Date.now(), { maxBytes = Infinity, sizeOf = jsonSize } = {}) {
    this.max = max;
    this.now = now;
    this.maxBytes = maxBytes;
    this.sizeOf = sizeOf;
    this.bytes = 0;
    this.map = new Map();
    this.inflight = new Map();
    this.fails = new Map();
  }

  get(key) {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.exp <= this.now()) return undefined;
    this.map.delete(key); this.map.set(key, e);   // read just now: last to go
    return e.val;
  }

  /** The last value even if expired, for when nothing fresher can be had. */
  stale(key) {
    const e = this.map.get(key);
    return e ? e.val : undefined;
  }

  set(key, val, ttlMs) {
    this.drop(key);
    const size = this.sizeOf(val);
    this.map.set(key, { val, exp: this.now() + ttlMs, size });
    this.bytes += size;
    while (this.map.size > this.max || (this.bytes > this.maxBytes && this.map.size > 1)) this.drop(this.map.keys().next().value);
  }

  drop(key) {
    const e = this.map.get(key);
    if (e) { this.bytes -= e.size; this.map.delete(key); }
  }

  /** The cached value, or one call of `fn` shared by everyone asking meanwhile.
      `ttlMs` may be a function of the value (a partial answer is kept shorter). */
  async wrap(key, ttlMs, fn) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const f = this.fails.get(key);
    if (f) { if (f.exp > this.now()) throw f.err; this.fails.delete(key); }
    if (this.inflight.has(key)) {
      try { return await this.inflight.get(key); } catch (e) {
        // a limit that stopped someone else's call is not ours: ask on our own
        if (e?.code !== 'visitor' && e?.code !== 'budget') throw e;
        return this.wrap(key, ttlMs, fn);
      }
    }
    const p = (async () => {
      try {
        const val = await fn();
        this.set(key, val, typeof ttlMs === 'function' ? ttlMs(val) : ttlMs);
        return val;
      } catch (e) {
        const hold = holdFor(e);
        if (hold) {
          this.fails.set(key, { err: e, exp: this.now() + hold });
          while (this.fails.size > this.max) this.fails.delete(this.fails.keys().next().value);
        }
        throw e;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, p);
    return p;
  }

  get size() { return this.map.size; }
}
