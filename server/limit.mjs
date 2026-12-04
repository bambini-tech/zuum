/* Limits that keep strangers from spending ZUUM's CoinGecko credits.

   RateLimiter: fixed one-minute windows per key. Keys are a salted hash of
   the visitor's IP, never the IP itself, and the salt is new on every start.

   DailyBudget: every upstream call costs one credit; past the day's cap the
   server answers from its cache or says the budget is spent, so a flood can
   never drain the month. The day turns at midnight UTC. */
import { createHash, randomBytes } from 'node:crypto';

const SALT = randomBytes(16);
export const visitorKey = ip => createHash('sha256').update(SALT).update(String(ip || '')).digest('base64url').slice(0, 22);

export class RateLimiter {
  constructor(windowMs = 60_000, now = () => Date.now()) {
    this.windowMs = windowMs;
    this.now = now;
    this.windows = new Map();
    this.lastSweep = 0;
  }

  /** Count one hit for `key`; false when it is over `limit` in this window. */
  hit(key, limit) {
    const t = this.now();
    if (t - this.lastSweep > this.windowMs) {
      for (const [k, w] of this.windows) if (t - w.start >= this.windowMs) this.windows.delete(k);
      this.lastSweep = t;
    }
    const w = this.windows.get(key);
    if (!w || t - w.start >= this.windowMs) {
      this.windows.set(key, { start: t, count: 1 });
      return limit >= 1;
    }
    w.count += 1;
    return w.count <= limit;
  }
}

export class DailyBudget {
  constructor(cap, now = () => Date.now()) {
    this.cap = cap;
    this.now = now;
    this.day = this.today();
    this.used = 0;
  }

  today() { return new Date(this.now()).toISOString().slice(0, 10); }

  roll() {
    const d = this.today();
    if (d !== this.day) { this.day = d; this.used = 0; }
  }

  /** Take one credit; false when the day's cap is reached. */
  take() {
    this.roll();
    if (this.used >= this.cap) return false;
    this.used += 1;
    return true;
  }

  get left() { this.roll(); return Math.max(0, this.cap - this.used); }
}
