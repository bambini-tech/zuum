/* ZUUM's endpoints, live: what each one asks CoinGecko, and for how long the
   answer is kept. A failed call (or a spent daily budget) falls back to the
   last good answer when there is one, marked `stale`. */
import { fieldFromPools, logosFromMulti, tokenSummary, candles, tradesFrom, mergeTrades, topLists, walletSummary, B58 } from './parse.mjs';

const MIN = 60_000;
const TF = { '1m': ['minute', 1, 0.5 * MIN], '5m': ['minute', 5, 1 * MIN], '15m': ['minute', 15, 2 * MIN], '1h': ['hour', 1, 1 * MIN], '4h': ['hour', 4, 5 * MIN], '1d': ['day', 1, 15 * MIN] };
export const TFS = Object.keys(TF);

export function makeLive({ get, cache, config, recorder }) {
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

  const api = {
    async field(kind) {
      return cached('field:' + kind, 3 * MIN, async () => {
        let items;
        if (kind === 'trending') items = fieldFromPools(await get('/onchain/networks/solana/trending_pools', { include: 'base_token', page: 1 }));
        else if (kind === 'new') items = fieldFromPools(await get('/onchain/networks/solana/new_pools', { include: 'base_token', page: 1 }));
        else if (kind === 'tail') items = fieldFromPools(await megafilter('h6_trending'));
        else {
          // gainers: the day's biggest moves among what the other lists already hold
          const [a, b] = await Promise.all([api.field('trending'), api.field('tail')]);
          const seen = new Set();
          items = [...a.items, ...b.items].filter(i => !seen.has(i.mint) && seen.add(i.mint))
            .filter(i => i.ch24 != null).sort((x, y) => y.ch24 - x.ch24);
          return { kind, items: items.slice(0, 24), at: Date.now() };
        }
        return { kind, items: await withLogos(items.slice(0, 24)), at: Date.now() };
      });
    },

    async search(q) {
      if (B58.test(q)) {
        const t = await api.token(q).catch(() => null);
        return { q, items: t && t.mint ? [{ ...t, pool: t.pool }] : [] };
      }
      return cached('search:' + q.toLowerCase(), 5 * MIN, async () => {
        const items = fieldFromPools(await get('/onchain/search/pools', { query: q, network: 'solana', include: 'base_token', page: 1 }));
        return { q, items: await withLogos(items.slice(0, 12)) };
      });
    },

    async token(mint) {
      return cached('token:' + mint, 5 * MIN, async () => {
        const [tok, info] = await Promise.allSettled([
          get(`/onchain/networks/solana/tokens/${mint}`, { include: 'top_pools' }),
          get(`/onchain/networks/solana/tokens/${mint}/info`),
        ]);
        if (tok.status !== 'fulfilled') throw tok.reason;
        const s = tokenSummary(tok.value, info.status === 'fulfilled' ? info.value : null);
        // an empty answer is "not found", never a token without an address
        if (s.mint !== mint && !s.symbol && s.price == null) { const e = new Error('token not found'); e.status = 404; throw e; }
        return { ...s, mint };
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

    async top(mint) {
      return cached('top:' + mint, 15 * MIN, async () => {
        const [tr, ho] = await Promise.allSettled([
          get(`/onchain/networks/solana/tokens/${mint}/top_traders`, { traders: 20, sort: 'realized_pnl_usd_desc' }),
          get(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: 20 }),
        ]);
        return topLists(tr.status === 'fulfilled' ? tr.value : null, ho.status === 'fulfilled' ? ho.value : null);
      });
    },

    async wallet(addr) {
      return cached('wallet:' + addr, 5 * MIN, async () => {
        const [bal, pnl, trd] = await Promise.allSettled([
          get(`/onchain/wallets/${addr}/balances`, { networks: 'solana' }),
          get(`/onchain/wallets/${addr}/pnl`, { networks: 'solana', per_page: 100 }),
          get(`/onchain/networks/solana/wallets/${addr}/trades`),
        ]);
        if ([bal, pnl, trd].every(r => r.status !== 'fulfilled')) throw bal.reason;
        const v = r => (r.status === 'fulfilled' ? r.value : null);
        return walletSummary(addr, v(bal), v(pnl), v(trd));
      });
    },
  };
  return api;
}
