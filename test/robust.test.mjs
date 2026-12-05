/* What live CoinGecko answers can look like on a bad day: empty, null,
   odd types, rate limits, errors, broken JSON. None of it may crash a
   parser or the server, and every endpoint answers with a clean status. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../server/parse.mjs';
import { createApp } from '../server/index.mjs';

const KEY = 'CG-test' + 'r'.repeat(20); // secret-scan:allow (a fake key for the tests)
const MINT = '5qSrudQnfEXkg99JLHjaNxnvWMgGzitn5Bj7khL3MxwC', WALLET = '7xKpAbcdefghijkLmnopqrstuvwxyz3fQa1234';
const ODD = [null, undefined, {}, [], 'x', 0, { data: null }, { data: [] }, { data: [null] }, { data: {} }, { data: 'x' },
  { data: { attributes: null } }, { data: [{ attributes: null }] }, { data: [{ attributes: {}, relationships: null }] },
  { data: { attributes: { ohlcv_list: [null, [1], ['a', 'b'], 'x'] } } }, { included: null }, { included: 'x' },
  { data: { attributes: { traders: [null, {}], holders: 'x', balances: null, token_stats: {} } } },
  { data: [{ type: 'trade', attributes: { block_timestamp: 'bad', volume_in_usd: 'x' } }] }];

test('no parser throws on an odd answer', () => {
  for (const a of ODD) {
    assert.ok(Array.isArray(P.fieldFromPools(a)));
    assert.ok(P.logosFromMulti(a) instanceof Map);
    assert.equal(typeof P.tokenSummary(a, a), 'object');
    assert.ok(Array.isArray(P.candles(a)));
    assert.ok(Array.isArray(P.tradesFrom(a, MINT)));
    assert.ok(Array.isArray(P.mergeTrades(a, [null], undefined)));
    assert.equal(typeof P.topLists(a, a), 'object');
    assert.equal(typeof P.walletSummary(WALLET, a, a, a), 'object');
  }
});

test('every endpoint answers cleanly whatever CoinGecko sends', async () => {
  const answers = [
    () => new Response('not json', { status: 200 }),
    () => new Response('{}', { status: 200 }),
    () => new Response('{"data":null}', { status: 200 }),
    () => new Response('{"errors":[{"status":"429"}]}', { status: 429 }),
    () => new Response('{"error":"boom"}', { status: 500 }),
    () => new Response('{"error":"nope"}', { status: 404 }),
    () => { throw new TypeError('fetch failed'); },
  ];
  for (const [k, make] of answers.entries()) {
    const app = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test' }, { log: () => {}, fetchImpl: async () => make() });
    await new Promise(r => app.server.listen(0, r));
    const u = `http://127.0.0.1:${app.server.address().port}`;
    for (const p of ['/api/field?k=trending', '/api/field?k=gainers', '/api/search?q=bonk', `/api/token/${MINT}`, `/api/ohlcv/${MINT}?tf=4h`,
      `/api/trades/${MINT}`, `/api/top/${MINT}`, `/api/wallet/${WALLET}`, `/api/candle/${MINT}?tf=1h&t=${Math.floor(Date.now() / 3_600_000) * 3_600_000 - 7_200_000}`]) {
      const r = await fetch(u + p), body = await r.text();
      assert.ok([200, 404, 502, 503].includes(r.status), `answer ${k} ${p}: ${r.status}`);
      const j = JSON.parse(body);
      if (r.status !== 200) assert.equal(typeof j.error, 'string', `answer ${k} ${p}`);
      assert.ok(!body.includes(KEY));
    }
    app.server.close();
  }
});

test('an empty token answer is "not found", and a found token keeps its address', async () => {
  for (const [body, want] of [['{"data":null}', 404], [JSON.stringify({ data: { attributes: { symbol: 'ABC', price_usd: '1.5' } } }), 200]]) {
    const app = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test' }, { log: () => {}, fetchImpl: async () => new Response(body, { status: 200 }) });
    await new Promise(r => app.server.listen(0, r));
    const r = await fetch(`http://127.0.0.1:${app.server.address().port}/api/token/${MINT}`);
    assert.equal(r.status, want);
    if (want === 200) assert.equal((await r.json()).mint, MINT);
    app.server.close();
  }
});
