import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, rsi, ema, swings, levels, scoreOf, verdict, profileOf, MIN_BARS } from '../public/js/ta.js';

const H = 3_600_000;
/* candles from a list of closes: open at the last close, a small wick each side */
function series(closes, vol = () => 1000) {
  return closes.map((c, i) => { const o = i ? closes[i - 1] : c; return [i * H, o, Math.max(o, c) * 1.004, Math.min(o, c) * 0.996, c, vol(i)]; });
}
const wave = (n, base, amp, period, drift = 0) => Array.from({ length: n }, (_, i) => base * (1 + drift * i) * (1 + amp * Math.sin((i / period) * 2 * Math.PI)));

test('RSI: only gains read 100, only losses read 0, flat reads 50', () => {
  assert.equal(rsi([1, 2, 3, 4, 5, 6], 3).at(-1), 100);
  assert.equal(rsi([6, 5, 4, 3, 2, 1], 3).at(-1), 0);
  assert.equal(rsi([2, 2, 2, 2, 2], 3).at(-1), 50);
  assert.ok(Number.isNaN(rsi([1, 2], 3).at(-1)));
});

test('EMA starts at the first value and follows a constant', () => {
  assert.deepEqual(ema([5, 5, 5], 10), [5, 5, 5]);
  const e = ema([1, 2, 3, 4], 3);
  assert.equal(e[0], 1); assert.ok(e[3] > e[2] && e[3] < 4);
});

test('swings and levels: a peak is a swing high, close prices are one level', () => {
  const c = series([1, 2, 3, 2, 1, 2, 3.05, 2, 1]);
  const { hi, lo } = swings(c, 2);
  assert.deepEqual(hi.map(s => s.i), [2, 6]);
  assert.deepEqual(lo.map(s => s.i), [4]);
  const L = levels([1, 1.02, 2, 2.05, 5]);
  assert.equal(L.length, 3); assert.equal(L[0].n, 2); assert.equal(L[1].n, 2);
});

test('too few candles: no read, and it says why', () => {
  const r = analyze(series(wave(MIN_BARS - 1, 1, 0.1, 6)));
  assert.equal(r.ok, false); assert.match(r.why, /15 candles/);
});

test('bad candles are dropped, not read', () => {
  const c = series(wave(40, 1, 0.1, 8)); c[5] = [0, NaN, 1, 1, 1, 1]; c[6] = null;
  const r = analyze(c);
  assert.equal(r.ok, true); assert.equal(r.bars, 38);
});

test('a ranging token: entry under the price, exit over it, the long term above both', () => {
  const r = analyze(series(wave(200, 1, 0.12, 24)), { buys: 600, sells: 400, ageDays: 200 });
  assert.equal(r.ok, true); assert.equal(r.profile, 'established');
  assert.ok(!r.short.none, 'a 24 % range holds a trade');
  const { entry, exit } = r.short;
  assert.ok(entry[0] < entry[1] && entry[1] < exit[0] && exit[0] < exit[1]);
  assert.ok(entry[1] <= r.price * 1.01 && exit[0] >= r.price * 0.99);
  assert.ok(r.short.upside >= 3 && r.short.rr > 0 && r.short.stop < entry[0]);
  assert.ok(r.long.entry[1] <= entry[1]);
  assert.ok(r.long.exit[0] > Math.max(r.price, exit[1]) && r.long.exit[1] > r.long.exit[0]);
  assert.ok(r.score >= 0 && r.score <= 100);
});

test('a flat token: no short-term trade, and the band width is the reason', () => {
  const r = analyze(series(wave(120, 1, 0.004, 10)));
  assert.equal(r.short.none, true); assert.ok(r.short.band < 3);
  assert.ok(r.long.exit[0] > r.price);
});

test('a steady climb reads above the lines and in an uptrend; a slide reads the opposite', () => {
  const upR = analyze(series(wave(150, 1, 0.02, 9, 0.01)), { buys: 700, sells: 300 });
  const dnR = analyze(series(wave(150, 3, 0.02, 9, -0.004)), { buys: 300, sells: 700 });
  assert.equal(upR.read.trendL.v, 'Uptrend'); assert.match(upR.read.ema, /above EMA20/);
  assert.equal(dnR.read.trendL.v, 'Downtrend'); assert.match(dnR.read.ema, /under EMA20/);
  assert.ok(upR.sig.flow > 0 && dnR.sig.flow < 0);
  assert.equal(upR.long.discovery, true, 'nothing overhead at the high: the target is past it');
});

test('the score: neutral at 50, bounded, and the verdict follows it', () => {
  assert.equal(scoreOf({}, 'established'), 50);
  const best = scoreOf({ rsi: 1, stoch: 1, macd: 1, bands: 1, volume: 1, flow: 1, trendL: 1, trendS: 1, pattern: 1, ema: 1, div: 1 }, 'fresh');
  assert.equal(best, 100);
  assert.equal(verdict(72).v, 'Strong'); assert.equal(verdict(50).v, 'Neutral'); assert.equal(verdict(10).v, 'High risk');
  assert.equal(profileOf(3), 'fresh'); assert.equal(profileOf(30), 'early'); assert.equal(profileOf(null), 'established');
});

test('the same candles always read the same', () => {
  const c = series(wave(180, 0.02, 0.15, 30, 0.002), i => 500 + (i % 7) * 90);
  assert.deepEqual(analyze(c, { buys: 10, sells: 12, ageDays: 20 }), analyze(c, { buys: 10, sells: 12, ageDays: 20 }));
});
