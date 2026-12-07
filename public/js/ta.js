/* ZUUM's technical read: written for ZUUM from scratch, after the rules
   DigitalDon's analyzer has used for a year (score from weighted signals,
   entry at support, exit at resistance, a long-term read from the whole
   series, and no trade quoted where the range is too narrow to hold one).

   Pure functions over the chart's own candles, [t, o, h, l, c, v] oldest
   first, so it runs in the page and in `node --test` alike and costs no
   CoinGecko credit: the candles are already on screen. */

export const MIN_BARS = 15;
const RECENT = 72;          // the short-term read looks at the last 72 candles
const MIN_UPSIDE = 3;       // a short-term trade must clear 3 % to be quoted
const CLUSTER = 0.03;       // swing points within 3 % are one level

/* ---------- series ---------- */
const col = (c, k) => c.map(d => d[k]);
const last = a => a[a.length - 1];
const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

export function ema(v, p) {
  const k = 2 / (p + 1), out = new Array(v.length);
  let e = v[0];
  for (let i = 0; i < v.length; i++) out[i] = e = i ? v[i] * k + e * (1 - k) : v[0];
  return out;
}
export function sma(v, p) {
  const out = new Array(v.length).fill(NaN); let s = 0;
  for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= p) s -= v[i - p]; if (i >= p - 1) out[i] = s / p; }
  return out;
}
/* Wilder's RSI: the first average is a plain mean of p moves, then smoothed by 1/p. */
export function rsi(v, p = 14) {
  const out = new Array(v.length).fill(NaN);
  if (v.length <= p) return out;
  let g = 0, l = 0;
  for (let i = 1; i <= p; i++) { const d = v[i] - v[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= p; l /= p;
  const at = () => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[p] = at();
  for (let i = p + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    g = (g * (p - 1) + Math.max(d, 0)) / p; l = (l * (p - 1) + Math.max(-d, 0)) / p;
    out[i] = at();
  }
  return out;
}
export function stochRsi(v, p = 14, k = 3, d = 3) {
  const r = rsi(v, p), raw = r.map((x, i) => {
    if (i < p * 2 - 1 || Number.isNaN(x)) return NaN;
    const w = r.slice(i - p + 1, i + 1), lo = Math.min(...w), hi = Math.max(...w);
    return hi > lo ? ((x - lo) / (hi - lo)) * 100 : 50;
  });
  const K = smaNaN(raw, k), D = smaNaN(K, d);
  return { k: last(K), d: last(D) };
}
function smaNaN(v, p) {
  return v.map((_, i) => { if (i < p - 1) return NaN; const w = v.slice(i - p + 1, i + 1); return w.some(Number.isNaN) ? NaN : mean(w); });
}
export function macd(v) {
  const f = ema(v, 12), s = ema(v, 26), line = v.map((_, i) => f[i] - s[i]), sig = ema(line, 9);
  return { line, sig, hist: line.map((x, i) => x - sig[i]) };
}
export function bands(v, p = 20, m = 2) {
  const w = v.slice(-p), mid = mean(w), sd = Math.sqrt(w.reduce((s, x) => s + (x - mid) ** 2, 0) / Math.max(1, w.length - 1));
  return { mid, up: mid + m * sd, lo: mid - m * sd };
}

/* ---------- structure ---------- */
/* Swing points: a high (or low) that is the extreme of the w candles on each side. */
export function swings(c, w) {
  const hi = [], lo = [];
  for (let i = w; i < c.length - w; i++) {
    let isH = true, isL = true;
    // a tie counts once, for the earlier candle
    for (let j = i - w; j <= i + w && (isH || isL); j++) {
      if (j === i) continue;
      if (j < i ? c[j][2] >= c[i][2] : c[j][2] > c[i][2]) isH = false;
      if (j < i ? c[j][3] <= c[i][3] : c[j][3] < c[i][3]) isL = false;
    }
    if (isH) hi.push({ i, p: c[i][2] });
    if (isL) lo.push({ i, p: c[i][3] });
  }
  return { hi, lo };
}
/* Levels: swing prices within 3 % of each other are one level, touched n times. */
export function levels(points) {
  const out = [];
  for (const p of [...points].sort((a, b) => a - b)) {
    const g = out.find(g => Math.abs(p - g.p) / g.p <= CLUSTER);
    if (g) { g.n++; g.sum += p; g.p = g.sum / g.n; } else out.push({ p, n: 1, sum: p });
  }
  return out.map(({ p, n }) => ({ p, n }));
}
/* The nearest swing low under the price and swing high over it; the series'
   own extremes when nothing is on that side. */
function supRes(c, w) {
  const cur = last(c)[4], { hi, lo } = swings(c, w);
  const below = lo.map(s => s.p).filter(p => p < cur), above = hi.map(s => s.p).filter(p => p > cur);
  return {
    sup: below.length ? Math.max(...below) : Math.min(...col(c, 3)),
    res: above.length ? Math.min(...above) : Math.max(...col(c, 2)),
    found: { sup: below.length > 0, res: above.length > 0 },
  };
}

/* ---------- reads ---------- */
function trendLong(close, high) {
  const n = close.length, cur = last(close), e20 = ema(close, Math.min(20, n)), e50 = n >= 50 ? last(ema(close, 50)) : null;
  const slope = n >= 15 ? ((last(e20) - e20[n - 10]) / e20[n - 10]) * 100 : 0, ath = Math.max(...high), off = ((ath - cur) / ath) * 100;
  if (cur > last(e20) && (e50 == null || cur > e50) && slope > 2) return { v: 'Uptrend', s: 0.6, why: 'above EMA20 and EMA50, rising' };
  if (cur > last(e20) && slope > 0) return { v: 'Weak uptrend', s: 0.2, why: 'above EMA20, flat slope' };
  if (cur < last(e20) && (e50 == null || cur < e50) && slope < -2) return { v: 'Downtrend', s: -0.6, why: `${off.toFixed(0)}% under the chart high, under EMA20 and EMA50` };
  if (cur < last(e20) && slope < 0) return { v: 'Weak downtrend', s: -0.2, why: `${off.toFixed(0)}% under the chart high` };
  return { v: 'Sideways', s: 0, why: 'near EMA20, no clear slope' };
}
function trendShort(c) {
  const r = c.slice(-RECENT), first = r[0][4], cur = last(r)[4], lo = Math.min(...col(r, 3)), hi = Math.max(...col(r, 2));
  const ch = first > 0 ? ((cur - first) / first) * 100 : 0, pos = hi > lo ? (cur - lo) / (hi - lo) : 0.5;
  if (ch > 8) return { v: 'Uptrend', s: 0.6, why: `+${ch.toFixed(1)}% over ${r.length} candles` };
  if (ch > 3) return { v: 'Uptrend', s: 0.6, why: 'recovering' };
  if (ch < -8) return { v: 'Downtrend', s: -0.6, why: `${ch.toFixed(1)}% over ${r.length} candles` };
  if (ch < -3) return { v: 'Downtrend', s: -0.6, why: 'losing momentum' };
  return { v: 'Sideways', s: 0, why: pos > 0.6 ? 'near the top of its range' : pos < 0.4 ? 'holding the bottom of its range' : 'no clear direction' };
}
/* RSI divergence: price makes a lower low while RSI makes a higher one (bullish), or the mirror. */
function divergence(c) {
  if (c.length < 42) return null;
  const r = c.slice(-80), close = col(r, 4), R = rsi(close, Math.min(14, Math.floor(r.length / 3))), { hi, lo } = swings(r, 3);
  const lows = lo.filter(s => !Number.isNaN(R[s.i])), highs = hi.filter(s => !Number.isNaN(R[s.i]));
  if (lows.length >= 2) { const [a, b] = lows.slice(-2); if (b.p < a.p * 0.98 && R[b.i] > R[a.i] * 1.02) return 'bullish'; }
  if (highs.length >= 2) { const [a, b] = highs.slice(-2); if (b.p > a.p * 1.02 && R[b.i] < R[a.i] * 0.98) return 'bearish'; }
  return null;
}
function pattern(c) {
  const r = c.slice(-60), w = Math.max(3, Math.floor(r.length / 8)), { hi, lo } = swings(r, w), cur = last(r)[4];
  const lo2 = lo.slice(-2), hi2 = hi.slice(-2), span = (Math.max(...col(r, 2)) - Math.min(...col(r, 3))) / Math.min(...col(r, 3));
  if (lo2.length === 2 && Math.abs(lo2[0].p - lo2[1].p) / Math.max(lo2[0].p, lo2[1].p) < 0.05 && cur > lo2[1].p * 1.03) return { v: 'Double bottom', s: 0.8 };
  if (hi2.length === 2 && Math.abs(hi2[0].p - hi2[1].p) / Math.max(hi2[0].p, hi2[1].p) < 0.05 && cur < hi2[1].p * 0.97) return { v: 'Double top', s: -0.7 };
  const lo3 = lo.slice(-3), hi3 = hi.slice(-3);
  if (lo3.length === 3 && lo3[0].p < lo3[1].p && lo3[1].p < lo3[2].p) return { v: span < 0.2 ? 'Higher lows, tight base' : 'Higher lows', s: 0.6 };
  if (hi3.length === 3 && hi3[0].p > hi3[1].p && hi3[1].p > hi3[2].p) return { v: 'Lower highs', s: -0.5 };
  if (span < 0.1) return { v: 'Tight consolidation', s: 0.3 };
  if (span > 0.6) return { v: 'Wide swings, no base', s: -0.4 };
  return null;
}

/* ---------- the score ---------- */
/* How much each read counts, by the token's age: a young token is read more
   from its flow (volume, buyers), an old one more from its chart. */
const WEIGHTS = {
  fresh: { rsi: 15, stoch: 15, macd: 10, bands: 10, volume: 20, flow: 20, trendL: 5, trendS: 5, pattern: 5, ema: 5, div: 10 },
  early: { rsi: 20, stoch: 15, macd: 15, bands: 10, volume: 10, flow: 10, trendL: 10, trendS: 5, pattern: 10, ema: 15, div: 15 },
  established: { rsi: 25, stoch: 15, macd: 20, bands: 15, volume: 5, flow: 5, trendL: 15, trendS: 10, pattern: 10, ema: 20, div: 20 },
};
export const profileOf = days => (days == null ? 'established' : days < 14 ? 'fresh' : days < 60 ? 'early' : 'established');
export function scoreOf(sig, profile) {
  const w = WEIGHTS[profile] || WEIGHTS.established, all = Object.values(w).reduce((a, b) => a + b, 0);
  let s = 0; for (const [k, v] of Object.entries(sig)) if (w[k] != null && Number.isFinite(v)) s += w[k] * v;
  return Math.max(0, Math.min(100, Math.round(50 + (50 * s) / all)));
}
export function verdict(score) {
  if (score >= 70) return { v: 'Strong', line: 'Strong buy signal' };
  if (score >= 55) return { v: 'Bullish', line: 'Bullish, accumulation zone' };
  if (score >= 45) return { v: 'Neutral', line: 'Neutral, wait and see' };
  if (score >= 30) return { v: 'Bearish', line: 'Bearish, wait for a better entry' };
  return { v: 'High risk', line: 'High risk, stay out for now' };
}

/* ---------- the read ---------- */
/* candles: [t, o, h, l, c, v] oldest first.
   opt: { buys, sells } over 24 h, ageDays. */
export function analyze(candles, opt = {}) {
  const c = (candles || []).filter(d => d && d.length >= 5 && d.slice(1, 5).every(x => Number.isFinite(x) && x > 0));
  if (c.length < MIN_BARS) return { ok: false, bars: c.length, why: `ZUUM reads from ${MIN_BARS} candles; this chart has ${c.length}.` };
  const n = c.length, close = col(c, 4), high = col(c, 2), low = col(c, 3), vol = c.map(d => d[5] || 0), cur = last(close);
  const profile = profileOf(opt.ageDays), sig = {}, read = {};

  // momentum
  const rp = Math.min(14, Math.floor(n / 3)), rv = last(rsi(close, rp));
  if (Number.isFinite(rv)) {
    read.rsi = rv;
    sig.rsi = rv < 25 ? 1 : rv < 35 ? 0.7 : rv < 45 ? 0.2 : rv < 55 ? 0 : rv < 65 ? -0.2 : rv < 75 ? -0.7 : -1;
  }
  if (n >= 40) {
    const { k, d } = stochRsi(close);
    if (Number.isFinite(k) && Number.isFinite(d)) {
      read.stoch = k;
      sig.stoch = k < 20 && d < 20 ? 1 : k < 30 ? 0.5 : k > 80 && d > 80 ? -1 : k > 70 ? -0.5 : 0;
    }
  }
  const volUp = n >= 20 && mean(vol.slice(-20)) > 0 && last(vol) >= mean(vol.slice(-20)) * 1.2;
  if (n >= 35) {
    const { line, sig: sl, hist } = macd(close), h0 = hist[n - 2], h1 = hist[n - 1];
    if (h0 < 0 && h1 >= 0) { sig.macd = volUp ? 1 : 0.5; read.macd = 'crossing up'; }
    else if (h0 > 0 && h1 <= 0) { sig.macd = volUp ? -1 : -0.5; read.macd = 'crossing down'; }
    else if (last(line) > last(sl)) { sig.macd = 0.3; read.macd = 'above its signal'; }
    else { sig.macd = -0.3; read.macd = 'under its signal'; }
  }
  const bp = Math.min(20, Math.floor(n / 2)), bb = bands(close, bp), bw = bb.up - bb.lo;
  if (bw > 0) { const at = (cur - bb.lo) / bw; read.bands = at; sig.bands = at <= 0.1 ? 1 : at <= 0.2 ? 0.5 : at >= 0.9 ? -1 : at >= 0.8 ? -0.5 : 0; }

  // the moving averages
  if (n >= 25) {
    const marks = [['EMA20', last(ema(close, 20))]];
    if (n >= 55) marks.push(['EMA50', last(ema(close, 50))]);
    if (n >= 205) marks.push(['EMA200', last(ema(close, 200))]);
    const above = marks.filter(([, v]) => cur > v).length;
    let s = (above - (marks.length - above)) / marks.length;
    if (n >= 55) {
      const a = ema(close, 20), b = ema(close, 50);
      if (a[n - 2] <= b[n - 2] && a[n - 1] > b[n - 1]) { s = Math.min(1, s + (volUp ? 0.4 : 0.2)); read.cross = 'golden cross'; }
      if (a[n - 2] >= b[n - 2] && a[n - 1] < b[n - 1]) { s = Math.max(-1, s - (volUp ? 0.4 : 0.2)); read.cross = 'death cross'; }
    }
    sig.ema = Math.round(s * 100) / 100;
    read.ema = marks.map(([k, v]) => (cur > v ? 'above ' : 'under ') + k).join(', ');
  }
  const dv = divergence(c); if (dv) { read.div = dv; sig.div = dv === 'bullish' ? 1 : -1; }
  const pt = pattern(c); if (pt) { read.pattern = pt.v; sig.pattern = pt.s; }
  const tl = trendLong(close, high), ts = trendShort(c);
  read.trendL = tl; read.trendS = ts; sig.trendL = tl.s; sig.trendS = ts.s;

  // flow: volume against its own recent past, buyers against sellers
  if (n >= 20) {
    const now = mean(vol.slice(-12)), before = n >= 48 ? mean(vol.slice(-48, -12)) : now;
    if (before > 0) { const r = now / before; read.volume = r; sig.volume = r >= 1.5 ? 0.8 : r >= 1.1 ? 0.3 : r < 0.6 ? -0.5 : 0; }
  }
  const bs = (opt.buys || 0) + (opt.sells || 0);
  if (bs > 0) { const r = opt.buys / bs; read.flow = r; sig.flow = r >= 0.65 ? 1 : r >= 0.55 ? 0.4 : r <= 0.35 ? -1 : r <= 0.45 ? -0.4 : 0; }

  const score = scoreOf(sig, profile);

  // short term: support and resistance of the last 72 candles
  const recent = c.slice(-RECENT), sw = Math.max(3, Math.min(8, Math.floor(n / 10))), st = supRes(recent, sw);
  let entry = [st.sup * 0.98, st.sup * 1.01], exit = [st.res * 0.99, st.res * 1.02];
  if (!st.found.sup && bb.lo > 0 && bb.lo < cur) entry = [bb.lo * 0.99, bb.lo];
  if (!st.found.res && bb.up > cur) exit = [bb.up, bb.up * 1.02];
  const upside = ((exit[0] - entry[1]) / entry[1]) * 100;
  const short = upside >= MIN_UPSIDE
    ? { entry, exit, upside, stop: entry[0] * 0.96, rr: (exit[0] - entry[1]) / (entry[1] - entry[0] * 0.96) }
    : { none: true, band: ((st.res - st.sup) / st.sup) * 100 };

  // long term: the whole series, targets at levels where price turned before
  const lw = Math.max(8, Math.min(20, Math.floor(n / 6))), all = supRes(c, lw), ath = Math.max(...high), atl = Math.min(...low);
  const base = short.none ? all.sup : Math.min(all.sup, st.sup);
  const lEntry = [base * 0.95, short.none ? base * 1.02 : Math.min(base * 1.02, entry[1])];
  const ladder = levels(swings(c, lw).hi.map(s => s.p)).map(l => l.p).filter(p => p > cur * 1.01);
  let t0, t1;
  if (ladder.length >= 2) [t0, t1] = ladder;
  else if (ladder.length === 1) { t0 = ladder[0]; t1 = Math.min(t0 * 1.5, ath * 0.9); }
  else { t0 = ath * 1.05; t1 = ath * 1.25; }
  if (ladder.length) { t0 = Math.min(t0, ath * 0.9); t1 = Math.min(t1, ath * 0.9); }
  const floor = Math.max(cur, short.none ? 0 : exit[1]);
  if (t0 <= floor) t0 = floor * 1.05;
  if (t1 <= t0) t1 = t0 * 1.15;
  const long = { entry: lEntry, exit: [t0, t1], discovery: !ladder.length };

  return {
    ok: true, bars: n, profile, score, ...verdict(score), price: cur, read, sig, short, long,
    range: { lo: atl, hi: ath, at: ath > atl ? (cur - atl) / (ath - atl) : 0.5 },
    limited: n < 50,
  };
}

/* ---------- two horizons ---------- */
/* Like DigitalDon's analyzer, ZUUM reads a token on two horizons, each from
   its own candles whatever the chart shows: the short term from hourly
   candles (its zones from the last 72 hours), the long term from daily ones
   (its zones from the whole series). A token too young for its first
   timeframe is read from the next one. */
export const HORIZON = {
  short: { label: 'Short term', span: 'hours to days', tfs: ['1h', '15m'] },
  long: { label: 'Long term', span: 'weeks to months', tfs: ['1d', '4h'] },
};
/* series: { '1h': candles, '1d': candles, ... }; opt as for analyze. */
export function horizons(series, opt = {}) {
  const out = {};
  for (const [k, h] of Object.entries(HORIZON)) {
    let r = null;
    for (const tf of h.tfs) {
      if (!series[tf]) continue;
      const a = { ...analyze(series[tf], opt), tf };
      if (a.ok) { r = a; break; }
      if (!r) r = a;
    }
    if (!r) { out[k] = { ok: false, horizon: k, why: 'No candles to read yet.' }; continue; }
    if (!r.ok) { out[k] = { ...r, horizon: k, why: `Too young for a ${h.label.toLowerCase()} read: ${r.bars} candles, ZUUM reads from ${MIN_BARS}.` }; continue; }
    let plan;
    if (k === 'short') plan = r.short;
    else {
      const { entry, exit, discovery } = r.long;
      plan = { entry, exit, discovery, upside: ((exit[0] - entry[1]) / entry[1]) * 100, toTarget: ((exit[0] - r.price) / r.price) * 100 };
    }
    out[k] = { ...r, horizon: k, plan };
  }
  return out;
}
