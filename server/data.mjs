/* ZUUM's endpoints, live: what each one asks CoinGecko, and for how long the
   answer is kept. A failed call (or a spent daily budget) falls back to the
   last good answer when there is one, marked `stale`. */
import { buildCity } from './city.mjs';
import { asShared } from './spend.mjs';
import { fieldFromPools, logosFromMulti, solanaMints, topFromMarkets, chainFacts, tokenSummary, candles, tradesFrom, walletTradesIn, mergeTrades, topLists, walletSummary, B58 } from './parse.mjs';

const MIN = 60_000, DAY = 1440 * MIN;
/* a wallet's trades in a token: CoinGecko's own window when no range is given, the older windows ZUUM walks back in, and how many */
const DEFAULT_WINDOW = 7 * DAY, HISTORY_STEP = 6 * DAY, HISTORY_WINDOWS = 15, HISTORY_MAX = 900, HISTORY_PAGES = 20;
const TF = { '1m': ['minute', 1, 0.5 * MIN], '5m': ['minute', 5, 1 * MIN], '15m': ['minute', 15, 2 * MIN], '1h': ['hour', 1, 1 * MIN], '4h': ['hour', 4, 5 * MIN], '1d': ['day', 1, 15 * MIN] };
export const TFS = Object.keys(TF);
export const TFMS = { '1m': MIN, '5m': 5 * MIN, '15m': 15 * MIN, '1h': 60 * MIN, '4h': 240 * MIN, '1d': 1440 * MIN };
/* CoinGecko's range reads take a minute-exact ISO time */
const iso = ms => new Date(ms).toISOString().slice(0, 16);

/* A city on disk is served after a restart while the next one builds, if it
   is younger than this: it says when it was built, so an older one would
   only mislead. */
const CITY_KEEP = 6 * 60 * MIN;

/* A limit of ZUUM's own (a visitor's spent share, the spent day): never a
   fact about the token, so never part of an answer that is kept. */
const isLimit = e => e?.code === 'visitor' || e?.code === 'budget';
/* when every read of an answer failed: a limit first (nothing is held),
   then a real failure, and "not found" only when that is all there is */
const worst = reasons => reasons.find(isLimit) || reasons.find(e => e?.status !== 404) || reasons[0];

export function makeLive({ get, cache, config, recorder, state = null, log = () => {} }) {
  let building = null;   // the city build in progress: { step, n, of }
  /* The last city that stood, outside the cache: no other entry can push it
     out, so a visitor never waits on a build once one city stands. Read back
     from disk once after a restart (state.mjs). */
  let lastCity;
  const restored = state ? state.load('city.json').then(c => (c && Array.isArray(c.towers) && c.towers.length && Date.now() - c.at < CITY_KEEP ? c : null)) : Promise.resolve(null);
  async function cached(key, ttl, fn) {
    try {
      return await cache.wrap(key, ttl, fn);
    } catch (e) {
      const old = cache.stale(key);
      if (old !== undefined) return { ...old, stale: true };
      throw e;
    }
  }

  /** Logos for a list of mints: one tokens/multi call for the ones not yet known. */
  async function logos(mints) {
    const missing = mints.filter(m => cache.get('logo:' + m) === undefined).slice(0, 30);
    if (missing.length) {
      try {
        const m = logosFromMulti(await get(`/onchain/networks/solana/tokens/multi/${missing.join(',')}`));
        for (const x of missing) cache.set('logo:' + x, m.get(x) || null, 24 * 60 * MIN);
      } catch { /* logos are optional: letters stand in */ }
    }
    return new Map(mints.map(m => [m, cache.get('logo:' + m) || null]));
  }
  const withLogos = async items => {
    const l = await logos(items.map(i => i.mint));
    return items.map(i => ({ ...i, logo: l.get(i.mint) || null }));
  };

  const megafilter = sort => get('/onchain/pools/megafilter', {
    networks: 'solana', reserve_in_usd_min: 50000, h24_volume_usd_min: 50000, pool_created_hour_min: 24,
    tx_count_min: 300, checks: 'good_gt_score', sort, include: 'base_token', page: 1,
  });

  /* coin id -> Solana mint, from CoinGecko's coin list: one read a day */
  const mintsOf = () => cached('cg:solana-mints', 24 * 60 * MIN, async () => ({ map: [...solanaMints(await get('/coins/list', { include_platform: true }))] }))
    .then(d => new Map(d.map));

  /* Top: CoinGecko's ranking of the Solana ecosystem by market cap, then one
     tokens/multi read for the on-chain side (liquidity, top pool, buyers and
     sellers) of the first 30, the ones the field draws. Kept ten minutes. */
  async function top() {
    return cached('field:top', 10 * MIN, async () => {
      const [mk, mints] = await Promise.all([
        get('/coins/markets', { vs_currency: 'usd', category: config.topCategory, order: 'market_cap_desc', per_page: 120, page: 1, price_change_percentage: '1h,24h' }),
        mintsOf(),
      ]);
      const items = topFromMarkets(mk, mints).slice(0, 100);
      const head = items.slice(0, 30).map(i => i.mint);
      if (head.length) {
        try {
          const f = chainFacts(await get(`/onchain/networks/solana/tokens/multi/${head.join(',')}`, { include: 'top_pools' }));
          for (const it of items) { const x = f.get(it.mint); if (x) Object.assign(it, { ...x, logo: it.logo || x.logo }); }
        } catch { /* the ranking stands without the on-chain side */ }
      }
      return { kind: 'top', items, at: Date.now() };
    });
  }

  const api = {
    /* the lists are one document for every visitor: their reads are charged to nobody */
    field(kind) { return asShared(() => list(kind)); },
  };

  async function list(kind) {
    if (kind === 'top') return top();
    // five minutes: the field reads every list at once, so each one is kept a little longer
    return cached('field:' + kind, 5 * MIN, async () => {
      let items;
      if (kind === 'trending') items = fieldFromPools(await get('/onchain/networks/solana/trending_pools', { include: 'base_token', page: 1 }));
      else if (kind === 'new') items = fieldFromPools(await get('/onchain/networks/solana/new_pools', { include: 'base_token', page: 1 }));
      else if (kind === 'tail') items = fieldFromPools(await megafilter('h6_trending'));
      else {
        // gainers: the day's biggest moves among what the other lists already hold
        const [a, b] = await Promise.all([list('trending'), list('tail')]);
        const seen = new Set();
        items = [...a.items, ...b.items].filter(i => !seen.has(i.mint) && seen.add(i.mint))
          .filter(i => i.ch24 != null).sort((x, y) => y.ch24 - x.ch24);
        return { kind, items: items.slice(0, 24), at: Date.now() };
      }
      return { kind, items: await withLogos(items.slice(0, 24)), at: Date.now() };
    });
  }

  Object.assign(api, {
    async search(q) {
      if (B58.test(q)) {
        // only "not found" means no result; an outage or a spent budget is said as such
        const t = await api.token(q).catch(e => { if (e?.status === 404) return null; throw e; });
        return { q, items: t && t.mint ? [{ ...t, pool: t.pool }] : [] };
      }
      return cached('search:' + q.toLowerCase(), 5 * MIN, async () => {
        const items = fieldFromPools(await get('/onchain/search/pools', { query: q, network: 'solana', include: 'base_token', page: 1 }));
        return { q, items: await withLogos(items.slice(0, 12)) };
      });
    },

    async token(mint) {
      return cached('token:' + mint, v => (v.partial ? 30_000 : 5 * MIN), async () => {
        const [tok, info] = await Promise.allSettled([
          get(`/onchain/networks/solana/tokens/${mint}`, { include: 'top_pools' }),
          get(`/onchain/networks/solana/tokens/${mint}/info`),
        ]);
        if (tok.status !== 'fulfilled') throw tok.reason;
        const s = tokenSummary(tok.value, info.status === 'fulfilled' ? info.value : null);
        // an empty answer is "not found", never a token without an address
        if (s.mint !== mint && !s.symbol && s.price == null) { const e = new Error('token not found'); e.status = 404; throw e; }
        // its safety facts missing for any reason but "none": unknown for half a minute, not five
        const partial = info.status !== 'fulfilled' && info.reason?.status !== 404;
        return { ...s, mint, ...(partial ? { partial: true } : {}) };
      });
    },

    async ohlcv(mint, tf) {
      const [period, aggregate, ttl] = TF[tf];
      return cached(`ohlcv:${mint}:${tf}`, ttl, async () => ({
        tf,
        candles: candles(await get(`/onchain/networks/solana/tokens/${mint}/ohlcv/${period}`, { aggregate, limit: 200, currency: 'usd' })),
      }));
    },

    /* The candle's contents: the newest trades of the last 24 h, the big ones
       of the whole day (a second read with a minimum size), and everything the
       recorder kept. Token-wide, so it matches the token-wide candles. */
    async trades(mint) {
      return cached('trades:' + mint, 1 * MIN, async () => {
        const path = `/onchain/networks/solana/tokens/${mint}/trades`;
        let [all, big] = await Promise.allSettled([get(path), get(path, { trade_volume_in_usd_greater_than: config.bigTradeUsd })]);
        if (all.status !== 'fulfilled' && big.status !== 'fulfilled') {
          // fall back to the token's top pool if token-wide trades are refused
          const t = await api.token(mint);
          if (!t.pool) throw all.reason;
          all = { status: 'fulfilled', value: await get(`/onchain/networks/solana/pools/${t.pool}/trades`) };
        }
        const newest = all.status === 'fulfilled' ? tradesFrom(all.value, mint) : [];
        const bigs = big.status === 'fulfilled' ? tradesFrom(big.value, mint) : [];
        const recorded = recorder ? recorder.read(mint) : [];
        const trades = mergeTrades(newest, bigs, recorded);
        return {
          trades,
          // from when on every trade is held (the newest read reaches this far back)
          completeFrom: newest.length ? newest[newest.length - 1].t : null,
          bigFrom: bigs.length ? bigs[bigs.length - 1].t : null,
          recordedFrom: recorded.length ? recorded[recorded.length - 1].t : null,
          bigTradeUsd: config.bigTradeUsd,
        };
      });
    },

    /* One candle, read in full: every trade between its open and its close,
       from CoinGecko's trades-in-a-time-range endpoint, page after page (300
       a page) up to config.candlePages. A candle with more trades than that
       keeps its newest pages plus every trade over the big-trade floor. This
       is what lets any candle on the chart open, not only the last 24 h. A
       closed candle never changes, so it is kept for six hours. */
    async candle(mint, tf, t0) {
      const t1 = t0 + TFMS[tf], closed = t1 < Date.now() - MIN;
      // a candle read short (a refused or failed read) is kept a minute, never six hours
      return cached(`candle:${mint}:${tf}:${t0}`, v => (v.partial ? MIN : closed ? 360 * MIN : 0.5 * MIN), async () => {
        const q = { from: iso(t0), to: iso(t1), per_page: 300 };
        const read = async (path, extra, most) => {
          let trades = [], cursor = null, pages = 0;
          do {
            const j = await get(path, { ...q, ...extra, cursor });
            trades = trades.concat(tradesFrom(j, mint));
            cursor = typeof j?.meta?.next_cursor === 'string' && j.meta.next_cursor ? j.meta.next_cursor : null;
            pages++;
          } while (cursor && pages < most);
          return { trades, complete: !cursor, pages };
        };
        let all;
        try { all = await read(`/onchain/networks/solana/tokens/${mint}/trades/range`, {}, config.candlePages); }
        catch (e) {
          if (isLimit(e)) throw e;
          const t = await api.token(mint).catch(x => { if (isLimit(x)) throw x; return null; });
          if (!t?.pool) throw e;
          all = await read(`/onchain/networks/solana/pools/${t.pool}/trades/range`, {}, config.candlePages);
        }
        let big = null, bigFailed = false;
        if (!all.complete) big = await read(`/onchain/networks/solana/tokens/${mint}/trades/range`, { trade_volume_in_usd_greater_than: config.bigTradeUsd }, 2).catch(() => { bigFailed = true; return null; });
        const inside = x => x.t >= t0 && x.t < t1;
        const recorded = recorder ? recorder.read(mint).filter(inside) : [];
        const trades = mergeTrades(all.trades, big ? big.trades : [], recorded).filter(inside);
        return {
          tf, t0, trades,
          complete: all.complete,
          // when the candle is not complete: the newest trades reach back to here
          heldFrom: all.complete ? t0 : (all.trades.length ? Math.max(t0, Math.min(...all.trades.map(x => x.t))) : t1),
          big: !all.complete && !!big?.complete,
          bigTradeUsd: config.bigTradeUsd,
          pages: all.pages + (big ? big.pages : 0),
          ...(bigFailed ? { partial: true } : {}),
        };
      });
    },

    async top(mint) {
      return cached('top:' + mint, v => (v.partial ? MIN : 15 * MIN), async () => {
        const [tr, ho] = await Promise.allSettled([
          get(`/onchain/networks/solana/tokens/${mint}/top_traders`, { traders: 20, sort: 'realized_pnl_usd_desc', include_address_label: true }),
          get(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: 20 }),
        ]);
        // both refused is an outage, never an empty list kept for 15 minutes
        if (tr.status !== 'fulfilled' && ho.status !== 'fulfilled') throw worst([tr.reason, ho.reason]);
        const lists = topLists(tr.status === 'fulfilled' ? tr.value : null, ho.status === 'fulfilled' ? ho.value : null);
        return tr.status === 'fulfilled' && ho.status === 'fulfilled' ? lists : { ...lists, partial: true };
      });
    },

    /* The candle city: one document for every visitor, rebuilt at most every
       30 minutes. While it is rebuilt the last one is served, so nobody waits
       on the build once it stands. See city.mjs for what it reads. */
    async city() {
      const fresh = cache.get('city');
      if (fresh) return fresh;
      if (lastCity === undefined) lastCity = await restored;
      const errs = [];   // what failed along the way: a city that cannot stand says why
      let said = false;  // a bug of ours is logged once a build, not once a token
      const job = asShared(() => cache.wrap('city', 30 * MIN, () => buildCity({
        step: (s, n, of) => { building = { step: s, n, of }; },
        fail: e => {
          errs.push(e);
          if (!said && !isLimit(e) && !e?.upstream && !e?.status) { said = true; log(`city: a read failed in ZUUM: ${e?.name || 'Error'}: ${String(e?.message || '').slice(0, 160)}`); }
        },
        lists: () => Promise.all(['trending', 'tail'].map(k => api.field(k).catch(e => { errs.push(e); return { kind: k, items: [] }; }))),
        ohlcv: mint => api.ohlcv(mint, '1h'),
        candle: (mint, t0) => api.candle(mint, '1h', t0),
        top: mint => api.top(mint),
      }).then(c => {
        // a spent day is said as one (503), never as CoinGecko not answering
        if (!c.towers.length) throw errs.find(isLimit) || Object.assign(new Error('no candles to build from'), { upstream: true });
        lastCity = c;
        state?.save('city.json', c);
        return c;
      }).finally(() => { building = null; })));
      const old = lastCity || cache.stale('city');
      if (old) { job.catch(() => {}); return old; }
      return job;
    },

    /* where a city build is right now, for the page's loader: null when none runs */
    cityProgress() { return building ? { building: true, ...building } : { building: false }; },

    /* One wallet's trades in one token, newest first, from CoinGecko's
       trades by wallet with its token filter: the wallet's history beside an
       opened candle, and the candles a followed wallet traded on a chart.
       Pages of 300, up to three (900 trades); most wallets need one. A read
       cut short keeps what it got and is read again soon.
       Asked without a range, CoinGecko answers the last 7 days (seen live
       2026-12-12), and a 30- or 90-day range was refused. So the read walks
       back in windows: CoinGecko's own week first, then 6-day windows that
       end in the past, `from` and `to` together, up to `windows` in all (15
       reach about 90 days). It stops at 900 trades (20 calls at most), and at a window that is
       refused, keeping what it has. `since` says how far back the answer
       reaches, so the page never claims more. */
    async history(addr, mint, windows = HISTORY_WINDOWS) {
      const W = Math.max(1, Math.min(HISTORY_WINDOWS, Math.floor(windows) || 1));
      return cached(`hist:${addr}:${mint}:${W}`, v => (v.partial ? 30_000 : 2 * MIN), async () => {
        const path = `/onchain/networks/solana/wallets/${addr}/trades`, seen = new Set(), now = Math.floor(Date.now() / MIN) * MIN;
        let trades = [], pages = 0, partial = false, capped = false, since = now - DEFAULT_WINDOW;
        /* one window, page by page with the cursor, until 900 trades are held */
        const read = async range => {
          let cursor = null, n = 0;
          do {
            let j;
            // a page after the first of its window failing keeps what was read, marked partial
            try { j = await get(path, { token: mint, per_page: 300, ...range, cursor }); } catch (e) { if (!n) throw e; partial = true; return; }
            n++;
            for (const x of walletTradesIn(j, mint, addr)) if (!seen.has(x.id)) { seen.add(x.id); trades.push(x); }
            cursor = typeof j?.meta?.next_cursor === 'string' && j.meta.next_cursor ? j.meta.next_cursor : null;
            pages++;
          } while (cursor && trades.length < HISTORY_MAX && pages < HISTORY_PAGES);
          if (cursor) capped = true;
        };
        await read({});   // CoinGecko's own week: a failure on its first page is the answer's failure
        for (let k = 1; k < W && !capped && !partial; k++) {
          if (trades.length >= HISTORY_MAX || pages >= HISTORY_PAGES) { capped = true; break; }   // the cap reached between windows: the older ones were not read
          const to = now - DEFAULT_WINDOW - (k - 1) * HISTORY_STEP, from = to - HISTORY_STEP;
          try { await read({ from: iso(from), to: iso(to) }); } catch (e) {
            if (isLimit(e) || !(e?.status === 400 || e?.status === 422)) partial = true;   // a refused window ends the walk; anything else is read again soon
            break;
          }
          since = from;
        }
        trades.sort((x, y) => y.t - x.t);
        return { wallet: addr, mint, trades, complete: !capped && !partial, pages, since, ...(partial ? { partial: true } : {}) };
      });
    },

    async wallet(addr) {
      return cached('wallet:' + addr, v => (v.partial ? 30_000 : 5 * MIN), async () => {
        const [bal, pnl, trd] = await Promise.allSettled([
          get(`/onchain/wallets/${addr}/balances`, { networks: 'solana' }),
          get(`/onchain/wallets/${addr}/pnl`, { networks: 'solana', per_page: 100 }),
          get(`/onchain/networks/solana/wallets/${addr}/trades`),
        ]);
        if ([bal, pnl, trd].every(r => r.status !== 'fulfilled')) throw worst([bal.reason, pnl.reason, trd.reason]);
        const v = r => (r.status === 'fulfilled' ? r.value : null);
        const w = walletSummary(addr, v(bal), v(pnl), v(trd));
        // logos for what it holds and swapped: one tokens/multi read, kept a day
        const mints = [...new Set([...w.holdings.slice(0, 20), ...w.swaps].map(x => x.mint).filter(m => m && B58.test(m)))].slice(0, 30);
        const l = mints.length ? await logos(mints) : new Map();
        return {
          ...w,
          holdings: w.holdings.map(h => ({ ...h, logo: l.get(h.mint) || null })),
          swaps: w.swaps.map(x => ({ ...x, logo: l.get(x.mint) || null })),
          // a read that failed is retried soon, not kept for five minutes
          ...([bal, pnl, trd].some(r => r.status !== 'fulfilled') ? { partial: true } : {}),
        };
      });
    },
  });
  return api;
}
