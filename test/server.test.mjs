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

test('demo mode builds the candle city from the same reads', async () => {
  const r = await get('/api/city');
  assert.equal(r.status, 200);
  const c = await r.json();
  assert.equal(c.demo, true);
  assert.ok(c.towers.length > 20 && c.tokens.length > 0);
  assert.ok(c.towers.some(x => x.star && x.star.n > 0));
  assert.ok(c.src.pools > 0 && c.src.ohlcv > 0 && c.src.trades > 0);
  const mints = new Set(c.tokens.map(t => t.mint));
  assert.ok(c.towers.every(x => mints.has(x.mint) && x.t0 >= c.from && x.t0 < c.to));
});

test('the city build reports where it is, and nothing else under /api/city/', async () => {
  const r = await get('/api/city/progress');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { building: false });
  assert.equal((await get('/api/city/anything')).status, 404);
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
  assert.equal((await get(`/api/ohlcv/${demoTokens[0]}?tf=2m`)).status, 400);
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

test('a malformed address is Not found, and the server keeps serving', async () => {
  for (const p of ['/%E0%A4%A', '/%', '/js/%C0%AF', '/t/%ZZ', '/%00', '/api/%E0%A4%A']) {
    const r = await fetch(baseUrl + p, { signal: AbortSignal.timeout(3000) }); // the old code never answered
    assert.ok([400, 404].includes(r.status), `${p} -> ${r.status}`);
  }
  assert.equal((await get('/health')).status, 200);
  assert.equal((await get('/')).status, 200);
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

test('a candle reads in full, with validated inputs', async () => {
  const mint = demoTokens[0];
  const o = await (await get(`/api/ohlcv/${mint}?tf=1d`)).json();
  const c = o.candles[5];
  const d = await (await get(`/api/candle/${mint}?tf=1d&t=${c[0]}`)).json();
  assert.equal(d.complete, true);
  assert.ok(d.trades.length > 100);
  assert.ok(d.trades.every(x => x.t >= c[0] && x.t < c[0] + 86_400_000));
  assert.equal((await get(`/api/candle/${mint}?tf=2m&t=${c[0]}`)).status, 400);
  assert.equal((await get(`/api/candle/${mint}?tf=1h&t=${c[0] + 1}`)).status, 400);
  assert.equal((await get(`/api/candle/${mint}?tf=1h&t=${Date.now() + 3_600_000 - (Date.now() % 60_000)}`)).status, 400);
  assert.equal((await get(`/api/candle/${mint}?tf=1h&t=abc`)).status, 400);
});

test('live mode: a candle is read page after page with the cursor, then the big trades', async () => {
  const mint = demoTokens[0], t0 = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 5 * 3_600_000, seen = [];
  const row = (k, usd) => ({ id: 'r' + k, attributes: { block_timestamp: new Date(t0 + 1000 + k * 1000).toISOString(), volume_in_usd: String(usd), from_token_address: 'So11111111111111111111111111111111111111112', to_token_address: mint, tx_from_address: 'WaLLet111111111111111111111111111111111111a', price_to_in_usd: '1', tx_hash: 'h' + k } });
  const fake = async url => {
    const u = new URL(String(url)); seen.push(u);
    const big = u.searchParams.has('trade_volume_in_usd_greater_than'), page = Number(u.searchParams.get('cursor') || 0);
    const body = big ? { data: [row(900, 5000)], meta: { next_cursor: null } } : { data: [row(page * 2, 10), row(page * 2 + 1, 10)], meta: { next_cursor: String(page + 1) } };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const live = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test', CANDLE_PAGES: '3' }, { log: () => {}, fetchImpl: fake });
  await new Promise(r => live.server.listen(0, r));
  const d = await (await fetch(`http://127.0.0.1:${live.server.address().port}/api/candle/${mint}?tf=1h&t=${t0}`)).json();
  live.server.close();
  const range = seen.filter(u => u.pathname.endsWith('/trades/range'));
  assert.equal(range.length, 4);                       // three pages, then one read of the big trades
  assert.equal(range[0].searchParams.get('from'), new Date(t0).toISOString().slice(0, 16));
  assert.equal(range[0].searchParams.get('per_page'), '300');
  assert.equal(range[1].searchParams.get('cursor'), '1');
  assert.equal(d.complete, false);
  assert.equal(d.big, true);
  assert.equal(d.trades.length, 7);
  assert.equal(d.pages, 4);
  assert.ok(allowed(`/onchain/networks/solana/tokens/${mint}/trades/range`));
  assert.ok(allowed(`/onchain/networks/solana/pools/${mint}/trades/range`));
  assert.ok(!allowed(`/onchain/networks/solana/tokens/${mint}/trades/range/x`));
});

test('live mode: a wallet scan carries its holdings\x27 logos, from one tokens/multi read', async () => {
  const W = 'WaLLet111111111111111111111111111111111111a', M = demoTokens[0], seen = [];
  const fake = async url => {
    const u = new URL(String(url)); seen.push(u.pathname);
    let body = { data: [] };
    if (u.pathname.endsWith('/balances')) body = { data: { attributes: { total_value_usd: '10', balances: [{ network: 'solana', address: M, symbol: 'MOSS', name: 'Moss', value_usd: '10', price_usd: '1' }] } } };
    if (u.pathname.includes('/tokens/multi/')) body = { data: [{ attributes: { address: M, image_url: 'https://coin-images.coingecko.com/m.png' } }] };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const live = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test' }, { log: () => {}, fetchImpl: fake });
  await new Promise(r => live.server.listen(0, r));
  const w = await (await fetch(`http://127.0.0.1:${live.server.address().port}/api/wallet/${W}`)).json();
  live.server.close();
  assert.equal(w.holdings[0].logo, 'https://coin-images.coingecko.com/m.png');
  assert.equal(seen.filter(p => p.includes('/tokens/multi/')).length, 1);
});

test('live mode: Top reads the ranking, the mints once, and the on-chain side in one call', async () => {
  const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', seen = [];
  const fake = async url => {
    const u = new URL(String(url)); seen.push(u.pathname + u.search);
    let body = { data: [] };
    if (u.pathname.endsWith('/coins/markets')) body = [{ id: 'jupiter', symbol: 'jup', name: 'Jupiter', current_price: 0.5, market_cap: 1.5e9, market_cap_rank: 60 }];
    if (u.pathname.endsWith('/coins/list')) body = [{ id: 'jupiter', platforms: { solana: JUP } }];
    if (u.pathname.includes('/tokens/multi/')) body = { data: [{ attributes: { address: JUP, total_reserve_in_usd: '9000000' }, relationships: { top_pools: { data: [] } } }] };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const live = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test' }, { log: () => {}, fetchImpl: fake });
  await new Promise(r => live.server.listen(0, r));
  const u = `http://127.0.0.1:${live.server.address().port}/api/field?k=top`;
  const d = await (await fetch(u)).json();
  await fetch(u);
  live.server.close();
  assert.equal(d.items[0].mint, JUP);
  assert.equal(d.items[0].liq, 9e6);
  assert.equal(seen.filter(p => p.startsWith('/api/v3/coins/list')).length, 1);
  assert.ok(seen.some(p => p.startsWith('/api/v3/coins/markets') && p.includes('category=solana-ecosystem') && p.includes('order=market_cap_desc')));
  assert.equal(seen.filter(p => p.includes('/tokens/multi/')).length, 1);   // the second visit is served from the cache
});

test('demo: Top is ranked by market cap', async () => {
  const d = await (await get('/api/field?k=top')).json();
  assert.ok(d.items.length > 3);
  for (let k = 1; k < d.items.length; k++) assert.ok(d.items[k - 1].mcap >= d.items[k].mcap);
});
