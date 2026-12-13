/* ZUUM's server: the page, and ZUUM's own small API in front of CoinGecko.

   Security, in order of what a stranger would try:
   - the key never leaves this process (upstream.mjs), and a call that
     carries it never follows a redirect;
   - only ZUUM's endpoints exist, with validated inputs; there is no proxy
     a visitor can point anywhere;
   - per-visitor rate limits, a per-visitor share of the credits (an hour and
     a day) and a daily credit cap, so nobody can spend the month's credits
     through us; an IPv6 visitor counts as its /64 (limit.mjs);
   - API calls from other websites are refused (Sec-Fetch-Site);
   - a strict content security policy: the page runs only its own scripts and
     styles and talks only to this server; token logos come through /api/logo
     from CoinGecko's image hosts only, so the page loads nothing from outside;
   - static files only from public/, no dotfiles, no path tricks;
   - one request can fail, the server never does. */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, gzip, constants as Z } from 'node:zlib';
import { loadConfig } from './config.mjs';
import { Cache } from './cache.mjs';
import { RateLimiter, CreditLedger, DailyBudget, visitorKey } from './limit.mjs';
import { asVisitor } from './spend.mjs';
import { makeState } from './state.mjs';
import { makeUpstream } from './upstream.mjs';
import { makeLive, TFS, TFMS } from './data.mjs';
import { demo } from './demo.mjs';
import { Recorder } from './recorder.mjs';
import { B58 } from './parse.mjs';
import { isCrawler, previewFor, withPreview, PLAIN } from './preview.mjs';
import { wantedCandle, candlePath } from '../public/lib/link.js';

const ROOT = resolve(fileURLToPath(new URL('../public/', import.meta.url)));
const VERSION = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const LOGO_HOSTS = new Set(['coin-images.coingecko.com', 'assets.coingecko.com', 'assets.geckoterminal.com']);
const LOGO_TYPES = { 'image/png': 'image/png', 'image/jpeg': 'image/jpeg', 'image/jpg': 'image/jpeg', 'image/webp': 'image/webp', 'image/gif': 'image/gif', 'image/svg+xml': 'image/svg+xml' };
const LOGO_MAX = 262_144;   // a token logo is never bigger; a bigger answer is cut off, not read

export const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:",
  "connect-src 'self'", "font-src 'self'", "worker-src 'self'", "object-src 'none'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

/* Compression: brotli where the browser takes it, else gzip, for text of a
   kilobyte or more. Static files are compressed once, at the best setting;
   answers on the fly, at a fast one. */
const brotli = promisify(brotliCompress), gzipped = promisify(gzip);
const COMPRESSIBLE = /^(?:text\/|application\/json|image\/svg\+xml)/;
export function encodingFor(accept) {
  const ok = new Set();
  for (const part of String(accept || '').toLowerCase().split(',')) {
    const [name, ...params] = part.split(';').map(s => s.trim());
    const q = params.map(p => /^q=([\d.]+)$/.exec(p)).find(Boolean);
    if (name && (!q || Number(q[1]) > 0)) ok.add(name);
  }
  return ok.has('br') ? 'br' : ok.has('gzip') ? 'gzip' : null;
}
const squeeze = (buf, enc, quality) => (enc === 'br'
  ? brotli(buf, { params: { [Z.BROTLI_PARAM_QUALITY]: quality, [Z.BROTLI_PARAM_SIZE_HINT]: buf.length } })
  : gzipped(buf, { level: 6 }));
/* a weak tag: the same bytes, whichever encoding carries them */
const etagOf = buf => `W/"${createHash('sha1').update(buf).digest('base64url').slice(0, 22)}"`;
const fresh = (req, etag) => String(req.headers['if-none-match'] || '').split(',')
  .some(t => { t = t.trim(); return t === '*' || t.replace(/^W\//, '') === etag.replace(/^W\//, ''); });

export function createApp(env = process.env, { log = m => console.log(m), fetchImpl = fetch } = {}) {
  const config = loadConfig(env);
  // answers are kept by size as well as by count: one candle read in full can weigh a megabyte
  const cache = new Cache(3000, undefined, { maxBytes: config.cacheBytes });
  // the last tenth of the day is kept for what every visitor shares: the city and the lists
  const budget = new DailyBudget(config.dailyCredits, undefined, Math.round(config.dailyCredits / 10));
  const ledger = new CreditLedger({ perHour: config.visitorPerHour, perDay: config.visitorPerDay });
  const limiter = new RateLimiter();
  // the day's credit count and the last city survive a restart (state.mjs)
  const state = config.persist && !config.demo ? makeState(config.dataDir, log) : null;
  state?.load('budget.json').then(s => budget.restore(s));
  const get = makeUpstream({ config, budget, ledger, log, fetchImpl });
  const recorder = !config.demo && config.recordTokens.length ? new Recorder({ get, dataDir: config.dataDir, tokens: config.recordTokens, every: config.recordEvery, log }) : null;
  const api = config.demo ? demo : makeLive({ get, cache, config, recorder, state, log });
  const logos = new Cache(600, undefined, { maxBytes: 16 * 1024 * 1024, sizeOf: v => v.buf.length });
  const stats = { req: 0, api: 0, limited: 0, failed: 0 };

  let savedBudget = '';
  /** Write the day's credit count when it changed. */
  async function persist() {
    const s = JSON.stringify(budget);
    if (!state || s === savedBudget) return;
    savedBudget = s;
    await state.save('budget.json', budget.toJSON());
  }

  const base = res => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    if (config.trustProxy) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  };
  /* One answer with a body, compressed when the browser takes it. `pre`
     holds copies compressed in advance (static files). */
  async function send(req, res, code, headers, body, pre = null) {
    if (code === 429) stats.limited += 1;
    if (code >= 500) stats.failed += 1;
    const enc = body.length >= 1024 && COMPRESSIBLE.test(headers['Content-Type']) ? encodingFor(req.headers['accept-encoding']) : null;
    let out = body;
    if (enc) { out = pre?.[enc] || await squeeze(body, enc, 5); headers['Content-Encoding'] = enc; }
    headers['Content-Length'] = out.length;
    res.writeHead(code, headers);
    res.end(req.method === 'HEAD' ? undefined : out);
  }
  const json = (res, code, body, maxAge = 0) => {
    base(res);
    return send(res.req, res, code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `private, max-age=${maxAge}` : 'no-store',
      Vary: 'Accept-Encoding',
    }, Buffer.from(JSON.stringify(body)));
  };
  /* What went wrong, said truthfully: a limit, a token CoinGecko does not
     know, CoinGecko not answering, or ZUUM itself. */
  const fail = (res, e, where) => {
    if (e?.code === 'visitor') return json(res, 429, { error: 'You have read a lot of fresh data in a short time. What is already open still works; new reads open again soon.' });
    if (e?.code === 'budget') return json(res, 503, { error: 'ZUUM has used its data budget for today. Cached views still work.' });
    if (e?.status === 404) return json(res, 404, { error: 'Not found on CoinGecko.' });
    if (e?.status || e?.upstream) {
      log(`error: ${where}: ${e.status ? `CoinGecko answered ${e.status}` : e.message}`);
      return json(res, 502, { error: 'CoinGecko did not answer. Try again in a moment.' });
    }
    log(`error: ${where}: ${e?.name || 'Error'}: ${String(e?.message || '').slice(0, 160)}`);
    return json(res, 500, { error: "Something went wrong on ZUUM's side. Try again in a moment." });
  };
  const ipOf = req => {
    const xf = config.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
    return xf || req.socket.remoteAddress || '';
  };

  /* A logo from CoinGecko's image hosts: an image type, at most LOGO_MAX
     bytes, read as it streams and cut off past that. */
  async function readLogo(url) {
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    const type = LOGO_TYPES[String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()];
    const none = () => { r.body?.cancel().catch(() => {}); return Object.assign(new Error('no logo'), { status: 404 }); };
    if (!r.ok || !type || !r.body || Number(r.headers.get('content-length')) > LOGO_MAX) throw none();
    const parts = [];
    let n = 0;
    for await (const chunk of r.body) {
      n += chunk.length;
      if (n > LOGO_MAX) throw none();
      parts.push(chunk);
    }
    return { type, buf: Buffer.concat(parts) };
  }
  async function logo(req, res, u) {
    let url;
    try { url = new URL(u); } catch { return json(res, 400, { error: 'bad logo url' }); }
    if (u.length > 512 || url.protocol !== 'https:' || !LOGO_HOSTS.has(url.hostname) || url.port || url.username || url.password) return json(res, 400, { error: 'logo host not allowed' });
    url.hash = '';
    // one read for everyone asking at once; a logo that is not there is not asked for again for a while
    let hit;
    try { hit = await logos.wrap(url.href, 24 * 3_600_000, () => readLogo(url)); } catch { return json(res, 404, { error: 'no logo' }); }
    base(res);
    // an SVG logo is served as an image only: it can never run as a page here
    res.writeHead(200, { 'Content-Type': hit.type, 'Content-Length': hit.buf.length, 'Cache-Control': 'public, max-age=86400', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
    res.end(req.method === 'HEAD' ? undefined : hit.buf);
  }

  async function routeApi(req, res, url) {
    stats.api += 1;
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') return json(res, 403, { error: "ZUUM's API answers ZUUM's own page only." });
    const parts = url.pathname.split('/').filter(Boolean); // ['api', name, arg]
    const [, name, arg] = parts;
    if (parts.length > 3) return json(res, 404, { error: 'unknown endpoint' });
    const who = visitorKey(ipOf(req));
    // logos and the city's progress poll count on their own: a page full of logos never holds back a read
    const [bucket, limit] = name === 'logo' ? ['logo', 300]
      : name === 'status' || (name === 'city' && arg === 'progress') ? ['poll', 300]
        : ['all', config.perMinute];
    if (!limiter.hit(`${bucket}:${who}`, limit)) return json(res, 429, { error: 'Too many requests. Slow down a little.' });
    // everything this request reads from CoinGecko is charged to this visitor's share (spend.mjs)
    try { return await asVisitor(who, () => answer(req, res, url, name, arg, who)); } catch (e) { return fail(res, e, name); }
  }

  async function answer(req, res, url, name, arg, who) {
    switch (name) {
      case 'status':
        if (arg) break;
        return json(res, 200, { version: VERSION, demo: config.demo, recording: recorder ? recorder.tokens.length : 0, candlePages: config.candlePages });
      case 'field': {
        if (arg) break;
        const k = url.searchParams.get('k') || 'trending';
        if (!['trending', 'top', 'new', 'tail', 'gainers'].includes(k)) return json(res, 400, { error: 'unknown list' });
        return json(res, 200, { demo: config.demo, ...(await api.field(k)) }, 30);
      }
      case 'city':
        // /api/city/progress: where a build is, polled by the page's loader while it waits
        if (arg === 'progress') return json(res, 200, api.cityProgress());
        if (arg) break;
        return json(res, 200, { demo: config.demo, ...(await api.city()) }, 60);
      case 'search': {
        if (arg) break;
        const q = String(url.searchParams.get('q') || '').trim().slice(0, 64);
        if (q.length < 2) return json(res, 200, { q, items: [] });
        return json(res, 200, await api.search(q), 30);
      }
      case 'logo':
        if (arg) break;
        return await logo(req, res, String(url.searchParams.get('u') || ''));
      case 'token': case 'ohlcv': case 'trades': case 'candle': case 'top': case 'wallet': case 'history':
        if (!arg || !B58.test(arg)) return json(res, 400, { error: 'not a Solana address' });
        return addressed(res, url, name, arg, who);
    }
    return json(res, 404, { error: 'unknown endpoint' });
  }

  async function addressed(res, url, name, arg, who) {
    switch (name) {
      case 'token': return json(res, 200, await api.token(arg), 30);
      case 'ohlcv': {
        const tf = url.searchParams.get('tf') || '1h';
        if (!TFS.includes(tf)) return json(res, 400, { error: 'unknown timeframe' });
        return json(res, 200, await api.ohlcv(arg, tf), 30);
      }
      case 'trades': return json(res, 200, await api.trades(arg), 20);
      case 'history': {
        // one wallet's trades in one token: /api/history/{wallet}?mint={token}
        const mint = String(url.searchParams.get('mint') || '');
        if (!B58.test(mint)) return json(res, 400, { error: 'not a Solana token address' });
        // how many windows back: a whole history (15, about 90 days) or as far as a chart needs
        const w = Number(url.searchParams.get('w') || 15);
        if (!Number.isInteger(w) || w < 1 || w > 15) return json(res, 400, { error: 'w is 1 to 15' });
        return json(res, 200, await api.history(arg, mint, w), 20);
      }
      case 'candle': {
        // one candle read in full: its timeframe, and its open time on that timeframe's grid
        const tf = url.searchParams.get('tf') || '', t = Number(url.searchParams.get('t'));
        if (!TFS.includes(tf)) return json(res, 400, { error: 'unknown timeframe' });
        if (!Number.isSafeInteger(t) || t % TFMS[tf] !== 0 || t > Date.now() || t < Date.now() - 400 * 86_400_000) return json(res, 400, { error: 'not a candle time' });
        if (!limiter.hit('candle:' + who, config.candlePerMinute)) return json(res, 429, { error: 'Too many candles opened. Give it a minute.' });
        const d = await api.candle(arg, tf, t);
        return json(res, 200, d, t + TFMS[tf] < Date.now() - 60_000 ? 3600 : 20);
      }
      case 'top': return json(res, 200, await api.top(arg), 60);
      case 'wallet':
        if (!limiter.hit('wallet:' + who, config.walletPerMinute)) return json(res, 429, { error: 'Too many wallet scans. Give it a minute.' });
        return json(res, 200, await api.wallet(arg), 60);
    }
    return json(res, 404, { error: 'unknown endpoint' });
  }

  /* ZUUM's public address, for the preview tags: PUBLIC_ORIGIN, else the
     request's own host when it looks like one. */
  const originOf = req => {
    if (config.origin) return config.origin;
    const host = String(req.headers.host || '');
    return /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host) ? (config.trustProxy ? 'https://' : 'http://') + host : 'https://zuum.digitaldon.net';
  };
  const pathOf = url => {
    if (!url.pathname.startsWith('/t/')) return url.pathname === '/index.html' ? '/' : url.pathname;
    const w = wantedCandle(url.search);
    return w.at ? candlePath(url.pathname.slice(3).replace(/\/$/, ''), w.tf || '1h', w.at) : url.pathname;
  };
  let page = null;
  async function routePage(req, res, url) {
    page ??= await readFile(join(ROOT, 'index.html'), 'utf8');
    let meta = PLAIN;
    const token = url.pathname.startsWith('/t/');
    if (url.pathname.startsWith('/w/')) meta = await previewFor(api, url.pathname, '');
    else if (token && isCrawler(req.headers['user-agent'])) {
      const who = visitorKey(ipOf(req));
      // a crawler's reads are charged to the crawler, like a visitor's
      if (limiter.hit('preview:' + who, 30)) meta = await asVisitor(who, () => previewFor(api, url.pathname, url.search));
    }
    const html = Buffer.from(withPreview(page, meta, originOf(req), pathOf(url)));
    const etag = etagOf(html);
    base(res);
    // a token page reads differently to a link crawler: caches keep the two apart
    const headers = { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache', ETag: etag, Vary: token ? 'Accept-Encoding, User-Agent' : 'Accept-Encoding' };
    if (fresh(req, etag)) { res.writeHead(304, headers); return res.end(); }
    return send(req, res, 200, headers, html);
  }

  /* public/ files, read once and compressed once; read again when one
     changes on disk. Only files that exist get here, so this stays as small
     as public/ is. */
  const files = new Map();
  async function fileFor(path, st) {
    const had = files.get(path);
    if (had && had.mtime === st.mtimeMs && had.size === st.size) return had;
    const body = await readFile(path), type = MIME[extname(path)] || 'application/octet-stream';
    const f = { mtime: st.mtimeMs, size: st.size, body, type, etag: etagOf(body) };
    if (COMPRESSIBLE.test(type) && body.length >= 1024) [f.br, f.gzip] = await Promise.all([squeeze(body, 'br', 11), squeeze(body, 'gzip')]);
    files.set(path, f);
    return f;
  }
  async function routeStatic(req, res, url) {
    // a malformed escape (/%E0%A4%A) is no address of ours: Not found, never a thrown URIError
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { return notFound(res); }
    // the page itself: /, and the deep links /t/<mint> and /w/<wallet>
    if (p === '/' || p === '/index.html' || /^\/(t|w)\/[1-9A-HJ-NP-Za-km-z]{32,44}\/?$/.test(p)) return routePage(req, res, url);
    if (p.split('/').some(s => s.startsWith('.'))) return notFound(res);
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT + sep)) return notFound(res);
    let f;
    try {
      const st = await stat(file);
      if (!st.isFile()) return notFound(res);
      f = await fileFor(file, st);
    } catch { return notFound(res); }
    base(res);
    // the page's own code is checked on every visit (a 304 when it has not changed); pictures are kept a day
    const headers = { 'Content-Type': f.type, 'Cache-Control': ['.html', '.js', '.css'].includes(extname(file)) ? 'no-cache' : 'public, max-age=86400', ETag: f.etag, Vary: 'Accept-Encoding' };
    if (fresh(req, f.etag)) { res.writeHead(304, headers); return res.end(); }
    return send(req, res, 200, headers, f.body, f);
  }
  const notFound = res => { base(res); res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); };

  async function route(req, res) {
    stats.req += 1;
    if (req.method !== 'GET' && req.method !== 'HEAD') { base(res); res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    let url;
    try { url = new URL(req.url, 'http://zuum.local'); } catch { return notFound(res); }
    if (url.pathname === '/health') return json(res, 200, { ok: true, version: VERSION, demo: config.demo });
    if (url.pathname.startsWith('/api/')) return routeApi(req, res, url);
    return routeStatic(req, res, url);
  }
  /* One request can fail; the server never does. Whatever a request throws
     ends that request with a 500, and every other visitor is served on. */
  const server = createServer(async (req, res) => {
    try { await route(req, res); } catch (e) {
      log(`error: request failed: ${e?.name || 'Error'}`);
      stats.failed += 1;
      if (res.headersSent) return res.destroy();
      base(res);
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('Something went wrong. Try again in a moment.');
    }
  });
  // behind Railway's proxy: an idle connection outlives the proxy's own wait, a slow request still ends
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 90_000;
  return { server, config, recorder, budget, persist, stats };
}

// started directly (npm start), not imported by a test
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server, config, recorder, budget, persist, stats } = createApp();
  recorder?.start();
  server.listen(config.port, () => console.log(`ZUUM ${VERSION} on :${config.port}${config.demo ? ' (demo data: no COINGECKO_API_KEY)' : ''}`));
  // the day's credit count is written every minute when it changed, and on the way down
  setInterval(() => { persist().catch(() => {}); }, 60_000).unref();
  // one line every ten minutes while anyone is here: what was asked, what a limit refused, what failed, what was spent
  setInterval(() => {
    if (!stats.req) return;
    console.log(`stats: 10 min: ${stats.req} requests, ${stats.api} to the API, ${stats.limited} refused by a limit, ${stats.failed} failed; credits today ${budget.cap - budget.left} of ${budget.cap}`);
    Object.assign(stats, { req: 0, api: 0, limited: 0, failed: 0 });
  }, 10 * 60_000).unref();
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    recorder?.stop();
    setTimeout(() => process.exit(0), 3000).unref();
    await persist().catch(() => {});
    server.close(() => process.exit(0));
  };
  // a promise nobody waited on is logged, never a reason to stop serving everyone else
  process.on('unhandledRejection', e => console.log(`error: unhandled rejection: ${e?.name || 'Error'}: ${String(e?.message || '').slice(0, 120)}`));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
