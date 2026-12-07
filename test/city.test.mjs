import { test } from 'node:test';
import assert from 'node:assert/strict';
import { universe, hoursOf, pick, readStar, buildCity, CITY } from '../server/city.mjs';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 7, 18, 20);
const { from, to } = hoursOf(NOW);
const tok = (mint, vol24, symbol = mint.toUpperCase()) => ({ mint, symbol, name: symbol, vol24 });
// one candle: open 1, close 1 + ch, volume v
const c = (t0, ch, v = 50_000) => [t0, 1, Math.max(1, 1 + ch) * 1.01, Math.min(1, 1 + ch) * 0.99, 1 + ch, v];

test('the city covers the last 24 closed hours', () => {
  assert.equal(to, Date.UTC(2026, 11, 7, 18));
  assert.equal(to - from, 24 * HOUR);
});

test('the universe: deepest first, each pool once, no stablecoins or SOL', () => {
  const u = universe([[tok('a', 5), tok('b', 9), tok('usdc', 99, 'USDC')], [tok('a', 5), tok('sol', 80, 'SOL'), tok('c', 7)]]);
  assert.deepEqual(u.map(t => t.mint), ['b', 'c', 'a']);
  assert.equal(universe([Array.from({ length: 50 }, (_, i) => tok('m' + i, i))]).length, CITY.tokens);
});

test('every hour keeps at most its two biggest rises and two biggest falls', () => {
  const t = from + 3 * HOUR;
  const series = ['a', 'b', 'c', 'd', 'e', 'f'].map((mint, i) => ({ mint, candles: [c(t, [0.05, 0.08, 0.02, -0.04, -0.09, -0.03][i])] }));
  const p = pick(series, NOW);
  const up = p.towers.filter(x => x.ch > 0).map(x => x.mint), dn = p.towers.filter(x => x.ch < 0).map(x => x.mint);
  assert.deepEqual(up, ['b', 'a']);
  assert.deepEqual(dn, ['e', 'd']);
  assert.equal(p.faint.length, 2);   // c and f stand faint in the background
});

test('a candle that barely moved, traded too little, or lies outside the window does not stand', () => {
  const series = [
    { mint: 'flat', candles: [c(from, 0.005)] },
    { mint: 'thin', candles: [c(from, 0.2, 500)] },
    { mint: 'old', candles: [c(from - HOUR, 0.2)] },
    { mint: 'open', candles: [c(to, 0.2)] },
  ];
  assert.equal(pick(series, NOW).towers.length, 0);
});

test('stars: the biggest moves with real volume, one per token, four rises and two falls', () => {
  const series = 'abcdefgh'.split('').map((mint, i) => ({
    mint,
    candles: [c(from + i * HOUR, (i < 5 ? 1 : -1) * (0.05 + i / 100)), c(from + (i + 10) * HOUR, (i < 5 ? 1 : -1) * (0.04 + i / 100))],
  }));
  series.push({ mint: 'small', candles: [c(from + 20 * HOUR, 0.5, 10_000)] });   // under starVol
  const { stars } = pick(series, NOW);
  assert.equal(stars.filter(x => x.ch > 0).length, 4);
  assert.equal(stars.filter(x => x.ch < 0).length, 2);
  assert.equal(new Set(stars.map(x => x.mint)).size, stars.length);
  assert.ok(!stars.some(x => x.mint === 'small'));
  assert.deepEqual(stars.slice(0, 4).map(x => x.mint), ['e', 'd', 'c', 'b']);
});

test('a star read names its lead wallets, counts its boats and wallets', () => {
  const x = { mint: 'a', t0: from, o: 1, h: 1.2, l: 0.99, c: 1.15, v: 60_000, ch: 0.15 };
  const tr = (wallet, usd, buy, k) => ({ wallet, usd, buy, t: from + k * 1000, price: 1.1, tx: 'tx' + k });
  const trades = [tr('W1aaaaaaaaaaaaaaaa', 30_000, true, 1), tr('W2bbbbbbbbbbbbbbbb', 12_000, true, 2), tr('W3cccccccccccccccc', 2_000, true, 3),
    tr('W1aaaaaaaaaaaaaaaa', 5_000, true, 4), tr('W4dddddddddddddddd', 11_000, false, 5)];
  const r = readStar(x, { trades, complete: true }, { traders: [{ a: 'W1aaaaaaaaaaaaaaaa', label: 'Known trader' }] });
  assert.equal(r.n, 5);
  assert.equal(r.wallets, 4);
  assert.equal(r.complete, true);
  assert.equal(r.bigBuys, 2);
  assert.equal(r.bigSells, 1);
  assert.equal(r.lead[0].a, 'W1aaaaaaaaaaaaaaaa');
  assert.equal(r.lead[0].name, 'Known trader');
  assert.equal(r.lead[0].usd, 35_000);
  assert.ok(r.lead.length <= 3 && r.lead[0].share > 0.6 && r.lead[0].share <= 1);
  assert.equal(typeof r.finding, 'string');
});

test('buildCity says what it read, and drops a pool whose chart failed', async () => {
  const t = from + 5 * HOUR;
  const src = {
    lists: async () => [{ kind: 'trending', items: [tok('a', 9), tok('b', 8)] }, { kind: 'longtail', items: [tok('c', 7)] }],
    ohlcv: async mint => { if (mint === 'c') throw new Error('upstream'); return { candles: [c(t, mint === 'a' ? 0.1 : -0.06)] }; },
    candle: async () => ({ trades: [{ wallet: 'W1aaaaaaaaaaaaaaaa', usd: 40_000, buy: true, t: t + 1000, price: 1.05, tx: 'x' }], complete: true }),
    top: async () => ({}),
  };
  const steps = [];
  const city = await buildCity({ ...src, step: (st, n, of) => steps.push(`${st} ${n}/${of}`) }, NOW);
  assert.deepEqual(steps, ['pools 0/0', 'candles 0/3', 'candles 1/3', 'candles 2/3', 'candles 3/3', 'trades 0/2', 'trades 1/2', 'trades 2/2', 'done 0/0']);
  assert.equal(city.towers.length, 2);
  assert.deepEqual(city.src, { lists: [{ kind: 'trending', n: 2 }, { kind: 'longtail', n: 1 }], pools: 3, ohlcv: 2, stars: 2, trades: 2, wallets: 2 });
  assert.ok(city.towers.every(x => x.star && x.star.n === 1));
  assert.deepEqual(city.tokens.map(x => x.mint).sort(), ['a', 'b']);
});
