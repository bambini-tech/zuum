/* A wallet's trail (2026-12-12): one wallet's trades in one token, read from
   CoinGecko's trades by wallet; the same wallet on both sides of a candle;
   the candles a followed wallet traded. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { walletTradesIn } from '../server/parse.mjs';
import { makeLive } from '../server/data.mjs';
import { Cache } from '../server/cache.mjs';
import { loadConfig } from '../server/config.mjs';
import { allowed } from '../server/upstream.mjs';
import { createApp } from '../server/index.mjs';
import { demoTokens } from '../server/demo.mjs';
import { inside, candleAt } from '../public/lib/inside.js';
import { bothSides, twinOf, within, summary, pattern, dur, marksOf } from '../public/lib/history.js';

const KEY = 'CG-test' + 'w'.repeat(20); // secret-scan:allow (a fake key for the tests)
const MINT = 'So1MintMintMintMintMintMintMintMintMint11', SOL = 'So11111111111111111111111111111111111111112';
const W = 'Wa11etWa11etWa11etWa11etWa11etWa11et1111';
const H = 3_600_000, T0 = Date.parse('2026-12-12T10:00:00Z');
const row = (k, buy, usd, extra = {}) => ({ id: 'r' + k, attributes: {
  block_timestamp: new Date(T0 + k * 60_000).toISOString(), tx_hash: 'h' + k, volume_in_usd: String(usd),
  from_token_address: buy ? SOL : MINT, to_token_address: buy ? MINT : SOL,
  ...(buy ? { price_to_in_usd: '2' } : { price_from_in_usd: '3' }), ...extra } });

test('a wallet\'s trades in a token: side from the token, other tokens left out, a price from the amount', () => {
  const j = { data: [
    row(1, true, 100), row(2, false, 30),
    { id: 'other', attributes: { block_timestamp: new Date(T0).toISOString(), volume_in_usd: '5', from_token_address: SOL, to_token_address: 'Other1111111111111111111111111111111111111' } },
    row(3, true, 40, { price_to_in_usd: null, to_token_amount: '20' }),
    { id: 'bad', attributes: { block_timestamp: 'nope', from_token_address: SOL, to_token_address: MINT } },
  ] };
  const t = walletTradesIn(j, MINT, W);
  assert.deepEqual(t.map(x => [x.id, x.buy, x.usd, x.price, x.wallet]), [['r1', true, 100, 2, W], ['r2', false, 30, 3, W], ['r3', true, 40, 2, W]]);
  assert.deepEqual(walletTradesIn(null, MINT, W), []);
});

test('the route to CoinGecko\'s trades by wallet is on the allowlist, and nothing next to it', () => {
  assert.ok(allowed(`/onchain/networks/solana/wallets/${W}/trades`));
  assert.ok(!allowed(`/onchain/networks/solana/wallets/${W}/transfers`));
  assert.ok(!allowed(`/onchain/networks/eth/wallets/${W}/trades`));
});

/* makeLive on a fake CoinGecko */
function liveOn(answer) {
  const calls = [];
  const get = async (path, q) => { calls.push({ path, q }); return answer(path, q); };
  return { api: makeLive({ get, cache: new Cache(100), config: loadConfig({ COINGECKO_API_KEY: KEY }), recorder: null }), calls };
}

test('history: filtered by the token, page after page with the cursor, newest first, no duplicates', async () => {
  const pages = [[row(1, true, 10), row(2, false, 5)], [row(2, false, 5), row(3, true, 7)], [row(4, false, 9)], [row(5, true, 1)]];
  const { api, calls } = liveOn((path, q) => {
    const k = q.cursor ? Number(q.cursor) : 0;
    return { data: pages[k], meta: { next_cursor: k + 1 < pages.length ? String(k + 1) : null } };
  });
  const h = await api.history(W, MINT, 1);   // CoinGecko's own week only
  assert.equal(calls.length, 4);
  assert.ok(calls.every(c => c.path === `/onchain/networks/solana/wallets/${W}/trades` && c.q.token === MINT && c.q.per_page === 300));
  assert.deepEqual(h.trades.map(x => x.id), ['r5', 'r4', 'r3', 'r2', 'r1']);
  assert.equal(h.complete, true);
  assert.equal(h.pages, 4);
  await api.history(W, MINT, 1);
  assert.equal(calls.length, 4);          // kept: the next visitor's read is free
});

test('history: a later page failing keeps what was read, marked partial; a refused first read is the limit', async () => {
  const { api } = liveOn((path, q) => {
    if (q.cursor) throw Object.assign(new Error('upstream 500'), { status: 500 });
    return { data: [row(1, true, 10)], meta: { next_cursor: 'x' } };
  });
  const h = await api.history(W, MINT);
  assert.equal(h.partial, true);
  assert.equal(h.complete, false);
  assert.equal(h.trades.length, 1);
  const { api: api2 } = liveOn(() => { throw Object.assign(new Error('visitor credit share reached'), { code: 'visitor' }); });
  await assert.rejects(api2.history(W, MINT), e => e.code === 'visitor');
});

test('history: CoinGecko\'s own week first, then 6-day windows back, from and to together, ending in the past', async () => {
  const D = 86_400_000;
  const { api, calls } = liveOn(() => ({ data: [row(1, true, 10)] }));
  const t = Date.now(), h = await api.history(W, MINT, 4);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].q.from, undefined);                    // the default window, proven to work
  const win = calls.slice(1).map(c => [Date.parse(c.q.from + 'Z'), Date.parse(c.q.to + 'Z')]);
  assert.ok(win.every(([a, b]) => b - a === 6 * D && b <= t));  // 6 days each, never ending in the future
  assert.ok(Math.abs(win[0][1] - (t - 7 * D)) < 120_000);       // they pick up where the week ends
  assert.equal(win[1][1], win[0][0]);
  assert.equal(h.since, win[2][0]);                             // how far back it reached: 7 + 3 × 6 days
  assert.equal(h.complete, true);
  assert.equal((await api.history(W, MINT, 99)).since <= t - 90 * D + 120_000, true);   // at most 15 windows, about 90 days
});

test('history: a refused window ends the walk, keeping what it has; other failures read again soon', async () => {
  const D = 86_400_000;
  const { api, calls } = liveOn((path, q) => {
    if (q.from && Date.now() - Date.parse(q.from + 'Z') > 14 * D) throw Object.assign(new Error('upstream 422'), { status: 422 });
    return { data: [row(1, true, 10)] };
  });
  const h = await api.history(W, MINT, 15);
  assert.equal(calls.length, 3);                                // the week, one window, the refused one
  assert.ok(Math.abs(h.since - (Date.now() - 13 * D)) < 120_000);
  assert.equal(h.complete, true);
  assert.equal(h.partial, undefined);
  const { api: api2 } = liveOn((path, q) => { if (q.from) throw Object.assign(new Error('upstream 500'), { status: 500 }); return { data: [row(1, true, 10)] }; });
  const h2 = await api2.history(W, MINT, 15);
  assert.equal(h2.partial, true);                               // kept 30 s, not 2 minutes
  assert.ok(Math.abs(h2.since - (Date.now() - 7 * D)) < 120_000);
  // the default week failing is the answer failing
  const { api: api3 } = liveOn(() => { throw Object.assign(new Error('upstream 500'), { status: 500 }); });
  await assert.rejects(api3.history(W, MINT));
});

test('history: 900 trades end the walk, said as not complete', async () => {
  let k = 0;
  const page = () => ({ data: Array.from({ length: 300 }, () => row(++k, true, 1)) });
  const { api, calls } = liveOn(page);
  const h = await api.history(W, MINT, 15);
  assert.equal(calls.length, 3);                                // 3 × 300 trades, across windows
  assert.equal(h.trades.length, 900);
  assert.equal(h.complete, false);
});

let app, base;
before(async () => {
  app = createApp({ PORT: '0', DATA_DIR: './data-test' }, { log: () => {} });   // no key: demo mode
  await new Promise(r => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.server.close());

test('/api/history answers a wallet\'s trades in a token, and checks both addresses', async () => {
  const mint = demoTokens[0];
  const tr = await (await fetch(`${base}/api/trades/${mint}`)).json();
  const w = tr.trades[0].wallet;
  const r = await fetch(`${base}/api/history/${w}?mint=${mint}`);
  assert.equal(r.status, 200);
  const h = await r.json();
  assert.equal(h.wallet, w);
  assert.ok(h.trades.length >= 1 && h.trades.every(x => x.wallet === w));
  assert.ok(h.trades.every((x, i, a) => !i || a[i - 1].t >= x.t));
  assert.equal((await fetch(`${base}/api/history/${w}?mint=nope`)).status, 400);
  assert.equal((await fetch(`${base}/api/history/${w}`)).status, 400);
  assert.equal((await fetch(`${base}/api/history/nope?mint=${mint}`)).status, 400);
  assert.equal((await fetch(`${base}/api/history/${w}?mint=${mint}&w=0`)).status, 400);
  assert.equal((await fetch(`${base}/api/history/${w}?mint=${mint}&w=3`)).status, 200);
});

const tr = (k, wallet, buy, usd, dt = k * 1000, price = 1) => ({ id: 'x' + k, t: T0 + dt, buy, usd, price, wallet, tx: 'tx' + k });

test('both sides: the wallets that bought and sold in one candle, and a piece\'s twin', () => {
  const res = inside([T0, 1, 1.2, 0.9, 1.1, 1000], H, [tr(1, 'A', true, 100), tr(2, 'A', false, 40), tr(3, 'B', true, 300), tr(4, 'C', false, 20), tr(5, 'C', true, 500)]);
  assert.deepEqual(bothSides(res).map(x => [x.a, x.usd]), [['C', 520], ['A', 140]]);
  const a = res.buys.find(b => b.a === 'A');
  assert.equal(twinOf(res, a), res.sells.find(b => b.a === 'A'));
  assert.equal(twinOf(res, res.buys.find(b => b.a === 'B')), null);
  assert.equal(a.labels.some(l => l.k === 'both'), true);
});

test('summary and pattern: facts, never a motive', () => {
  const t = [tr(1, 'A', true, 100, 0, 2), tr(2, 'A', true, 100, 60_000, 4), tr(3, 'A', false, 250, 38 * 60_000, 5)];
  const s = summary(t);
  assert.equal(s.bought, 200); assert.equal(s.sold, 250); assert.equal(s.net, 50);
  assert.ok(Math.abs(s.avgBuy - 200 / 75) < 1e-9);   // weighted by tokens: 50 + 25 bought for $200
  assert.equal(s.avgSell, 5);
  assert.equal(pattern(t), 'Bought $200, sold $250: first sell 38 min after the first buy. Took out $50 more than it put in.');
  assert.equal(pattern([tr(1, 'A', true, 10), tr(2, 'A', true, 5)]), 'Only bought: 2 buys, $15.');
  assert.equal(pattern([tr(1, 'A', false, 10)]), 'Only sold: 1 sell, $10.');
  assert.equal(pattern([tr(1, 'A', true, 10, 0), tr(2, 'A', false, 2, 400)]), 'Bought $10, sold $2: first sell in the same second as the first buy.');
  assert.equal(pattern([]), 'No trades in this range.');
  assert.equal(within(t, T0, T0 + 120_000).length, 2);
  assert.deepEqual([dur(5_000), dur(38 * 60_000), dur(5.5 * H), dur(30 * H), dur(80 * H)], ['5 s', '38 min', '5.5 h', '30 h', '3 d']);
});

test('marks: the candles a wallet traded, found by time, with what it did there', () => {
  const candles = [[T0, 1, 1, 1, 1, 1], [T0 + H, 1, 1, 1, 1, 1], [T0 + 3 * H, 1, 1, 1, 1, 1]];   // the hour with no trades is left out
  const m = marksOf([tr(1, 'A', true, 10, 60_000), tr(2, 'A', false, 4, 2 * 60_000), tr(3, 'A', true, 7, 2 * H + 5), tr(4, 'A', false, 3, 3 * H + 9)], candles, H, candleAt);
  assert.deepEqual([...m], [[0, { buy: 10, sell: 4 }], [2, { buy: 0, sell: 3 }]]);
});
