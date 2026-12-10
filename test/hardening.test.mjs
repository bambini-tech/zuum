/* The audit's hardening (2026-12-10): limits that count the right thing, a
   cache that keeps what matters, a logo proxy that reads only logos, answers
   that say what really went wrong, and less to download. */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { Cache } from '../server/cache.mjs';
import { RateLimiter, CreditLedger, DailyBudget, ipBucket, visitorKey } from '../server/limit.mjs';
import { asVisitor, asShared, visitorOf } from '../server/spend.mjs';
import { makeUpstream } from '../server/upstream.mjs';
import { makeState } from '../server/state.mjs';
import { makeLive } from '../server/data.mjs';
import { loadConfig } from '../server/config.mjs';
import { createApp, encodingFor } from '../server/index.mjs';
import { withPreview } from '../server/preview.mjs';
import { topFromMarkets, isPegged } from '../server/parse.mjs';
import { demoTokens } from '../server/demo.mjs';

const KEY = 'CG-test' + 'h'.repeat(20); // secret-scan:allow (a fake key for the tests)
const MINT = demoTokens[0], OTHER = demoTokens[1];
const CG = { base: 'https://pro-api.coingecko.com/api/v3', key: KEY, keyHeader: 'x-cg-pro-api-key' };
const POOLS = '/onchain/networks/solana/trending_pools';
const ok = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
async function live(env, fetchImpl) {
  const app = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test', ...env }, { log: () => {}, fetchImpl });
  await new Promise(r => app.server.listen(0, r));
  return { app, url: `http://127.0.0.1:${app.server.address().port}`, close: () => app.server.close() };
}
/* the raw bytes, as a browser receives them (fetch would decompress) */
const raw = (url, headers = {}, method = 'GET') => new Promise((done, no) => {
  const req = request(url, { method, headers }, res => {
    const parts = [];
    res.on('data', c => parts.push(c));
    res.on('end', () => done({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
  });
  req.on('error', no);
  req.end();
});

let demo;
before(async () => {
  demo = createApp({ PORT: '0', DATA_DIR: './data-test' }, { log: () => {} });   // no key: demo data
  await new Promise(r => demo.server.listen(0, r));
  demo.url = `http://127.0.0.1:${demo.server.address().port}`;
});
after(() => demo.server.close());

test('a visitor is an IPv4 address or an IPv6 /64', () => {
  assert.equal(ipBucket('203.0.113.9'), '203.0.113.9');
  assert.equal(ipBucket('::ffff:203.0.113.9'), '203.0.113.9');
  assert.equal(ipBucket('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
  assert.equal(ipBucket('2001:0db8:0001:0002::1'), '2001:db8:1:2::/64');
  assert.equal(ipBucket('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(ipBucket('FE80::1%eth0'), 'fe80:0:0:0::/64');
  // a home or a phone picks any address in its /64: still one visitor
  assert.equal(visitorKey('2001:db8:1:2::1'), visitorKey('2001:db8:1:2:ffff::9'));
  assert.notEqual(visitorKey('2001:db8:1:2::1'), visitorKey('2001:db8:1:3::1'));
});

test('the rate limiter stays bounded under a flood of new visitors, and the next visitor still gets in', () => {
  let now = 0;
  const r = new RateLimiter(60_000, () => now, 3);
  for (const k of ['a', 'b', 'c']) assert.ok(r.hit('all:' + k, 2));
  assert.ok(r.hit('all:a', 2));
  assert.equal(r.hit('all:a', 2), false);                             // a is over its limit
  for (let k = 0; k < 50; k++) assert.ok(r.hit('all:flood' + k, 2));  // a flood of new keys: each one still answered
  assert.equal(r.windows.size, 3);                                    // and the map never grows past its cap
  assert.ok(r.hit('all:next', 2));                                    // the next real visitor is not locked out
  now += 30_000;
  assert.ok(r.hit('all:next', 2));
  assert.equal(r.hit('all:next', 2), false);                          // a known visitor keeps their own count
  now += 30_000;
  assert.ok(r.hit('all:next', 2));                                    // a new window
});

test("a visitor's credit share: an hour and a day, then the next ones", () => {
  let now = Date.parse('2026-12-10T10:00:00Z');
  const l = new CreditLedger({ perHour: 2, perDay: 3, now: () => now });
  assert.ok(l.take('a')); assert.ok(l.take('a'));
  assert.equal(l.take('a'), false);                // the hour is spent
  assert.ok(l.take('b'));                          // someone else has their own
  now += 3_600_000;
  assert.ok(l.take('a'));
  assert.equal(l.take('a'), false);                // the day is spent
  now = Date.parse('2026-12-11T00:00:01Z');
  assert.ok(l.take('a'));
  const m = new CreditLedger({ perHour: 1, perDay: 10, maxKeys: 2, now: () => now });
  assert.ok(m.take('x')); assert.ok(m.take('y'));
  for (let k = 0; k < 20; k++) assert.ok(m.take('new' + k));   // past the cap the first one in makes room
  assert.equal(m.spent.size, 2);
  assert.equal(m.take('new19'), false);            // a known key keeps its own count
});

test('the daily budget keeps its last share for the shared work, and survives a restart', () => {
  const now = () => Date.parse('2026-12-10T10:00:00Z');
  const b = new DailyBudget(10, now, 2);
  for (let k = 0; k < 8; k++) assert.ok(b.take(false));
  assert.equal(b.take(false), false);              // a visitor's read stops two short of the cap
  assert.ok(b.take(true)); assert.ok(b.take(true));
  assert.equal(b.take(true), false);
  const saved = JSON.parse(JSON.stringify(b));
  assert.deepEqual(saved, { day: '2026-12-10', used: 10 });
  const again = new DailyBudget(10, now, 2);
  again.restore(saved);
  assert.equal(again.left, 0);
  const next = new DailyBudget(10, now, 2);
  next.restore({ day: '2026-12-09', used: 5 });    // yesterday's count is not today's
  next.restore(null); next.restore({ day: '2026-12-10', used: 'x' }); next.restore({ day: '2026-12-10', used: -1 });
  assert.equal(next.left, 10);
  next.restore({ day: '2026-12-10', used: 99 });
  assert.equal(next.left, 0);                      // never past the cap
});

test('cache: what was read last stays, and the size is capped in bytes too', () => {
  const c = new Cache(2, () => 0);
  c.set('a', 1, 100); c.set('b', 2, 100);
  c.get('a');                                      // read just now: last to go
  c.set('c', 3, 100);
  assert.equal(c.get('b'), undefined);
  assert.equal(c.get('a'), 1);
  const s = new Cache(100, () => 0, { maxBytes: 10, sizeOf: v => v.length });
  s.set('x', 'aaaa', 100); s.set('y', 'bbbb', 100); s.set('z', 'cccc', 100);
  assert.equal(s.get('x'), undefined);
  assert.equal(s.bytes, 8);
  s.set('big', 'b'.repeat(50), 100);               // one answer bigger than the cap stands alone
  assert.equal(s.size, 1);
  assert.equal(s.bytes, 50);
});

test('cache: a failure is remembered for a while, a limit never', async () => {
  let now = 0, calls = 0;
  const c = new Cache(10, () => now);
  const gone = async () => { calls += 1; throw Object.assign(new Error('nope'), { status: 404 }); };
  await assert.rejects(c.wrap('t', 1000, gone));
  await assert.rejects(c.wrap('t', 1000, gone));
  assert.equal(calls, 1);                          // "not found" is not asked again at once
  now += 10 * 60_000;
  await assert.rejects(c.wrap('t', 1000, gone));
  assert.equal(calls, 2);
  const down = async () => { calls += 1; throw Object.assign(new Error('down'), { upstream: true }); };
  await assert.rejects(c.wrap('d', 1000, down));
  await assert.rejects(c.wrap('d', 1000, down));
  assert.equal(calls, 3);                          // an outage is not hammered
  now += 30_000;
  await assert.rejects(c.wrap('d', 1000, down));
  assert.equal(calls, 4);
  const spent = async () => { calls += 1; throw Object.assign(new Error('spent'), { code: 'visitor' }); };
  await assert.rejects(c.wrap('v', 1000, spent));
  await assert.rejects(c.wrap('v', 1000, spent));
  assert.equal(calls, 6);                          // one visitor's spent share says nothing about the key
  await c.wrap('p', v => (v.partial ? 10 : 1000), async () => ({ partial: true }));
  now += 11;
  assert.equal(c.get('p'), undefined);             // a partial answer is kept shorter
});

test("cache: someone else's spent share does not fail the visitors who joined their call", async () => {
  const c = new Cache();
  let refuse;
  const first = c.wrap('k', 1000, () => new Promise((_, no) => { refuse = () => no(Object.assign(new Error('spent'), { code: 'visitor' })); }));
  const second = c.wrap('k', 1000, async () => 'mine');
  refuse();
  await assert.rejects(first, e => e.code === 'visitor');
  assert.equal(await second, 'mine');
});

test("a visitor's reads are charged to that visitor, across awaits; shared work to nobody; no redirect is followed", async () => {
  const fake = async (url, opts) => { assert.equal(opts.redirect, 'error'); await new Promise(r => setTimeout(r, 2)); return ok({ data: [] }); };
  const ledger = new CreditLedger({ perHour: 2, perDay: 5 }), budget = new DailyBudget(100);
  for (let k = 0; k < 50; k++) budget.take();      // a busy day: shares bind
  const get = makeUpstream({ config: CG, budget, ledger, fetchImpl: fake });
  // one request that reads, waits, reads again, waits and tries a third: all of it is v1's
  await assert.rejects(asVisitor('v1', async () => {
    await get(POOLS);
    await new Promise(r => setTimeout(r, 5));
    await Promise.resolve().then(() => get(POOLS));
    await new Promise(r => setImmediate(r));
    return get(POOLS);
  }), e => e.code === 'visitor');
  await asVisitor('v2', () => get(POOLS));
  await asVisitor('v1', () => asShared(() => get(POOLS)));   // the city or the lists, inside v1's request
  assert.equal(visitorOf(), null);
  assert.equal(budget.left, 46);
});

test("a share binds only on a busy day: on a quiet one, people behind one address never stop each other", async () => {
  const now = () => Date.parse('2026-12-10T10:00:00Z');
  const ledger = new CreditLedger({ perHour: 2, perDay: 3, now }), budget = new DailyBudget(20, now, 2);
  const get = makeUpstream({ config: CG, budget, ledger, fetchImpl: async () => ok({ data: [] }) });
  for (let k = 0; k < 8; k++) await asVisitor('office', () => get(POOLS));   // well past the share of 2
  assert.equal(budget.tight, false);               // 8 of the visitors' 18: not yet half
  await asVisitor('office', () => get(POOLS));
  assert.equal(budget.tight, true);                // 9 of 18: from here each address keeps to its share
  await assert.rejects(asVisitor('office', () => get(POOLS)), e => e.code === 'visitor');
  await asVisitor('someone-else', () => get(POOLS));
  await asShared(() => get(POOLS));
  assert.equal(budget.left, 9);
});

test('CoinGecko not answering is told apart from a bug of ours', async () => {
  const fails = [
    async () => { throw new TypeError('fetch failed'); },
    async () => { throw new DOMException('timed out', 'TimeoutError'); },
    async () => new Response('<html>', { status: 200 }),
  ];
  for (const fetchImpl of fails) {
    const get = makeUpstream({ config: CG, budget: new DailyBudget(9), fetchImpl });
    await assert.rejects(get(POOLS), e => e.upstream === true && !String(e.message).includes(KEY));
  }
});

test('on a busy day one visitor cannot spend more than their share; what is cached and the lists still load', async () => {
  const s = await live({ VISITOR_CREDITS_HOUR: '2', DAILY_CREDIT_CAP: '40' }, async url => (new URL(String(url)).pathname.endsWith('/trending_pools')
    ? ok({ data: [] }) : ok({ data: { attributes: { symbol: 'ABC', price_usd: '1' } } })));
  try {
    for (let k = 0; k < 18; k++) s.app.budget.take();                      // the day is half spent
    assert.equal((await fetch(`${s.url}/api/token/${MINT}`)).status, 200);   // two reads: the token and its info
    const r = await fetch(`${s.url}/api/token/${OTHER}`);
    assert.equal(r.status, 429);
    assert.match((await r.json()).error, /a lot of fresh data/);
    assert.equal((await fetch(`${s.url}/api/token/${MINT}`)).status, 200);   // a cached answer costs nothing
    assert.equal((await fetch(`${s.url}/api/field?k=trending`)).status, 200); // the lists are everyone's
  } finally { s.close(); }
});

test('the logo proxy reads only logos: one read for everyone, nothing too big, nothing else', async () => {
  const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), seen = [];
  const fake = async url => {
    const u = new URL(String(url));
    seen.push(u.href);
    if (u.pathname === '/big.png') return new Response('x', { headers: { 'content-type': 'image/png', 'content-length': '300000' } });
    if (u.pathname === '/endless.png') return new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(65_536)); } }), { headers: { 'content-type': 'image/png' } });
    if (u.pathname === '/page.png') return new Response('<html>', { headers: { 'content-type': 'text/html' } });
    if (u.pathname === '/gone.png') return new Response('', { status: 404 });
    if (u.pathname === '/v.svg') return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'content-type': 'image/svg+xml; charset=utf-8' } });
    await new Promise(r => setTimeout(r, 30));
    return new Response(PNG, { headers: { 'content-type': 'image/png' } });
  };
  const s = await live({}, fake);
  const logo = u => fetch(s.url + '/api/logo?u=' + encodeURIComponent(u));
  const H = 'https://coin-images.coingecko.com';
  const [a, b] = await Promise.all([logo(H + '/x.png#one'), logo(H + '/x.png#two')]);
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal(seen.filter(x => x === H + '/x.png').length, 1);        // one read; a fragment is no new logo
  assert.equal(a.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await a.arrayBuffer()), PNG);
  for (const bad of [H + ':444/x.png', 'https://user:pw@coin-images.coingecko.com/x.png', 'http://coin-images.coingecko.com/x.png', H + '/' + 'a'.repeat(600) + '.png']) {
    assert.equal((await logo(bad)).status, 400, bad);
  }
  assert.equal((await logo(H + '/big.png')).status, 404);       // said to be too big: never read
  assert.equal((await logo(H + '/endless.png')).status, 404);   // streamed past the limit: cut off
  assert.equal((await logo(H + '/page.png')).status, 404);      // not an image
  assert.equal((await logo(H + '/gone.png')).status, 404);
  assert.equal((await logo(H + '/gone.png')).status, 404);
  assert.equal(seen.filter(x => x.endsWith('/gone.png')).length, 1); // a missing logo is not asked for again at once
  const svg = await logo(H + '/v.svg');
  assert.equal(svg.headers.get('content-type'), 'image/svg+xml');
  assert.match(svg.headers.get('content-security-policy'), /sandbox/);
  s.close();
});

test("only ZUUM's endpoints, in their own shapes, and candle times on their timeframe's grid", async () => {
  const get = p => fetch(demo.url + p);
  for (const p of ['/api/field/x?k=top', `/api/token/${MINT}/x`, '/api/nope', '/api/status/x', '/api/search/x?q=ab']) {
    assert.equal((await get(p)).status, 404, p);
  }
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3_600_000;
  assert.equal((await get(`/api/candle/${MINT}?tf=1h&t=${hour + 60_000}`)).status, 400);     // on a minute, not an hour
  assert.equal((await get(`/api/candle/${MINT}?tf=4h&t=${hour - (hour % 14_400_000) + 3_600_000}`)).status, 400);
  const day = await (await get(`/api/ohlcv/${MINT}?tf=1d`)).json();
  assert.ok(day.candles.every(c => c[0] % 86_400_000 === 0));   // the demo's days start at midnight UTC, as CoinGecko's do (checked live, 2026-12-10: 1m to 1d all on the grid)
  const four = await (await get(`/api/ohlcv/${MINT}?tf=4h`)).json();
  const t = four.candles[four.candles.length - 2][0];
  assert.equal((await get(`/api/candle/${MINT}?tf=4h&t=${t}`)).status, 200);            // a candle on the grid opens
});

test('Top traders: both reads refused is an outage, one refused is a partial list kept briefly', async () => {
  let refuse = 'both';
  const s = await live({}, async url => {
    const p = new URL(String(url)).pathname, which = p.endsWith('/top_traders') ? 'traders' : p.endsWith('/top_holders') ? 'holders' : '';
    return refuse === 'both' || refuse === which ? new Response('{}', { status: 500 }) : ok({ data: { attributes: { traders: [], holders: [] } } });
  });
  assert.equal((await fetch(`${s.url}/api/top/${MINT}`)).status, 502);     // never an empty list kept for 15 minutes
  refuse = 'holders';
  const d = await (await fetch(`${s.url}/api/top/${OTHER}`)).json();
  assert.equal(d.partial, true);
  s.close();
});

test('search by address: "not found" is no result, an outage is said as one', async () => {
  let status = 404;
  const s = await live({}, async () => new Response('{}', { status }));
  const a = await fetch(`${s.url}/api/search?q=${MINT}`);
  assert.equal(a.status, 200);
  assert.deepEqual((await a.json()).items, []);
  status = 500;
  assert.equal((await fetch(`${s.url}/api/search?q=${OTHER}`)).status, 502);
  s.close();
});

test('answers and files are compressed for the browsers that take it, and an unchanged file is a 304', async () => {
  assert.equal(encodingFor('gzip, deflate, br'), 'br');
  assert.equal(encodingFor('gzip'), 'gzip');
  assert.equal(encodingFor('br;q=0, gzip;q=0.5'), 'gzip');
  assert.equal(encodingFor('identity'), null);
  assert.equal(encodingFor(undefined), null);
  const city = u => JSON.parse(u).towers.length > 0;
  const br = await raw(demo.url + '/api/city', { 'accept-encoding': 'gzip, br' });
  assert.equal(br.headers['content-encoding'], 'br');
  assert.match(br.headers.vary, /Accept-Encoding/);
  assert.ok(city(brotliDecompressSync(br.body)));
  const gz = await raw(demo.url + '/api/city', { 'accept-encoding': 'gzip' });
  assert.equal(gz.headers['content-encoding'], 'gzip');
  assert.ok(city(gunzipSync(gz.body)));
  const plain = await raw(demo.url + '/api/city');
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.ok(city(plain.body));
  assert.equal((await raw(demo.url + '/api/status', { 'accept-encoding': 'br' })).headers['content-encoding'], undefined);   // too small to bother
  const js = await raw(demo.url + '/js/main.js', { 'accept-encoding': 'br' });
  assert.equal(js.status, 200);
  assert.equal(js.headers['content-encoding'], 'br');
  assert.ok(js.headers.etag);
  assert.ok(brotliDecompressSync(js.body).length > js.body.length * 2);
  const again = await raw(demo.url + '/js/main.js', { 'accept-encoding': 'br', 'if-none-match': js.headers.etag });
  assert.equal(again.status, 304);
  assert.equal(again.body.length, 0);
  const head = await raw(demo.url + '/css/zuum.css', {}, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body.length, 0);
  assert.ok(Number(head.headers['content-length']) > 1000);
  const home = await raw(demo.url + '/', { 'accept-encoding': 'br' });
  assert.equal(home.headers['content-encoding'], 'br');
  assert.equal((await raw(demo.url + '/', { 'if-none-match': home.headers.etag })).status, 304);
  const deep = await raw(`${demo.url}/t/${MINT}`);
  assert.match(deep.headers.vary, /User-Agent/);   // a crawler reads a token page differently
  const robots = await raw(demo.url + '/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.body.toString(), /Disallow: \/api\//);
});

test('a token name with $ in it is text in the preview, never a replacement pattern', () => {
  const html = '<head><title>ZUUM</title><meta name="description" content="x"><!--preview--></head><body></body>';
  for (const t of ["Mr $'s coin", 'Pay $`now', '$$ BONK', '$& more']) {
    const out = withPreview(html, { title: t, description: t }, 'https://zuum.example', '/');
    assert.equal(out.match(/<title>/g).length, 1, t);
    assert.ok(out.includes(`<title>${t.replace(/&/g, '&amp;').replace(/'/g, '&#39;')}</title>`), t);
    assert.ok(out.endsWith('</head><body></body>'), t);
  }
});

test('Top leaves out tokens whose price barely moves: funds, pegged and staked dollars', () => {
  const mints = new Map([['fund', 'MintFund'], ['meme', 'MintMeme'], ['gold', 'MintGold'], ['fresh', 'MintFresh']]);
  const items = topFromMarkets([
    { id: 'fund', symbol: 'ousg', current_price: 110, price_change_percentage_24h_in_currency: 0.01, price_change_percentage_1h_in_currency: 0 },
    { id: 'meme', symbol: 'bonk', current_price: 0.00002, price_change_percentage_24h_in_currency: 0.2, price_change_percentage_1h_in_currency: 0.9 },
    { id: 'gold', symbol: 'paxg', current_price: 4000, price_change_percentage_24h: 0.1 },
    { id: 'fresh', symbol: 'new', current_price: 1 },
  ], mints);
  assert.deepEqual(items.map(i => i.symbol), ['BONK', 'NEW']);   // a quiet day but a moving hour stays; no change known stays
  assert.equal(isPegged({ price_change_percentage_24h_in_currency: -3 }), false);
});

/* makeLive on a fake CoinGecko: `answer(path)` returns a body, or throws */
function liveOn(answer, now = () => Date.now()) {
  const calls = [], cache = new Cache(100, now);
  const get = async (path, q) => { calls.push(path); return answer(path, q); };
  return { api: makeLive({ get, cache, config: loadConfig({ COINGECKO_API_KEY: KEY }), recorder: null }), cache, calls };
}
const refused = () => Object.assign(new Error('visitor credit share reached'), { code: 'visitor' });
const gone = () => Object.assign(new Error('upstream 404'), { status: 404 });
const down = () => Object.assign(new Error('upstream 500'), { status: 500 });

test('a candle read short is kept a minute, never six hours as if it were whole', async () => {
  let now = Date.parse('2026-12-10T12:00:00Z'), big = 'refuse';
  const t0 = Date.parse('2026-12-10T09:00:00Z');
  const page = k => ({ data: Array.from({ length: 2 }, (_, i) => ({ id: `${k}-${i}`, attributes: { block_timestamp: new Date(t0 + 1000 * (k * 2 + i)).toISOString(), kind: 'buy', volume_in_usd: '10', tx_from_address: 'W' + k, tx_hash: `h${k}${i}`, price_to_in_usd: '1' } })), meta: { next_cursor: 'c' + k } });
  const { api } = liveOn((path, q) => {
    if (q?.trade_volume_in_usd_greater_than) { if (big === 'refuse') throw refused(); if (big === 'fail') throw down(); return { data: [] }; }
    return page(q?.cursor ? Number(q.cursor.slice(1)) + 1 : 0);
  }, () => now);
  const a = await api.candle(MINT, '1h', t0);
  assert.equal(a.partial, true);                   // the big-trade read was refused: this answer is short
  assert.equal(a.complete, false);
  now += 61_000; big = 'ok';
  const b = await api.candle(MINT, '1h', t0);
  assert.equal(b.partial, undefined);              // read again a minute later, whole this time
  assert.equal(b.big, true);
  now += 3 * 3_600_000;
  assert.equal(await api.candle(MINT, '1h', t0), b);   // and that one is kept
  // a refused first read is the visitor's limit, said as such: no fallback read, nothing kept
  const { api: api2, calls } = liveOn(() => { throw refused(); });
  await assert.rejects(api2.candle(MINT, '1h', t0), e => e.code === 'visitor');
  assert.equal(calls.length, 1);
});

test("a token without its safety facts is kept half a minute; one that has none is kept as usual", async () => {
  let now = Date.parse('2026-12-10T12:00:00Z'), info = 'fail';
  const { api } = liveOn(path => {
    if (path.endsWith('/info')) { if (info === 'fail') throw down(); if (info === 'none') throw gone(); return { data: { attributes: { gt_score: 80 } } }; }
    return { data: { attributes: { address: MINT, symbol: 'ABC', name: 'Abc', price_usd: '1' } } };
  }, () => now);
  assert.equal((await api.token(MINT)).partial, true);
  now += 31_000; info = 'ok';
  assert.equal((await api.token(MINT)).partial, undefined);
  info = 'none';
  assert.equal((await api.token(OTHER)).partial, undefined);   // CoinGecko has no facts for it: nothing short about that
});

test('a wallet whose reads were refused is not "not found", and nothing about it is held', async () => {
  let mode = 'refuse';
  const { api } = liveOn(path => {
    if (path.endsWith('/balances')) throw gone();
    if (mode === 'refuse') throw refused();
    return { data: [] };
  });
  await assert.rejects(api.wallet(OTHER), e => e.code === 'visitor');
  mode = 'ok';
  const w = await api.wallet(OTHER);               // asked again at once: answered, the refusal was not remembered
  assert.equal(w.partial, true);
  const all404 = liveOn(() => { throw gone(); });
  await assert.rejects(all404.api.wallet(OTHER), e => e.status === 404);   // three times "not found" is not found
});

test('a city that cannot stand because the day is spent says so (503), and a bug of ours is a 500', async () => {
  const s = await live({ DAILY_CREDIT_CAP: '0' }, async () => ok({ data: [] }));
  try {
    const r = await fetch(`${s.url}/api/city`);
    assert.equal(r.status, 503);                   // not "CoinGecko did not answer"
  } finally { s.close(); }
  const logs = [];
  const bug = createApp({ PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: './data-test' }, {
    log: m => logs.push(m),
    // an answer ZUUM's own code trips over: every property read throws
    fetchImpl: async () => { const r = ok({}); r.json = async () => new Proxy({}, { get(_, k) { if (k === 'then') return undefined; throw new TypeError('boom'); } }); return r; },
  });
  await new Promise(r => bug.server.listen(0, r));
  try {
    const r = await fetch(`http://127.0.0.1:${bug.server.address().port}/api/token/${MINT}`);
    assert.equal(r.status, 500);
    assert.match((await r.json()).error, /on ZUUM's side/);
    assert.match(logs.join('\n'), /error: .*TypeError: boom/);
  } finally { bug.server.close(); }
});

test('state: saves that overlap never leave a broken file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'zuum-race-'));
  const s = makeState(dir);
  const big = k => ({ day: '2026-12-10', used: k, pad: 'x'.repeat(20_000 + k) });
  await Promise.all(Array.from({ length: 40 }, (_, k) => s.save('budget.json', big(k))));
  const back = await s.load('budget.json');
  assert.ok(back && back.day === '2026-12-10' && back.pad.length === 20_000 + back.used);
  const { readdir } = await import('node:fs/promises');
  assert.deepEqual((await readdir(dir)).filter(f => f.endsWith('.tmp')), []);   // no temporary file left behind
  await rm(dir, { recursive: true, force: true });
});

test('state: written whole, read back, and a failure only logs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'zuum-state-')), logs = [];
  const s = makeState(dir, m => logs.push(m));
  assert.equal(await s.load('none.json'), null);
  await s.save('a.json', { x: 1 });
  assert.deepEqual(await s.load('a.json'), { x: 1 });
  await makeState(join(dir, 'a.json', 'sub'), m => logs.push(m)).save('b.json', { y: 2 });   // a file where a folder should be
  assert.match(logs.join(), /state: b\.json not saved/);
  await rm(dir, { recursive: true, force: true });
});

test("the day's credit count survives a restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), 'zuum-budget-'));
  const env = { PORT: '0', COINGECKO_API_KEY: KEY, DATA_DIR: dir, PERSIST_STATE: '1' };
  const one = createApp(env, { log: () => {}, fetchImpl: async () => ok({ data: [] }) });
  one.budget.take(); one.budget.take(); one.budget.take();
  await one.persist();
  const two = createApp(env, { log: () => {}, fetchImpl: async () => ok({ data: [] }) });
  await new Promise(r => setTimeout(r, 50));
  assert.equal(two.budget.cap - two.budget.left, 3);
  await rm(dir, { recursive: true, force: true });
});

test('after a restart the last city stands at once while the next one builds; an old one does not', async () => {
  const down = async () => { throw Object.assign(new Error('down'), { upstream: true }); };
  const city = { towers: [{ mint: MINT }], tokens: [], at: Date.now() - 60_000, from: 0, to: 1 };
  const make = c => makeLive({ get: down, cache: new Cache(), config: loadConfig({ COINGECKO_API_KEY: KEY }), recorder: null, state: { load: async () => c, save: async () => {} } });
  assert.deepEqual(await make(city).city(), city);
  await assert.rejects(make({ ...city, at: Date.now() - 7 * 3_600_000 }).city());   // older than six hours: it would only mislead
});
