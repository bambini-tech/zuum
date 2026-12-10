/* ZUUM's server: the page, and ZUUM's own small API in front of CoinGecko.

   Security, in order of what a stranger would try:
   - the key never leaves this process (upstream.mjs);
   - only ZUUM's endpoints exist, with validated inputs; there is no proxy
     a visitor can point anywhere;
   - per-visitor rate limits and a daily credit cap, so nobody can spend the
     month's credits through us;
   - API calls from other websites are refused (Sec-Fetch-Site);
   - a strict content security policy: the page runs only its own scripts and
     styles and talks only to this server; token logos come through /api/logo
     from CoinGecko's image hosts only, so the page loads nothing from outside;
   - static files only from public/, no dotfiles, no path tricks. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs';
import { Cache } from './cache.mjs';
import { RateLimiter, DailyBudget, visitorKey } from './limit.mjs';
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

export const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:",
  "connect-src 'self'", "font-src 'self'", "worker-src 'self'", "object-src 'none'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

export function createApp(env = process.env, { log = m => console.log(m), fetchImpl = fetch } = {}) {
  const config = loadConfig(env);
  const cache = new Cache(3000);
  const budget = new DailyBudget(config.dailyCredits);
  const limiter = new RateLimiter();
  const get = makeUpstream({ config, budget, log, fetchImpl });
  const recorder = !config.demo && config.recordTokens.length ? new Recorder({ get, dataDir: config.dataDir, tokens: config.recordTokens, every: config.recordEvery, log }) : null;
  const api = config.demo ? demo : makeLive({ get, cache, config, recorder });
  const logos = new Cache(400);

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
  const json = (res, code, body, maxAge = 0) => {
    base(res);
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': maxAge ? `private, max-age=${maxAge}` : 'no-store' });
    res.end(JSON.stringify(body));
  };
  const fail = (res, e) => {
    if (e?.code === 'budget') return json(res, 503, { error: 'ZUUM has used its data budget for today. Cached views still work.' });
    if (e?.status === 404) return json(res, 404, { error: 'Not found on CoinGecko.' });
    log(`error: ${e?.code || e?.status || e?.message}`);
    return json(res, 502, { error: 'CoinGecko did not answer. Try again in a moment.' });
  };
  const ipOf = req => {
    const xf = config.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
    return xf || req.socket.remoteAddress || '';
  };

  async function logo(res, u) {
    let url;
    try { url = new URL(u); } catch { return json(res, 400, { error: 'bad logo url' }); }
    if (url.protocol !== 'https:' || !LOGO_HOSTS.has(url.hostname)) return json(res, 400, { error: 'logo host not allowed' });
    let hit = logos.get(url.href);
    if (!hit) {
      try {
        const r = await fetchImpl(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
        const type = r.headers.get('content-type') || '';
        if (!r.ok || !/^image\/(png|jpe?g|webp|gif|svg\+xml)/.test(type)) return json(res, 404, { error: 'no logo' });
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 262_144) return json(res, 413, { error: 'logo too large' });
        hit = { type: type.startsWith('image/svg') ? 'image/svg+xml' : type, buf };
        logos.set(url.href, hit, 24 * 3_600_000);
      } catch { return json(res, 404, { error: 'no logo' }); }
    }
    base(res);
    // an SVG logo is served as an image only: it can never run as a page here
    res.writeHead(200, { 'Content-Type': hit.type, 'Cache-Control': 'public, max-age=86400', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
    res.end(hit.buf);
  }

  async function routeApi(req, res, url) {
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') return json(res, 403, { error: "ZUUM's API answers ZUUM's own page only." });
    const who = visitorKey(ipOf(req));
    if (!limiter.hit('all:' + who, config.perMinute)) return json(res, 429, { error: 'Too many requests. Slow down a little.' });
    const parts = url.pathname.split('/').filter(Boolean); // ['api', name, arg]
    const [, name, arg] = parts;
    try {
      switch (name) {
        case 'status':
          return json(res, 200, { version: VERSION, demo: config.demo, credits: { left: budget.left, cap: budget.cap }, recording: recorder ? recorder.tokens.length : 0, candlePages: config.candlePages });
        case 'field': {
          const k = url.searchParams.get('k') || 'trending';
          if (!['trending', 'top', 'new', 'tail', 'gainers'].includes(k)) return json(res, 400, { error: 'unknown list' });
          return json(res, 200, { demo: config.demo, ...(await api.field(k)) }, 30);
        }
        case 'city':
          // /api/city/progress: where a build is, polled by the page's loader while it waits
          if (arg === 'progress') return json(res, 200, api.cityProgress());
          if (arg) return json(res, 404, { error: 'Not found.' });
          return json(res, 200, { demo: config.demo, ...(await api.city()) }, 60);
        case 'search': {
          const q = String(url.searchParams.get('q') || '').trim().slice(0, 64);
          if (q.length < 2) return json(res, 200, { q, items: [] });
          return json(res, 200, await api.search(q), 30);
        }
        case 'logo':
          return logo(res, String(url.searchParams.get('u') || ''));
      }
      if (!arg || !B58.test(arg)) return json(res, 400, { error: 'not a Solana address' });
      switch (name) {
        case 'token': return json(res, 200, await api.token(arg), 30);
        case 'ohlcv': {
          const tf = url.searchParams.get('tf') || '1h';
          if (!TFS.includes(tf)) return json(res, 400, { error: 'unknown timeframe' });
          return json(res, 200, await api.ohlcv(arg, tf), 30);
        }
        case 'trades': return json(res, 200, await api.trades(arg), 20);
        case 'candle': {
          // one candle read in full: its timeframe and its open time, on the minute
          const tf = url.searchParams.get('tf') || '', t = Number(url.searchParams.get('t'));
          if (!TFS.includes(tf)) return json(res, 400, { error: 'unknown timeframe' });
          if (!Number.isSafeInteger(t) || t % TFMS['1m'] !== 0 || t > Date.now() || t < Date.now() - 400 * 86_400_000) return json(res, 400, { error: 'not a candle time' });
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
    } catch (e) { return fail(res, e); }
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
    if (url.pathname.startsWith('/w/')) meta = await previewFor(api, url.pathname, '');
    else if (url.pathname.startsWith('/t/') && isCrawler(req.headers['user-agent']) && limiter.hit('preview:' + visitorKey(ipOf(req)), 30)) {
      meta = await previewFor(api, url.pathname, url.search);
    }
    base(res);
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : withPreview(page, meta, originOf(req), pathOf(url)));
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
    try {
      const st = await stat(file);
      if (!st.isFile()) return notFound(res);
      const body = await readFile(file);
      base(res);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': ['.html', '.js', '.css'].includes(extname(file)) ? 'no-cache' : 'public, max-age=86400' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch { notFound(res); }
  }
  const notFound = res => { base(res); res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); };

  async function route(req, res) {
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
      if (res.headersSent) return res.destroy();
      base(res);
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('Something went wrong. Try again in a moment.');
    }
  });
  return { server, config, recorder, budget };
}

// started directly (npm start), not imported by a test
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server, config, recorder } = createApp();
  recorder?.start();
  server.listen(config.port, () => console.log(`ZUUM ${VERSION} on :${config.port}${config.demo ? ' (demo data: no COINGECKO_API_KEY)' : ''}`));
  const stop = () => { recorder?.stop(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
  // a promise nobody waited on is logged, never a reason to stop serving everyone else
  process.on('unhandledRejection', e => console.log(`error: unhandled rejection: ${e?.name || 'Error'}: ${String(e?.message || '').slice(0, 120)}`));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
