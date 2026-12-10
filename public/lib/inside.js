/* What is inside a candle: ZUUM's own reading of CoinGecko's trades.
   Pure functions, no DOM, so the page and node --test share them.

   A candle is [t0, open, high, low, close, volume] (ms, USD).
   A trade is { id, t, buy, usd, price, wallet, tx } (see server/parse.mjs). */

export const short = a => (a && a.length > 10 ? a.slice(0, 4) + '…' + a.slice(-4) : a || '');

/* dollars in the unit a person reads: [divisor, decimals, suffix] */
const unit = a => (a >= 1e12 ? [1e12, 2, 'T'] : a >= 1e9 ? [1e9, 2, 'B'] : a >= 1e6 ? [1e6, 2, 'M']
  : a >= 1e4 ? [1e3, 1, 'K'] : a >= 1e3 ? [1e3, 2, 'K'] : a >= 1 ? [1, 0, ''] : [1, 2, '']);
export function usd(v) {
  if (v == null || !Number.isFinite(v)) return '–';
  let a = Math.abs(v), [div, d, u] = unit(a);
  // rounding that carries moves up a unit: $999,999 is $1.00M, never $1000.0K
  const r = (Math.round((a / div) * 10 ** d) / 10 ** d) * div, [div2, d2, u2] = unit(r);
  if (div2 !== div || d2 !== d) { a = r; [div, d, u] = [div2, d2, u2]; }
  const n = (a / div).toFixed(d);
  return (v < 0 && Number(n) !== 0 ? '-' : '') + '$' + n + u;
}

/* prices: enough significant digits for a $0.00001234 token, no more */
export function price(v) {
  if (v == null || !Number.isFinite(v)) return '–';
  if (v < 0) return '-' + price(-v);
  if (v >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (v >= 1) return v.toFixed(v >= 100 ? 2 : 3);
  let z = Math.max(0, -Math.floor(Math.log10(v)) - 1);
  if (v === 0 || z > 40) return '0';
  let d = Math.round(v * 10 ** (z + 4));
  if (d >= 1e4) { z -= 1; d = Math.round(v * 10 ** (z + 4)); }   // rounding carried into the next digit: 0.0000999996 is 0.0001
  if (z >= 4) return '0.0' + subDigits(z) + String(d).replace(/0+$/, '');
  return v.toFixed(Math.min(10, z + 4));
}
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const subDigits = n => String(n).split('').map(d => SUB[d]).join('');

/* Trades of one candle, grouped by wallet and side, biggest first. */
export function group(trades) {
  const m = new Map();
  for (const x of trades) {
    const k = x.wallet + (x.buy ? ':b' : ':s');
    const e = m.get(k) || { a: x.wallet, buy: x.buy, usd: 0, n: 0, first: x.t, last: x.t };
    e.usd += x.usd; e.n++; e.first = Math.min(e.first, x.t); e.last = Math.max(e.last, x.t);
    m.set(k, e);
  }
  const blocks = [...m.values()].sort((a, b) => b.usd - a.usd);
  const buys = blocks.filter(b => b.buy), sells = blocks.filter(b => !b.buy);
  return { blocks, buys, sells, bv: buys.reduce((s, b) => s + b.usd, 0), sv: sells.reduce((s, b) => s + b.usd, 0) };
}

/* How far a candle's trades can be trusted to be all of them:
   'all'  every trade in the candle is held (the newest read or the recorder reaches back past it)
   'big'  the newest trades plus every trade over the size floor
   'none' nothing held for it (not read in full yet, or nothing on record) */
export function coverageOf(t0, t1, meta = {}) {
  const { completeFrom, bigFrom, recordedFrom } = meta;
  if ((completeFrom != null && completeFrom <= t0) || (recordedFrom != null && recordedFrom <= t0)) return 'all';
  if ((bigFrom != null && bigFrom <= t1) || (completeFrom != null && completeFrom < t1)) return 'big';
  return 'none';
}

/* Labels are ZUUM's own: who a wallet is, read from CoinGecko's data. */
export function labelsFor(block, res, top = {}) {
  const out = [];
  const tr = (top.traders || []).findIndex(x => x.a === block.a);
  const ho = (top.holders || []).find(x => x.a === block.a);
  const total = res.bv + res.sv;
  // CoinGecko's own name for the address comes first: an exchange, a pool, a known trader
  const name = (tr >= 0 && top.traders[tr].label) || ho?.label;
  if (name) out.push({ k: 'name', t: name, key: true });
  if (block.usd >= 5000 && block.usd >= total * 0.15) out.push({ k: 'whale', t: 'Whale', key: true });
  if (tr >= 0) out.push({ k: 'trader', t: `Top trader #${tr + 1}`, key: true });
  if (ho) out.push({ k: 'holder', t: ho.pct != null ? `Holds ${ho.pct.toFixed(ho.pct < 1 ? 2 : 1)}%` : 'Top holder', key: false });
  if (block.n >= 6) out.push({ k: 'bot', t: `Busy: ${block.n} trades`, key: false });
  if (res.blocks.some(b => b.a === block.a && b.buy !== block.buy)) out.push({ k: 'both', t: 'Both sides', key: false });
  return out;
}

/* One candle opened: its trades, grouped, with coverage and labels. */
export function inside(candle, tfMs, trades, meta = {}, top = {}) {
  const [t0, o, h, l, c, v] = candle, t1 = t0 + tfMs;
  const mine = trades.filter(x => x.t >= t0 && x.t < t1);
  const g = group(mine);
  const res = { t0, t1, o, h, l, c, v, ch: o ? (c - o) / o : 0, up: c >= o, n: mine.length, ...g };
  res.state = coverageOf(t0, t1, meta);
  if (!mine.length && res.state !== 'all') res.state = 'none';
  const shown = res.bv + res.sv;
  res.cov = v > 0 ? Math.max(0, Math.min(100, Math.round((shown / v) * 100))) : (mine.length ? 100 : 0);
  res.bigTradeUsd = meta.bigTradeUsd || 500;
  for (const b of res.blocks) b.labels = labelsFor(b, res, top);
  return res;
}

/* The sentence a candle opens with. */
export function finding(res) {
  if (!res.n) return res.state === 'none' ? 'CoinGecko has no trades on record for this candle.' : 'No trades in this candle.';
  const up = res.up, lead = up ? res.buys : res.sells, lv = up ? res.bv : res.sv, ov = up ? res.sv : res.bv;
  const verb = up ? 'bought' : 'sold', side = up ? 'buying' : 'selling';
  if (!lead.length) return `No ${up ? 'buys' : 'sells'} held for this candle: ${up ? 'sellers' : 'buyers'} did all ${usd(ov)} of it.`;
  const big = lead[0], share = big.usd / (lv || 1);
  let s;
  if (share >= 0.5) s = `One wallet, ${short(big.a)}, did ${Math.round(share * 100)}% of the ${side}: ${usd(big.usd)}.`;
  else if (lead.length >= 15 && lead.slice(0, 3).reduce((a, b) => a + b.usd, 0) / lv < 0.35) s = `A crowd: ${lead.length} wallets ${verb}, none above ${Math.max(1, Math.round(share * 100))}%.`;
  else {
    const k = Math.min(3, lead.length), top = lead.slice(0, k).reduce((a, b) => a + b.usd, 0);
    s = `${k} wallet${k > 1 ? 's' : ''} did ${Math.round((top / lv) * 100)}% of the ${side}. The largest, ${short(big.a)}, ${verb} ${usd(big.usd)} alone.`;
  }
  if (ov > lv * 1.15) s += ` ${up ? 'Sellers' : 'Buyers'} traded more (${usd(ov)}), yet price ${up ? 'rose' : 'fell'}.`;
  return s;
}

/* The candle a trade belongs to, or -1. CoinGecko leaves out intervals with
   no trades, so candles are not evenly spaced: find it by time, never by
   counting intervals from the first candle. */
export function candleAt(candles, tfMs, t) {
  let lo = 0, hi = candles.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (candles[m][0] <= t) { at = m; lo = m + 1; } else hi = m - 1; }
  return at >= 0 && t < candles[at][0] + tfMs ? at : -1;
}

/* Trades and USD per candle, by time. */
export function perCandle(candles, tfMs, trades) {
  const counts = new Array(candles.length).fill(0), vols = new Array(candles.length).fill(0);
  for (const x of trades) { const i = candleAt(candles, tfMs, x.t); if (i >= 0) { counts[i]++; vols[i] += x.usd || 0; } }
  return { counts, vols };
}

/* The candles a wallet traded in, for Follow. */
export function candlesOf(wallet, candles, tfMs, trades) {
  const hit = new Set(trades.filter(x => x.wallet === wallet).map(x => x.t));
  const out = new Set();
  for (let i = 0; i < candles.length; i++) {
    const t0 = candles[i][0], t1 = t0 + tfMs;
    for (const t of hit) if (t >= t0 && t < t1) { out.add(i); break; }
  }
  return out;
}

/* The field's ring: 24 h buyers against sellers, as a share of buyers. */
export const pressure = it => {
  const b = it.buyers || it.buys || 0, s = it.sellers || it.sells || 0;
  return b + s ? b / (b + s) : 0.5;
};

/* A candle read in full (/api/candle) on top of the token's newest trades:
   its trades joined without duplicates, and the coverage it gives that one
   candle. `deep` is { trades, complete, heldFrom, big, bigTradeUsd }. */
export function withCandle(trades, meta = {}, deep = null) {
  if (!deep) return { trades, meta };
  const seen = new Set(deep.trades.map(x => x.id));
  const min = (a, b) => (a == null ? b : b == null ? a : Math.min(a, b));
  return {
    trades: deep.trades.concat(trades.filter(x => !seen.has(x.id))),
    meta: {
      ...meta,
      completeFrom: min(meta.completeFrom, deep.complete ? deep.t0 : deep.heldFrom),
      bigFrom: deep.big ? min(meta.bigFrom, deep.t0) : meta.bigFrom,
      bigTradeUsd: deep.bigTradeUsd || meta.bigTradeUsd,
    },
  };
}
