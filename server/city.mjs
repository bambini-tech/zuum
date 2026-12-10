/* The candle city: the last 24 hours of Solana, built from CoinGecko's
   Analyst API, as one cached document for every visitor.

   1. The pools: what CoinGecko trends on Solana right now, and its megafilter
      of pools with a good GeckoTerminal score, real liquidity and real
      volume (the Long tail list). Ranked by 24 h volume, the first 30.
   2. Their hourly candles (OHLCV), the same reads the chart uses.
   3. Every hour keeps its strongest moves: up to two rises (towers) and
      two falls (below the water). The rest stands faint in the background.
   4. The day's biggest candles are read trade by trade (trades in a time
      range, the same read that opens a candle) and against the token's top
      traders, so "who moved it" is known before anyone clicks.

   Pure apart from the reads it is handed, so the demo and node --test use it
   as the live server does. */
import { inside, finding, short } from '../public/lib/inside.js';

const HOUR = 3_600_000;
export const CITY = {
  tokens: 30,       // pools read for their hourly candles
  rises: 2,         // towers per hour
  falls: 2,         // sunk towers per hour
  stars: 6,         // candles read trade by trade: four rises, two falls
  minMove: 0.015,   // a candle has to move 1.5 % to stand
  minVol: 2_000,    // and trade $2K in its hour
  starVol: 20_000,  // a star traded at least $20K
  bigTrade: 10_000, // a boat: a trade over $10K
  quiet: 160,       // faint towers in the background
};
const SKIP = new Set(['SOL', 'WSOL', 'USDC', 'USDT', 'PYUSD', 'USDS', 'USDE']);

/** The pools the city is built from: deepest trading first, no stablecoins, each once. */
export function universe(lists, n = CITY.tokens) {
  const seen = new Set(), out = [];
  for (const t of lists.flat()) {
    if (!t?.mint || seen.has(t.mint) || SKIP.has(String(t.symbol || '').toUpperCase())) continue;
    seen.add(t.mint); out.push(t);
  }
  return out.sort((a, b) => (b.vol24 || 0) - (a.vol24 || 0)).slice(0, n);
}

/** The hours the city covers: the last 24 closed hours, and the one still open. */
export function hoursOf(now) {
  const open = Math.floor(now / HOUR) * HOUR;
  return { from: open - 24 * HOUR, to: open, open };
}

/** Which candles become buildings. `series` is [{ mint, candles }]. */
export function pick(series, now, o = CITY) {
  const { from, to } = hoursOf(now);
  const all = [];
  for (const { mint, candles } of series) {
    for (const c of candles || []) {
      const [t0, op, hi, lo, cl, v] = c;
      if (t0 < from || t0 >= to || !(op > 0)) continue;
      all.push({ mint, t0, o: op, h: hi, l: lo, c: cl, v: v || 0, ch: (cl - op) / op });
    }
  }
  const towers = [], quiet = [];
  for (let t = from; t < to; t += HOUR) {
    const hour = all.filter(x => x.t0 === t);
    const moved = hour.filter(x => Math.abs(x.ch) >= o.minMove && x.v >= o.minVol);
    const by = (a, b) => Math.abs(b.ch) - Math.abs(a.ch) || b.v - a.v;
    const up = moved.filter(x => x.ch > 0).sort(by).slice(0, o.rises);
    const dn = moved.filter(x => x.ch < 0).sort(by).slice(0, o.falls);
    towers.push(...up, ...dn);
    const kept = new Set([...up, ...dn]);
    for (const x of hour) if (!kept.has(x)) quiet.push(x);
  }
  // the background: the busiest of the rest, as faint towers
  const faint = quiet.sort((a, b) => b.v - a.v).slice(0, o.quiet).map(x => [x.t0, Math.round(x.ch * 1e4) / 1e4]);
  // the stars: the biggest moves that traded enough to mean something, one per token
  const starOf = (list, k) => {
    const out = [], used = new Set();
    for (const x of list.filter(x => x.v >= o.starVol).sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch))) {
      if (used.has(x.mint)) continue; used.add(x.mint); out.push(x);
      if (out.length >= k) break;
    }
    return out;
  };
  const falls = Math.min(2, Math.floor(o.stars / 3));
  const stars = [...starOf(towers.filter(x => x.ch > 0), o.stars - falls), ...starOf(towers.filter(x => x.ch < 0), falls)];
  return { from, to, towers, faint, stars };
}

/** What a star's trades say: the finding, its biggest wallets, its big trades. */
export function readStar(x, read, top = {}) {
  const res = inside([x.t0, x.o, x.h, x.l, x.c, x.v], HOUR, read.trades || [], { completeFrom: read.complete ? x.t0 : null, bigFrom: read.big ? x.t0 : null }, top);
  const lead = x.ch >= 0 ? res.buys : res.sells, lv = x.ch >= 0 ? res.bv : res.sv;
  const names = new Map([...(top.traders || []), ...(top.holders || [])].filter(w => w.label).map(w => [w.a, w.label]));
  const bigs = (read.trades || []).filter(t => t.usd >= CITY.bigTrade);
  return {
    n: res.n,
    wallets: new Set((read.trades || []).map(t => t.wallet)).size,
    finding: finding(res),
    complete: !!read.complete,
    lead: lead.slice(0, 3).map(b => ({ a: b.a, name: names.get(b.a) || null, short: short(b.a), usd: Math.round(b.usd), share: lv ? Math.round((b.usd / lv) * 1000) / 1000 : 0 })),
    bigBuys: bigs.filter(t => t.buy).length,
    bigSells: bigs.filter(t => !t.buy).length,
  };
}

const slim = t => ({
  mint: t.mint, symbol: t.symbol, name: t.name, logo: t.logo || null, price: t.price ?? null, ch24: t.ch24 ?? null,
  liq: t.liq ?? null, vol24: t.vol24 ?? null, mcap: t.mcap ?? null, created: t.created || null,
  buys: t.buys ?? null, sells: t.sells ?? null, buyers: t.buyers ?? null, sellers: t.sellers ?? null,
});

/* a few reads at a time: the city never bursts the upstream. A read that
   fails leaves its slot empty and is reported, so a city that cannot stand
   can say why. */
async function each(items, k, fn, fail) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(k, items.length) }, async () => {
    while (i < items.length) { const j = i++; out[j] = await fn(items[j], j).catch(e => { try { fail?.(e); } catch { /* a report only */ } return null; }); }
  }));
  return out;
}

/** Build the city. `src` gives the reads: lists(), ohlcv(mint), candle(mint, t0), top(mint),
    and, optionally, step(name, done, of): where the build is, for the page's loader,
    and fail(error): a read that failed. */
export async function buildCity(src, now = Date.now()) {
  const step = (s, n = 0, of = 0) => { try { src.step?.(s, n, of); } catch { /* a report, never a failure */ } };
  step('pools');
  const lists = await src.lists();
  const toks = universe(lists.map(l => l.items || []));
  let done = 0; step('candles', 0, toks.length);
  const series = await each(toks, 4, async t => {
    try { return { mint: t.mint, candles: (await src.ohlcv(t.mint)).candles }; } finally { step('candles', ++done, toks.length); }
  }, src.fail);
  const ok = series.filter(Boolean);
  const p = pick(ok, now);
  done = 0; step('trades', 0, p.stars.length);
  const reads = await each(p.stars, 3, async x => {
    try {
      const [read, top] = await Promise.all([src.candle(x.mint, x.t0), src.top(x.mint).catch(() => ({}))]);
      return readStar(x, read, top || {});
    } finally { step('trades', ++done, p.stars.length); }
  }, src.fail);
  step('done');
  const key = x => x.mint + ':' + x.t0;
  const star = new Map(p.stars.map((x, k) => [key(x), reads[k]]).filter(([, r]) => r));
  const trades = [...star.values()].reduce((s, r) => s + r.n, 0);
  const used = new Set(p.towers.map(x => x.mint));
  return {
    at: now, from: p.from, to: p.to,
    tokens: toks.filter(t => used.has(t.mint)).map(slim),
    towers: p.towers.map(x => {
      const r = star.get(key(x));
      return { mint: x.mint, t0: x.t0, o: x.o, h: x.h, l: x.l, c: x.c, v: Math.round(x.v), ch: Math.round(x.ch * 1e4) / 1e4, ...(r ? { star: r } : {}) };
    }),
    faint: p.faint,
    // what the city was built from, said on the page
    src: {
      lists: lists.map(l => ({ kind: l.kind, n: (l.items || []).length })),
      pools: toks.length, ohlcv: ok.length, stars: star.size, trades,
      wallets: [...star.values()].reduce((s, r) => s + r.wallets, 0),
    },
  };
}
