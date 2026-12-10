/* The only code that talks to CoinGecko.

   - Only the paths on ROUTES can be called: there is no general pass-through,
     so a visitor can never steer the key at an endpoint ZUUM does not use.
   - The key travels in a header, never in a URL, and is never logged.
   - Every call takes one credit from the daily budget first.
   - One retry after a 429, then the error goes up and the caller serves its
     cached copy if it has one. An error that comes from CoinGecko (a status,
     no answer, no JSON) is marked as such, so ZUUM can tell it from its own.
   - A visitor's call is charged to that visitor's share first (spend.mjs,
     limit.mjs CreditLedger); a redirect is never followed, so the key never
     travels anywhere else. */

const B58 = '[1-9A-HJ-NP-Za-km-z]{32,44}';
export const ROUTES = [
  /^\/onchain\/networks\/solana\/(?:trending_pools|new_pools)$/,
  /^\/onchain\/pools\/megafilter$/,
  /^\/coins\/(?:markets|list)$/,
  /^\/onchain\/search\/pools$/,
  new RegExp(`^/onchain/networks/solana/tokens/multi/${B58}(?:,${B58}){0,29}$`),
  new RegExp(`^/onchain/networks/solana/tokens/${B58}$`),
  new RegExp(`^/onchain/networks/solana/tokens/${B58}/(?:info|trades|trades/range|top_traders|top_holders)$`),
  new RegExp(`^/onchain/networks/solana/tokens/${B58}/ohlcv/(?:minute|hour|day)$`),
  new RegExp(`^/onchain/networks/solana/pools/${B58}/trades(?:/range)?$`),
  new RegExp(`^/onchain/wallets/${B58}/(?:balances|pnl)$`),
  new RegExp(`^/onchain/networks/solana/wallets/${B58}/trades$`),
  /^\/key$/,
];
export const allowed = path => ROUTES.some(r => r.test(path));

import { visitorOf } from './spend.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export function makeUpstream({ config, budget, ledger = null, log = () => {}, fetchImpl = fetch }) {
  async function once(url) {
    // a visitor's call is charged to that visitor's share first (spend.mjs); shared work to nobody
    const who = visitorOf();
    // a visitor past their share is held to it only once the day is half spent (see limit.mjs)
    if (who && ledger && !ledger.take(who) && budget.tight) { const e = new Error('visitor credit share reached'); e.code = 'visitor'; throw e; }
    if (!budget.take(!who)) { const e = new Error('daily credit budget reached'); e.code = 'budget'; throw e; }
    return fetchImpl(url, {
      headers: { [config.keyHeader]: config.key, accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
      // never follow a redirect: the key would travel with it to wherever it points
      redirect: 'error',
    });
  }
  return async function get(path, params = {}) {
    if (!allowed(path)) { const e = new Error('route not allowed'); e.code = 'route'; throw e; }
    const url = new URL(config.base + path);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, String(v));
    const t0 = Date.now();
    let res;
    try {
      res = await once(url);
      if (res.status === 429) { res.body?.cancel().catch(() => {}); await sleep(1500); res = await once(url); }
    } catch (e) {
      if (e?.code === 'visitor' || e?.code === 'budget') throw e;   // a limit of ours, said as such
      // no answer at all (timeout, network): CoinGecko's side, never a bug of ours
      throw Object.assign(new Error(`CoinGecko unreachable (${e?.name || 'Error'})`), { upstream: true });
    }
    log(`cg ${res.status} ${path} ${Date.now() - t0}ms`);
    if (!res.ok) { res.body?.cancel().catch(() => {}); const e = new Error(`upstream ${res.status}`); e.status = res.status; throw e; }
    try { return await res.json(); } catch { throw Object.assign(new Error('CoinGecko sent no JSON'), { upstream: true }); }
  };
}
