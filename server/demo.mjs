/* Demo mode: no CoinGecko key, so ZUUM answers with generated sample data in
   exactly the shapes the live endpoints return. Fictional tokens and wallets,
   deterministic for a given hour, consistent across endpoints (a wallet in a
   candle is the same wallet in its scan). The UI marks it as demo data. */

import { buildCity } from './city.mjs';

const HOUR = 3_600_000;
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const rng = seed => { let s = Math.abs(Math.floor(seed)) % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const gauss = r => { const u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const addr = r => { let a = ''; for (let i = 0; i < 44; i++) a += B58[Math.floor(r() * 58)]; return a; };
const hashOf = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0) || 7; };

const TOKENS = [
  ['MOSS', 'Moss Network', 0.4182, 2.4e6, ['trending', 'tail'], 86, 21],
  ['KELP', 'Kelp Finance', 1.274, 8.1e6, ['tail'], 91, 14],
  ['HERON', 'Heron', 0.03912, 1.9e5, ['new', 'tail'], 62, 48],
  ['PYLN', 'Pylon', 6.82, 2.3e7, ['trending'], 88, 19],
  ['DRFT', 'Drift Labs', 0.008741, 6.4e4, ['new'], 55, 57],
  ['SABL', 'Sable', 2.391, 3.1e6, ['trending'], 79, 27],
  ['QUIL', 'Quill AI', 0.1127, 7.2e5, ['tail', 'new'], 73, 33],
  ['EMBR', 'Ember', 12.4, 4.6e7, ['trending'], 94, 11],
  ['GULL', 'Gull', 0.2214, 4.4e5, ['new', 'tail'], 70, 36],
  ['TERN', 'Tern Protocol', 3.05, 1.2e7, ['trending', 'tail'], 90, 17],
  ['BRINE', 'Brine', 0.0517, 9.0e4, ['tail'], 58, 52],
  ['KITE', 'Kite', 0.7731, 1.6e6, ['trending', 'tail'], 82, 24],
].concat(extras()).map(([symbol, name, price, liq, tags, gt, top10], k) => ({ symbol, name, price, liq, tags, gt, top10, seed: 101 + k * 37, mint: addr(rng(9000 + k * 131)) }));

/* The rest of a field: fictional tokens made from syllables, so the demo's
   field is as full as a live one (the live field holds a hundred or more). */
function extras() {
  const r = rng(777), A = ['Ash', 'Bay', 'Cor', 'Dune', 'Fen', 'Glo', 'Hal', 'Iri', 'Jun', 'Lum', 'Mar', 'Nim', 'Orr', 'Pin', 'Riv', 'Sol', 'Tid', 'Umb', 'Vel', 'Wis', 'Yar', 'Zep'];
  const B = ['a', 'en', 'ix', 'o', 'ra', 'el', 'is', 'um', 'ar', 'yn'], C = ['', ' Labs', ' Protocol', ' AI', ' DAO', ' Finance', ' Network'];
  const out = [], seen = new Set(['MOSS', 'KELP', 'HERON', 'PYLN', 'DRFT', 'SABL', 'QUIL', 'EMBR', 'GULL', 'TERN', 'BRINE', 'KITE']);
  while (out.length < 72) {
    const w = A[Math.floor(r() * A.length)] + B[Math.floor(r() * B.length)], sym = w.toUpperCase().slice(0, 5);
    if (seen.has(sym)) continue; seen.add(sym);
    const liq = Math.round(10 ** (4.4 + r() * 3.4)), tags = [];
    if (r() < 0.42) tags.push('tail');
    if (r() < 0.2) tags.push('new');
    if (r() < 0.16) tags.push('trending');
    out.push([sym, w + C[Math.floor(r() * C.length)], +(10 ** (-4 + r() * 5)).toPrecision(4), liq, tags, Math.round(50 + r() * 45), Math.round(10 + r() * 50)]);
  }
  return out;
}
const BY_MINT = new Map(TOKENS.map(t => [t.mint, t]));

/* 400 wallets shared by every token, so one wallet trades several of them. */
const WALLETS = (() => {
  const r = rng(424242), out = [];
  for (let k = 0; k < 400; k++) {
    const p = k < 24 ? 'whale' : k < 60 ? 'bot' : k < 140 ? 'fresh' : 'regular';
    out.push({ a: addr(r), p, w: p === 'whale' ? 0.5 : p === 'bot' ? 2.2 : p === 'fresh' ? 0.8 : 1, age: p === 'fresh' ? 1 + Math.floor(r() * 6) : 30 + Math.floor(r() * 700) });
  }
  return out;
})();
const BY_WALLET = new Map(WALLETS.map(w => [w.a, w]));
const poolOf = t => { const r = rng(t.seed * 7 + 3), set = new Set(); while (set.size < 90) set.add(WALLETS[Math.floor(r() * r() * WALLETS.length)]); return [...set]; };

const nowHour = () => Math.floor(Date.now() / HOUR) * HOUR;
const memo = new Map();
const once = (key, fn) => { if (memo.size > 400) memo.clear(); if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };

/* 4,800 hourly candles per token (200 days), the 4h and 1d candles built from them. */
function hourly(t) {
  const end = nowHour();
  return once(`h:${t.mint}:${end}`, () => {
    const r = rng(t.seed), n = 4800, per = 9 + (t.seed % 9), amp = 0.16 + r() * 0.2, slope = (r() - 0.45) * 0.0004, out = [];
    let lp = 0, prev = 1;
    for (let i = 0; i < n; i++) {
      const tg = amp * Math.sin(i / per + (t.seed % 6)) + 0.4 * Math.sin(i / 260) + slope * i;
      lp += (tg - lp) * 0.12 + gauss(r) * 0.018;
      const o = prev, c = Math.exp(lp), w = Math.abs(gauss(r)) * 0.011;
      out.push([end - (n - 1 - i) * HOUR, o, Math.max(o, c) * (1 + w), Math.min(o, c) * (1 - w), c, (0.4 + Math.abs(gauss(r)) + (Math.abs(c - o) / o) * 30) * t.liq * 0.006]);
      prev = c;
    }
    const k = t.price / prev;
    return out.map(([ts, o, h, l, c, v]) => [ts, o * k, h * k, l * k, c * k, v]);
  });
}
/* Longer candles from shorter ones, on the longer timeframe's UTC grid, as
   CoinGecko's are: a 4h candle opens at 00, 04, 08 ... UTC, a day at 00. */
function group(list, span) {
  const out = [];
  let cur = null;
  for (const [ts, o, hi, lo, c, v] of list) {
    const at = Math.floor(ts / span) * span;
    if (cur && cur[0] === at) { cur[2] = Math.max(cur[2], hi); cur[3] = Math.min(cur[3], lo); cur[4] = c; cur[5] += v; }
    else out.push(cur = [at, o, hi, lo, c, v]);
  }
  return out;
}
/* Minute candles for the last 25 hours: a path inside each hourly candle,
   its volume the demo trades that land in it (so candles and trades agree). */
const MINUTE = 60_000;
function minutes(t) {
  const h = hourly(t);
  return once(`m:${t.mint}:${h[h.length - 1][0]}`, () => {
    const vol = new Map();
    for (const x of tradesOf(t)) { const k = Math.floor(x.t / MINUTE) * MINUTE; vol.set(k, (vol.get(k) || 0) + x.usd * 1.08); }
    const out = [];
    for (const [ts, o, hi, lo, c] of h.slice(-25)) {
      const r = rng(t.seed * 31 + ts / HOUR);
      let p = o;
      for (let k = 0; k < 60; k++) {
        const at = ts + k * MINUTE; if (at > Date.now()) break;
        const goal = o + ((c - o) * (k + 1)) / 60, n = Math.max(lo, Math.min(hi, goal + (r() - 0.5) * (hi - lo) * 0.35));
        const w = (hi - lo) * 0.06 * r();
        out.push([at, p, Math.min(hi, Math.max(p, n) + w), Math.max(lo, Math.min(p, n) - w), n, vol.get(at) || 0]);
        p = n;
      }
    }
    return out;
  });
}
const candlesOf = (t, tf) => {
  if (tf === '1m' || tf === '5m' || tf === '15m') { const m = minutes(t); return (tf === '1m' ? m : group(m, (tf === '5m' ? 5 : 15) * MINUTE)).slice(-200); }
  const h = hourly(t); return tf === '1h' ? h.slice(-200) : tf === '4h' ? group(h, 4 * HOUR).slice(-200) : group(h, 24 * HOUR).slice(-200);
};

/* The trades of one candle: direction leans with the candle, sizes by persona,
   their sum about the candle's volume. */
function fill(t, [ts, o, hi, lo, c, v], span, seed) {
  const pool = poolOf(t), tot = pool.reduce((a, w) => a + w.w, 0);
  const r = rng(seed), ch = (c - o) / o, pb = Math.max(0.15, Math.min(0.85, 0.5 + Math.sign(ch) * Math.min(0.35, Math.abs(ch) * 18)));
  const n = Math.min(1500, Math.round((14 + Math.floor(r() * 30)) * Math.max(1, span / HOUR))), rows = [];
  for (let k = 0; k < n; k++) {
    let x = r() * tot, w = pool[0];
    for (const p of pool) { x -= p.w; if (x <= 0) { w = p; break; } }
    const base = w.p === 'whale' ? 9 : w.p === 'bot' ? 0.25 : w.p === 'fresh' ? 0.7 : 1.4;
    const tt = ts + Math.floor(((k + r()) / n) * span);
    rows.push({ id: `demo_${t.symbol}_${tt}_${k}`, t: Math.min(tt, Date.now()), buy: r() < (w.p === 'whale' ? Math.min(0.92, pb + 0.15) : pb), usd: base * Math.exp(gauss(r) * 0.8), price: lo + (hi - lo) * r(), wallet: w.a, tx: addr(r).slice(0, 44) });
  }
  const sum = rows.reduce((a, x) => a + x.usd, 0) || 1, cov = 0.82 + r() * 0.18;
  for (const x of rows) x.usd = Math.round((x.usd / sum) * v * cov * 100) / 100;
  return rows;
}
/* Trades for the last 25 hourly candles: the "newest trades" read. */
function tradesOf(t) {
  const h = hourly(t);
  return once(`t:${t.mint}:${h[h.length - 1][0]}`, () => h.slice(-25).flatMap(k => fill(t, k, HOUR, t.seed * 977 + k[0] / HOUR))
    .filter(x => x.t <= Date.now()).sort((a, b) => b.t - a.t));
}
/* One candle read in full, as the live range read: inside the newest-trades
   window from those trades, older candles (4h, 1d and older hours) filled from
   their own volume. */
const TFMS = { '1m': 60_000, '5m': 300_000, '15m': 900_000, '1h': HOUR, '4h': 4 * HOUR, '1d': 24 * HOUR };
function candleOf(t, tf, t0) {
  const tfMs = TFMS[tf], t1 = t0 + tfMs, held = tradesOf(t), from = held.length ? held[held.length - 1].t : Date.now();
  const mine = held.filter(x => x.t >= t0 && x.t < t1);
  const k = candlesOf(t, tf).find(x => x[0] === t0);
  if (t0 >= Math.floor(from / HOUR) * HOUR || !k) return mine;
  const part = Math.min(t1, from) - t0, old = fill(t, [t0, k[1], k[2], k[3], k[4], k[5] * (part / tfMs)], part, hashOf(`${t.mint}:${tf}:${t0}`));
  return old.filter(x => x.t < from).concat(mine).sort((a, b) => b.t - a.t);
}

function item(t) {
  const h = hourly(t), last = h[h.length - 1][4], day = h[h.length - 25][4], hr = h[h.length - 2][4];
  const tr = tradesOf(t).filter(x => x.t > Date.now() - 24 * HOUR);
  const buyers = new Set(tr.filter(x => x.buy).map(x => x.wallet)).size, sellers = new Set(tr.filter(x => !x.buy).map(x => x.wallet)).size;
  return {
    mint: t.mint, symbol: t.symbol, name: t.name, price: last, ch1: (last / hr - 1) * 100, ch24: (last / day - 1) * 100,
    liq: t.liq, vol24: h.slice(-24).reduce((a, x) => a + x[5], 0), mcap: t.liq * 6.5,
    buys: tr.filter(x => x.buy).length, sells: tr.filter(x => !x.buy).length, buyers, sellers,
    pool: t.mint.slice(0, 40) + 'pool', dex: 'demo', created: new Date(nowHour() - (t.tags.includes('new') ? 6 + (t.seed % 50) : (20 + (t.seed % 37) * 9) * 24) * HOUR - (t.seed % 19) * HOUR).toISOString(), logo: null,
  };
}

function walletOf(a) {
  const w = BY_WALLET.get(a) || { a, p: 'regular', w: 1, age: 20 + (hashOf(a) % 600) };
  const r = rng(hashOf(a)), sc = w.p === 'whale' ? 8 : w.p === 'bot' ? 0.6 : w.p === 'fresh' ? 0.4 : 1.5;
  const mine = TOKENS.filter(t => poolOf(t).some(x => x.a === a));
  const pick = [{ symbol: 'SOL', name: 'Solana', mint: 'So11111111111111111111111111111111111111112' }, { symbol: 'USDC', name: 'USD Coin', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }]
    .concat(mine.length ? mine : TOKENS.filter(() => r() < 0.3)).slice(0, 12);
  const holdings = pick.map(t => {
    const value = (t.symbol === 'SOL' ? 1800 : t.symbol === 'USDC' ? 900 : 600) * sc * Math.exp(gauss(r) * 0.9), roi = t.symbol === 'USDC' ? null : (r() - 0.42) * 1.2;
    const tok = BY_MINT.get(t.mint);
    return { mint: t.mint, symbol: t.symbol, name: t.name, value, price: tok ? item(tok).price : t.symbol === 'SOL' ? 142 : 1, ch24: tok ? item(tok).ch24 : 0, liq: tok ? tok.liq : null, unrealized: roi == null ? null : (value * roi) / (1 + roi), realized: (r() - 0.4) * 2000 * sc };
  }).sort((x, y) => y.value - x.value);
  const swaps = [];
  for (const t of mine) for (const x of tradesOf(t)) if (x.wallet === a) swaps.push({ t: x.t, buy: x.buy, mint: t.mint, symbol: t.symbol, usd: x.usd, tx: x.tx });
  swaps.sort((x, y) => y.t - x.t);
  const realized = holdings.reduce((s, h) => s + (h.realized || 0), 0);
  return {
    address: a, value: holdings.reduce((s, h) => s + h.value, 0), holdings,
    realized, unrealized: holdings.reduce((s, h) => s + (h.unrealized || 0), 0),
    tokens: w.p === 'bot' ? 120 + Math.floor(r() * 400) : w.p === 'fresh' ? 1 + Math.floor(r() * 3) : 8 + Math.floor(r() * 60),
    winShare: Math.round(38 + r() * 36), swaps: swaps.slice(0, 30), firstSeenDays: w.age,
  };
}

const need = mint => { const t = BY_MINT.get(mint); if (!t) { const e = new Error('unknown token'); e.status = 404; throw e; } return t; };

export const demoTokens = TOKENS.map(t => t.mint);
export const demo = {
  async field(kind) {
    let list = kind === 'gainers' || kind === 'top' ? TOKENS.slice() : TOKENS.filter(t => t.tags.includes(kind));
    let items = list.map(item);
    if (kind === 'gainers') items = items.sort((a, b) => b.ch24 - a.ch24);
    if (kind === 'top') items = items.sort((a, b) => b.mcap - a.mcap).map((x, k) => ({ ...x, rank: 40 + k * 7 }));
    return { kind, items, at: Date.now() };
  },
  async search(q) {
    const s = q.toLowerCase();
    return { q, items: TOKENS.filter(t => t.mint === q || (t.symbol + ' ' + t.name).toLowerCase().includes(s)).map(item) };
  },
  async token(mint) {
    const t = need(mint), i = item(t);
    return { mint, symbol: t.symbol, name: t.name, logo: null, price: i.price, ch24: i.ch24, liq: t.liq, vol24: i.vol24, mcap: i.mcap, pool: i.pool, created: i.created,
      safety: { gtScore: t.gt, verified: t.gt > 85, mintAuthority: t.gt < 60, freezeAuthority: t.gt < 65, honeypot: 'no', top10: t.top10, holders: Math.round(t.liq / 40) } };
  },
  async ohlcv(mint, tf) { return { tf, candles: candlesOf(need(mint), tf) }; },
  async trades(mint) {
    const tr = tradesOf(need(mint));
    return { trades: tr, completeFrom: tr.length ? tr[tr.length - 1].t : null, bigFrom: null, recordedFrom: null, bigTradeUsd: 500 };
  },
  async candle(mint, tf, t0) {
    const trades = candleOf(need(mint), tf, t0);
    return { tf, t0, trades, complete: true, heldFrom: t0, big: false, bigTradeUsd: 500, pages: Math.max(1, Math.ceil(trades.length / 300)) };
  },
  async top(mint) {
    const t = need(mint), sums = new Map();
    for (const x of tradesOf(t)) sums.set(x.wallet, (sums.get(x.wallet) || 0) + x.usd);
    const ranked = [...sums].sort((a, b) => b[1] - a[1]);
    return { traders: ranked.slice(0, 6).map(([a, v]) => ({ a, realized: v * 0.4 })), holders: ranked.slice(2, 12).map(([a], k) => ({ a, pct: 9 - k * 0.7, label: null })) };
  },
  async wallet(a) { return walletOf(a); },
  async history(a, mint) {
    const trades = tradesOf(need(mint)).filter(x => x.wallet === a).sort((x, y) => y.t - x.t);
    return { wallet: a, mint, trades, complete: true, pages: 1, since: Date.now() - 25 * HOUR };
  },
  cityProgress() { return { building: false }; },
  /* the same build as live, from the demo's own reads, kept for the hour */
  async city() {
    return once(`city:${nowHour()}`, () => buildCity({
      lists: () => Promise.all(['trending', 'tail'].map(k => demo.field(k))),
      ohlcv: mint => demo.ohlcv(mint, '1h'),
      candle: (mint, t0) => demo.candle(mint, '1h', t0),
      top: mint => demo.top(mint),
    }, Date.now()));
  },
};
