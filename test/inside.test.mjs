import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inside, finding, group, coverageOf, labelsFor, candlesOf, pressure, short, usd, price, candleAt, perCandle } from '../public/lib/inside.js';

const H = 3_600_000, T0 = 1_700_000_000_000;
const tr = (k, wallet, buy, amount, dt = k * 1000) => ({ id: 'x' + k, t: T0 + dt, buy, usd: amount, price: 1, wallet, tx: 'tx' + k });

test('group: one block per wallet and side, biggest first', () => {
  const g = group([tr(1, 'A', true, 100), tr(2, 'A', true, 50), tr(3, 'B', false, 400), tr(4, 'A', false, 10)]);
  assert.equal(g.blocks.length, 3);
  assert.deepEqual(g.blocks.map(b => [b.a, b.buy, b.usd, b.n]), [['B', false, 400, 1], ['A', true, 150, 2], ['A', false, 10, 1]]);
  assert.equal(g.bv, 150);
  assert.equal(g.sv, 410);
});

test('inside: only the candle\'s own trades, coverage against its volume', () => {
  const trades = [tr(1, 'A', true, 600), tr(2, 'B', true, 200), tr(3, 'C', false, 200), tr(9, 'Z', true, 999, H + 5)];
  const r = inside([T0, 1, 1.2, 0.9, 1.1, 1250], H, trades, { completeFrom: T0 - 1 });
  assert.equal(r.n, 3);
  assert.equal(r.up, true);
  assert.equal(r.cov, 80);
  assert.equal(r.state, 'all');
});

test('coverageOf: all, big, none', () => {
  assert.equal(coverageOf(100, 200, { completeFrom: 90 }), 'all');
  assert.equal(coverageOf(100, 200, { recordedFrom: 50, completeFrom: 150 }), 'all');
  assert.equal(coverageOf(100, 200, { completeFrom: 150 }), 'big');
  assert.equal(coverageOf(100, 200, { completeFrom: 400, bigFrom: 120 }), 'big');
  assert.equal(coverageOf(100, 200, { completeFrom: 400, bigFrom: 300 }), 'none');
});

test('inside: a candle past the window says so', () => {
  const r = inside([T0, 1, 1, 1, 1, 10], H, [], { completeFrom: T0 + 5 * H });
  assert.equal(r.state, 'none');
  assert.match(finding(r), /no trades on record/);
});

test('finding: one wallet, a few wallets, a crowd, and the other side', () => {
  const up = [T0, 1, 1.3, 1, 1.2, 1000];
  assert.match(finding(inside(up, H, [tr(1, 'Whale111111111', true, 700), tr(2, 'B', true, 100)])), /^One wallet, Whal…1111, did 88% of the buying/);
  const few = [tr(1, 'A', true, 300), tr(2, 'B', true, 250), tr(3, 'C', true, 200), tr(4, 'D', true, 150), tr(5, 'E', true, 100)];
  assert.match(finding(inside(up, H, few)), /^3 wallets did 75% of the buying\. The largest, A, bought \$300 alone\.$/);
  const crowd = Array.from({ length: 20 }, (_, k) => tr(k, 'W' + k, true, 50));
  assert.match(finding(inside(up, H, crowd)), /^A crowd: 20 wallets bought, none above 5%\./);
  const fought = [tr(1, 'A', true, 100), tr(2, 'B', false, 400)];
  assert.match(finding(inside(up, H, fought)), /Sellers traded more \(\$400\), yet price rose\./);
});

test('labels: whale, top trader, holder, busy, both sides', () => {
  const trades = [tr(1, 'A', true, 9000), ...Array.from({ length: 6 }, (_, k) => tr(10 + k, 'B', true, 10)), tr(20, 'B', false, 5)];
  const r = inside([T0, 1, 1, 1, 1.1, 9100], H, trades, {}, { traders: [{ a: 'X' }, { a: 'A' }], holders: [{ a: 'B', pct: 2.5 }] });
  const a = r.blocks.find(b => b.a === 'A'), b = r.blocks.find(b => b.a === 'B' && b.buy);
  assert.deepEqual(a.labels.map(x => x.t), ['Whale', 'Top trader #2']);
  assert.deepEqual(b.labels.map(x => x.k), ['holder', 'bot', 'both']);
});

test('labelsFor tolerates missing lists', () => {
  const r = inside([T0, 1, 1, 1, 1, 1], H, [tr(1, 'A', true, 1)]);
  assert.deepEqual(labelsFor(r.blocks[0], r, {}), []);
});

test('candlesOf: the candles a wallet traded in', () => {
  const candles = [[T0, 1, 1, 1, 1, 1], [T0 + H, 1, 1, 1, 1, 1], [T0 + 2 * H, 1, 1, 1, 1, 1]];
  const s = candlesOf('A', candles, H, [tr(1, 'A', true, 1, 10), tr(2, 'A', true, 1, 2 * H + 10), tr(3, 'B', true, 1, H + 1)]);
  assert.deepEqual([...s], [0, 2]);
});

test('pressure, short, usd', () => {
  assert.equal(pressure({ buyers: 30, sellers: 10 }), 0.75);
  assert.equal(pressure({}), 0.5);
  assert.equal(short('7xKpAbcdefghijk3fQa'), '7xKp…3fQa');
  assert.equal(usd(12400), '$12.4K');
  assert.equal(usd(1234), '$1.23K');
  assert.equal(usd(2.5e6), '$2.50M');
  assert.equal(usd(-50), '-$50');
  assert.equal(usd(null), '–');
});

test('usd: rounding that carries moves up a unit, and nothing reads as minus zero', () => {
  assert.equal(usd(999999), '$1.00M');
  assert.equal(usd(9999), '$10.0K');
  assert.equal(usd(999.6), '$1.00K');
  assert.equal(usd(12345), '$12.3K');
  assert.equal(usd(1.23e12), '$1.23T');
  assert.equal(usd(0.5), '$0.50');
  assert.equal(usd(-0.004), '$0.00');
  assert.equal(usd(-1500), '-$1.50K');
  assert.equal(usd(NaN), '–');
});

test('price: enough digits for a tiny token, a carry rounds up, a minus keeps its digits', () => {
  assert.equal(price(6.82), '6.820');
  assert.equal(price(0.4182), '0.4182');
  assert.equal(price(0.001282), '0.001282');
  assert.equal(price(0.0006093), '0.0006093');
  assert.equal(price(0.00001234), '0.0₄1234');
  assert.equal(price(0.0000999996), '0.0001000');
  assert.equal(price(-0.00002), '-0.0₄2');
  assert.equal(price(1e-12), '0.0₁₁1');
  assert.equal(price(5e-324), '0');
  assert.equal(price(0), '0');
  assert.equal(price(12345.6), '12,346');
  assert.equal(price(null), '–');
  assert.equal(price(Infinity), '–');
});

test('candleAt and perCandle: by time, across gaps CoinGecko leaves out', () => {
  // three candles, the hour between the 2nd and 3rd missing (no trades then)
  const candles = [[T0, 1, 1, 1, 1, 1], [T0 + H, 1, 1, 1, 1, 1], [T0 + 3 * H, 1, 1, 1, 1, 1]];
  const trades = [tr(1, 'A', true, 10, 5), tr(2, 'B', true, 20, 3 * H + 9), tr(3, 'C', false, 5, 2 * H + 1), tr(4, 'D', true, 1, 3 * H + 10)];
  assert.equal(candleAt(candles, H, T0 + 3 * H + 9), 2);
  assert.equal(candleAt(candles, H, T0 + 2 * H + 1), -1);
  assert.equal(candleAt(candles, H, T0 - 1), -1);
  const { counts, vols } = perCandle(candles, H, trades);
  assert.deepEqual(counts, [1, 0, 2]);
  assert.deepEqual(vols, [10, 0, 21]);
});

test('a candle read in full: every trade, no duplicates, coverage "all"', async () => {
  const { withCandle, inside } = await import('../public/lib/inside.js');
  const H = 3_600_000, t0 = 10 * H, c = [t0, 1, 1.2, 0.9, 1.1, 300];
  const W = 'WaLLet111111111111111111111111111111111111a';
  const newest = [{ id: 'n1', t: 30 * H, buy: true, usd: 5, wallet: W }];
  const deep = { t0, trades: [{ id: 'd1', t: t0 + 60_000, buy: true, usd: 200, wallet: W }, { id: 'd2', t: t0 + 120_000, buy: false, usd: 90, wallet: W }], complete: true, heldFrom: t0, big: false, bigTradeUsd: 500 };
  const before = inside(c, H, newest, { completeFrom: 29 * H });
  assert.equal(before.state, 'none');
  const { trades, meta } = withCandle(newest, { completeFrom: 29 * H }, deep);
  assert.equal(trades.length, 3);
  const after = inside(c, H, trades, meta);
  assert.equal(after.state, 'all');
  assert.equal(after.n, 2);
  assert.equal(after.cov, 97);
  // a candle too busy to read whole: its newest trades plus the big ones
  const part = withCandle([], {}, { ...deep, complete: false, heldFrom: t0 + 90_000, big: true });
  assert.equal(inside(c, H, part.trades, part.meta).state, 'big');
  assert.equal(withCandle(newest, {}, null).trades, newest);
});
