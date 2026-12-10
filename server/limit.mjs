/* Limits that keep strangers from spending ZUUM's CoinGecko credits.

   RateLimiter: fixed one-minute windows per key. Keys are a salted hash of
   the visitor's address, never the address itself, and the salt is new on
   every start. An IPv6 visitor is one /64: a home or a phone gets a whole
   /64 to pick addresses from, so the address alone would be no limit.

   CreditLedger: what one visitor may spend from CoinGecko, an hour and a
   day. Cache hits are free; only a call that really goes out counts. Work
   shared by everyone (the city, the lists) is charged to nobody. A share
   binds once the day is half spent (DailyBudget.tight): on an ordinary day
   nobody is held to it, so people behind one address (an office, a venue,
   one home network) never stop each other; on a busy day the heaviest
   addresses stop first and the rest of the day stays for everyone else.

   Both maps are bounded: past their size the oldest entry makes room, so a
   flood of new addresses costs memory only up to the cap and never locks
   out the next visitor.

   DailyBudget: every upstream call costs one credit; past the day's cap the
   server answers from its cache or says the budget is spent, so a flood can
   never drain the month. The last share of the day (`reserve`) is kept for
   the shared work, so the home page keeps standing even when visitors have
   spent theirs. The day turns at midnight UTC. */
import { createHash, randomBytes } from 'node:crypto';

const SALT = randomBytes(16);

/** The part of an address that is one visitor: an IPv4 address, or an IPv6 /64. */
export function ipBucket(ip) {
  let s = String(ip || '').trim().toLowerCase();
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (v4) return v4[1];
  if (!s.includes(':')) return s;
  s = s.split('%')[0];
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const groups = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return groups.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(':') + '::/64';
}

export const visitorKey = ip => createHash('sha256').update(SALT).update(ipBucket(ip)).digest('base64url').slice(0, 22);

export class RateLimiter {
  constructor(windowMs = 60_000, now = () => Date.now(), maxKeys = 100_000) {
    this.windowMs = windowMs;
    this.now = now;
    this.maxKeys = maxKeys;
    this.windows = new Map();
    this.lastSweep = 0;
  }

  sweep(t) {
    for (const [k, w] of this.windows) if (t - w.start >= this.windowMs) this.windows.delete(k);
    this.lastSweep = t;
  }

  /** Count one hit for `key`; false when it is over `limit` in this window. */
  hit(key, limit) {
    const t = this.now();
    if (t - this.lastSweep > this.windowMs) this.sweep(t);
    const w = this.windows.get(key);
    if (!w || t - w.start >= this.windowMs) {
      // a new window goes to the end: the map runs oldest first, and past the cap the oldest makes room
      if (w) this.windows.delete(key);
      else if (this.windows.size >= this.maxKeys) this.windows.delete(this.windows.keys().next().value);
      this.windows.set(key, { start: t, count: 1 });
      return limit >= 1;
    }
    w.count += 1;
    return w.count <= limit;
  }
}

const HOUR = 3_600_000, DAY = 86_400_000;

export class CreditLedger {
  constructor({ perHour = 1000, perDay = 3000, maxKeys = 50_000, now = () => Date.now() } = {}) {
    Object.assign(this, { perHour, perDay, maxKeys, now });
    this.spent = new Map();   // key -> { hour, h, day, d }
  }

  /** Take one credit for `key`; false when its hour or its day is spent. */
  take(key) {
    const t = this.now(), hour = Math.floor(t / HOUR), day = Math.floor(t / DAY);
    let e = this.spent.get(key);
    if (!e) {
      if (this.spent.size >= this.maxKeys) this.spent.delete(this.spent.keys().next().value);   // the first one in makes room
      e = { hour, h: 0, day, d: 0 }; this.spent.set(key, e);
    }
    if (e.day !== day) Object.assign(e, { day, d: 0 });
    if (e.hour !== hour) Object.assign(e, { hour, h: 0 });
    if (e.h >= this.perHour || e.d >= this.perDay) return false;
    e.h += 1; e.d += 1;
    return true;
  }
}

export class DailyBudget {
  constructor(cap, now = () => Date.now(), reserve = 0) {
    this.cap = cap;
    this.now = now;
    this.reserve = Math.max(0, Math.min(cap, reserve));
    this.day = this.today();
    this.used = 0;
  }

  today() { return new Date(this.now()).toISOString().slice(0, 10); }

  roll() {
    const d = this.today();
    if (d !== this.day) { this.day = d; this.used = 0; }
  }

  /** Take one credit; false when the day's cap is reached. A visitor's call
      (`shared` false) stops `reserve` credits short of it. */
  take(shared = true) {
    this.roll();
    if (this.used >= this.cap - (shared ? 0 : this.reserve)) return false;
    this.used += 1;
    return true;
  }

  get left() { this.roll(); return Math.max(0, this.cap - this.used); }

  /** Half of what visitors may spend today is spent: from here on each
      address is held to its own share (CreditLedger). */
  get tight() { this.roll(); return this.used >= (this.cap - this.reserve) / 2; }

  /** What survives a restart: the day and what it has used. */
  toJSON() { this.roll(); return { day: this.day, used: this.used }; }
  restore(s) { if (s && s.day === this.today() && Number.isSafeInteger(s.used) && s.used >= 0) this.used = Math.max(this.used, Math.min(s.used, this.cap)); }
}
