/* One wallet's trades in one token: the history beside an opened candle.
   Pure functions, no DOM, so the page and node --test share them.
   A trade is { id, t, buy, usd, price, wallet, tx } (see server/parse.mjs). */
import { usd } from './inside.js';

/* the wallets of a candle that are on both sides of it, biggest first */
export function bothSides(res) {
  if (!res || !res.blocks) return [];
  const sold = new Map(res.sells.map(b => [b.a, b]));
  return res.buys.filter(b => sold.has(b.a)).map(b => ({ a: b.a, buy: b, sell: sold.get(b.a), usd: b.usd + sold.get(b.a).usd })).sort((x, y) => y.usd - x.usd);
}

/* the same wallet's piece on the other side of the candle, or null */
export function twinOf(res, block) {
  if (!res || !block || block.others) return null;
  return (block.buy ? res.sells : res.buys).find(b => b.a === block.a) || null;
}

/* trades in [t0, t1) */
export const within = (trades, t0, t1) => trades.filter(x => x.t >= t0 && x.t < t1);

/* a length of time as a person says it */
export function dur(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400 * 2) { const h = s / 3600; return `${h < 10 ? Math.round(h * 10) / 10 : Math.round(h)} h`; }
  return `${Math.round(s / 86400)} d`;
}

/* what the trades add up to: counts, dollars, the average price paid and
   received (weighted by tokens), first and last */
export function summary(trades) {
  const o = { n: trades.length, buys: 0, sells: 0, bought: 0, sold: 0, net: 0, avgBuy: null, avgSell: null, first: null, last: null };
  let tb = 0, ts = 0, ub = 0, us = 0;
  for (const x of trades) {
    const u = Number.isFinite(x.usd) ? x.usd : 0, tok = x.price > 0 ? u / x.price : 0;
    if (x.buy) { o.buys++; o.bought += u; if (tok) { tb += tok; ub += u; } } else { o.sells++; o.sold += u; if (tok) { ts += tok; us += u; } }
    o.first = o.first == null ? x.t : Math.min(o.first, x.t);
    o.last = o.last == null ? x.t : Math.max(o.last, x.t);
  }
  o.net = o.sold - o.bought;
  if (tb) o.avgBuy = ub / tb;
  if (ts) o.avgSell = us / ts;
  return o;
}

/* The sentence over the list: what the wallet did, said as facts. ZUUM
   names what happened and when, never a motive. */
export function pattern(trades) {
  if (!trades.length) return 'No trades in this range.';
  const s = summary(trades);
  if (!s.sells) return `Only bought: ${s.buys} buy${s.buys > 1 ? 's' : ''}, ${usd(s.bought)}.`;
  if (!s.buys) return `Only sold: ${s.sells} sell${s.sells > 1 ? 's' : ''}, ${usd(s.sold)}.`;
  const asc = trades.slice().sort((a, b) => a.t - b.t), fb = asc.find(x => x.buy), fs = asc.find(x => !x.buy && x.t >= fb.t);
  let out = `Bought ${usd(s.bought)}, sold ${usd(s.sold)}`;
  if (fs) out += fs.t - fb.t < 1000 ? ': first sell in the same second as the first buy' : `: first sell ${dur(fs.t - fb.t)} after the first buy`;
  out += '.';
  if (s.sold >= s.bought * 0.9 && s.bought > 0) out += ` Took out ${usd(Math.abs(s.net))} ${s.net >= 0 ? 'more' : 'less'} than it put in.`;
  return out;
}

/* The candles a wallet's trades fall in, each with what it did there:
   index → { buy, sell } (dollars). Candles are found by time (inside.js
   candleAt), since CoinGecko leaves out intervals with no trades. */
export function marksOf(trades, candles, tfMs, candleAt) {
  const m = new Map();
  for (const x of trades) {
    const i = candleAt(candles, tfMs, x.t); if (i < 0) continue;
    const e = m.get(i) || { buy: 0, sell: 0 };
    if (x.buy) e.buy += x.usd || 0; else e.sell += x.usd || 0;
    m.set(i, e);
  }
  return m;
}
