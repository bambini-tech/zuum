import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/index.mjs';
import { demo, demoTokens } from '../server/demo.mjs';
import { isCrawler, previewFor, withPreview, PLAIN } from '../server/preview.mjs';

let app, baseUrl;
before(async () => {
  app = createApp({ PORT: '0', DATA_DIR: './data-test', PUBLIC_ORIGIN: 'https://zuum.example' }, { log: () => {} });
  await new Promise(r => app.server.listen(0, r));
  baseUrl = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.server.close());
const page = async (p, ua = 'Mozilla/5.0 (Macintosh) Chrome/131') => (await fetch(baseUrl + p, { headers: { 'user-agent': ua } })).text();
const meta = (html, k) => (html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)">`)) || [])[1];
const MINT = demoTokens[0];

test('crawlers are told apart from people', () => {
  for (const ua of ['Twitterbot/1.0', 'TelegramBot (like TwitterBot)', 'Mozilla/5.0 (compatible; Discordbot/2.0)', 'facebookexternalhit/1.1', 'Slackbot-LinkExpanding 1.0']) assert.ok(isCrawler(ua), ua);
  for (const ua of ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', '']) assert.ok(!isCrawler(ua), ua);
});

test('every page carries the preview tags, with the public address', async () => {
  const h = await page('/');
  assert.equal(meta(h, 'og:image'), 'https://zuum.example/og.png');
  assert.equal(meta(h, 'twitter:card'), 'summary_large_image');
  assert.equal(meta(h, 'og:title'), PLAIN.title);
  assert.ok(!h.includes('<!--preview-->'));
  const png = await fetch(baseUrl + '/og.png');
  assert.equal(png.headers.get('content-type'), 'image/png');
});

test('a crawler gets the candle\'s finding; a person gets the page at once', async () => {
  const { candles } = await demo.ohlcv(MINT, '1h'), { trades } = await demo.trades(MINT);
  const c = candles.findLast(x => trades.some(t => t.t >= x[0] && t.t < x[0] + 3_600_000));
  const path = `/t/${MINT}?tf=1h&at=${c[0]}`;
  const bot = await page(path, 'Twitterbot/1.0');
  assert.match(meta(bot, 'og:title'), /· 1H candle · .* UTC ·/);
  assert.match(meta(bot, 'og:description'), /wallet|crowd|No /);
  assert.equal(meta(bot, 'og:url').replaceAll('&amp;', '&'), 'https://zuum.example' + path);
  const tok = await page(`/t/${MINT}`, 'Twitterbot/1.0');
  assert.match(meta(tok, 'og:title'), / on ZUUM$/);
  const human = await page(path);
  assert.equal(meta(human, 'og:title'), PLAIN.title);
});

test('token text is escaped and a slow source falls back', async () => {
  const evil = { token: async () => ({ symbol: '"><script>x</script>', name: 'A&B', price: 0.000123, ch24: 4.2 }) };
  const m = await previewFor(evil, '/t/' + MINT, '');
  const html = withPreview('<title>x</title><meta name="description" content="y"><!--preview-->', m, 'https://z', '/t/' + MINT);
  assert.ok(!/<script>/.test(html));
  assert.match(html, /\$0\.000123, \+4\.2% in 24 h/);
  const slow = { token: () => new Promise(() => {}) };
  assert.deepEqual(await previewFor(slow, '/t/' + MINT, '', { timeoutMs: 20 }), PLAIN);
  const broken = { token: async () => { throw new Error('down'); } };
  assert.deepEqual(await previewFor(broken, '/t/' + MINT, ''), PLAIN);
});
