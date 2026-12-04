import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, CSP } from '../server/index.mjs';
import { makeUpstream, allowed } from '../server/upstream.mjs';
import { DailyBudget } from '../server/limit.mjs';
import { demoTokens } from '../server/demo.mjs';

const KEY = 'CG-test' + 'x'.repeat(20); // secret-scan:allow (a fake key for the tests)
let app, baseUrl;
before(async () => {
  app = createApp({ PORT: '0', DATA_DIR: './data-test' }, { log: () => {} });   // no key: demo mode
  await new Promise(r => app.server.listen(0, r));
  baseUrl = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.server.close());

const get = (p, headers = {}) => fetch(baseUrl + p, { headers });

test('demo mode answers every endpoint in the live shapes', async () => {
  const f = await (await get('/api/field?k=trending')).json();
  assert.equal(f.demo, true);
  assert.ok(f.items.length > 0 && f.items[0].mint);
  const mint = demoTokens[0];
  const tok = await (await get('/api/token/' + mint)).json();
  assert.equal(tok.mint, mint);
  assert.ok('gtScore' in tok.safety);
  const o = await (await get(`/api/ohlcv/${mint}?tf=1h`)).json();
  assert.equal(o.candles.length, 200);
  const tr = await (await get('/api/trades/' + mint)).json();
  assert.ok(tr.trades.length > 50 && tr.trades[0].wallet);
  const w = await (await get('/api/wallet/' + tr.trades[0].wallet)).json();
  assert.ok(w.holdings.length > 0);
  const top = await (await get('/api/top/' + mint)).json();
  assert.ok(top.traders.length > 0);
});

test('every response carries the security headers', async () => {
  for (const p of ['/', '/api/status', '/nope']) {
    const r = await get(p);
    assert.equal(r.headers.get('content-security-policy'), CSP, p);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
  }
  assert.match(CSP, /script-src 'self'/);
  assert.doesNotMatch(CSP, /unsafe-(inline|eval)/);
});

test('inputs are validated', async () => {
  assert.equal((await get('/api/token/not-an-address')).status, 400);
  assert.equal((await get(`/api/ohlcv/${demoTokens[0]}?tf=1m`)).status, 400);
  assert.equal((await get('/api/field?k=everything')).status, 400);
  assert.equal((await get('/api/logo?u=https://evil.example/x.png')).status, 400);
  assert.equal((await get('/api/logo?u=http://coin-images.coingecko.com/x.png')).status, 400);
});

test('other websites cannot call the API', async () => {
  assert.equal((await get('/api/status', { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await get('/api/status', { 'sec-fetch-site': 'same-origin' })).status, 200);
});

test('static files: no path tricks, no dotfiles, deep links serve the page', async () => {
  assert.equal((await get('/../server/config.mjs')).status, 404);
  assert.equal((await get('/%2e%2e/package.json')).status, 404);
  assert.equal((await get('/.env')).status, 404);
  assert.equal((await get('/t/' + demoTokens[0])).status, 200);
  assert.equal((await fetch(baseUrl + '/', { method: 'POST' })).status, 405);
});

test('live upstream: key in the header only, allowlisted paths only, budget enforced', async () => {
  const seen = [];
  const fake = async (url, opts) => { seen.push({ url: String(url), headers: opts.headers }); return new Response('{"data":[]}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  const get2 = makeUpstream({ config: { base: 'https://pro-api.coingecko.com/api/v3', key: KEY, keyHeader: 'x-cg-pro-api-key' }, budget: new DailyBudget(2), fetchImpl: fake });
  await get2('/onchain/networks/solana/trending_pools', { include: 'base_token' });
  assert.equal(seen[0].headers['x-cg-pro-api-key'], KEY);
  assert.ok(!seen[0].url.includes(KEY));
  await assert.rejects(get2('/onchain/networks/eth/trending_pools'), e => e.code === 'route');
  await assert.rejects(get2('/coins/bitcoin'), e => e.code === 'route');
  await get2('/onchain/pools/megafilter');
  await assert.rejects(get2('/onchain/pools/megafilter'), e => e.code === 'budget');
  assert.ok(allowed('/onchain/wallets/' + demoTokens[0] + '/pnl'));
  assert.ok(!allowed('/onchain/wallets/' + demoTokens[0] + '/pnl/../../key'));
});

test('live mode: the key never appears in an API response', async () => {
  const fake = async () => new Response(JSON.stringify({ data: [{ id: 'x', attributes: { name: KEY } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  const live = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test' }, { log: () => {}, fetchImpl: fake });
  await new Promise(r => live.server.listen(0, r));
  const u = `http://127.0.0.1:${live.server.address().port}`;
  for (const p of ['/api/status', '/health', '/api/field?k=trending']) {
    const body = await (await fetch(u + p)).text();
    assert.ok(!body.includes(KEY), p);
  }
  live.server.close();
});
