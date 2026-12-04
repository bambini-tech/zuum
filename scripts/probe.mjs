#!/usr/bin/env node
/* The data check: run once with the real key (npm run probe, or in the
   Railway shell) to answer, against the live API, the questions ZUUM's
   design rests on. About a dozen credits. The key is never printed.

   PROBE_MINT   a Solana token to read (default: Jupiter's JUP)
   PROBE_WALLET a wallet to scan (default: the token's top trader) */
import { loadConfig } from '../server/config.mjs';
import { makeUpstream } from '../server/upstream.mjs';
import { DailyBudget } from '../server/limit.mjs';
import { tradesFrom, topLists, walletSummary, candles, fieldFromPools } from '../server/parse.mjs';

const config = loadConfig();
if (config.demo) { console.error('Set COINGECKO_API_KEY first (in .env or the shell). Nothing was called.'); process.exit(1); }
const get = makeUpstream({ config, budget: new DailyBudget(40) });
const mint = process.env.PROBE_MINT || 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const hours = t => ((Date.now() - t) / 3_600_000).toFixed(1) + ' h';
const line = (ok, what, detail) => console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what.padEnd(44)} ${detail}`);

async function step(what, fn) {
  try { const d = await fn(); line(true, what, d); return true; }
  catch (e) { line(false, what, `${e.status || e.code || e.message}`); return false; }
}

console.log(`ZUUM data check · ${config.base} · token ${mint}\n`);
let top;
await step('key and plan (/key)', async () => {
  const k = await get('/key');
  return `plan ${k.plan ?? '?'} · ${k.monthly_call_credit ?? '?'} credits a month · ${k.current_remaining_monthly_calls ?? '?'} left`;
});
await step('field: trending pools', async () => `${fieldFromPools(await get('/onchain/networks/solana/trending_pools', { include: 'base_token' })).length} tokens`);
await step('field: megafilter (long tail)', async () => `${fieldFromPools(await get('/onchain/pools/megafilter', { networks: 'solana', reserve_in_usd_min: 50000, h24_volume_usd_min: 50000, checks: 'good_gt_score', sort: 'h6_trending', include: 'base_token' })).length} tokens`);
await step('candles: token OHLCV, 1h, 200', async () => { const c = candles(await get(`/onchain/networks/solana/tokens/${mint}/ohlcv/hour`, { aggregate: 1, limit: 200 })); return `${c.length} candles, oldest ${hours(c[0][0])} ago`; });
let all = [];
await step('Q1 token trades: cap and window', async () => { all = tradesFrom(await get(`/onchain/networks/solana/tokens/${mint}/trades`), mint); return `${all.length} trades, oldest ${all.length ? hours(all[all.length - 1].t) : '-'} ago, wallet field ${all.every(t => t.wallet) ? 'present' : 'MISSING'}`; });
await step('Q2 size filter (over $500)', async () => { const b = tradesFrom(await get(`/onchain/networks/solana/tokens/${mint}/trades`, { trade_volume_in_usd_greater_than: 500 }), mint); return `${b.length} trades, oldest ${b.length ? hours(b[b.length - 1].t) : '-'} ago, smallest $${b.length ? Math.min(...b.map(t => t.usd)).toFixed(0) : '-'}`; });
await step('Q3 top pool trades vs token trades', async () => {
  const tok = await get(`/onchain/networks/solana/tokens/${mint}`, { include: 'top_pools' });
  const pool = (tok.included || []).find(x => x.type === 'pool')?.attributes?.address;
  const p = tradesFrom(await get(`/onchain/networks/solana/pools/${pool}/trades`), mint);
  return `pool ${p.length} trades vs token ${all.length}`;
});
console.log('ok?   Q4 OnchainTrade WebSocket                    not checkable over REST: confirm in the CoinGecko dashboard');
await step('Q6 top traders and holders', async () => { top = topLists(await get(`/onchain/networks/solana/tokens/${mint}/top_traders`, { traders: 20, sort: 'realized_pnl_usd_desc' }), await get(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: 20 })); return `${top.traders.length} traders, ${top.holders.length} holders`; });
const wallet = process.env.PROBE_WALLET || top?.traders?.[0]?.a;
if (wallet) {
  await step('Q5 wallet: balances, PnL, trades', async () => {
    const [b, p, t] = await Promise.all([get(`/onchain/wallets/${wallet}/balances`, { networks: 'solana' }), get(`/onchain/wallets/${wallet}/pnl`, { networks: 'solana', per_page: 100 }), get(`/onchain/networks/solana/wallets/${wallet}/trades`)]);
    const w = walletSummary(wallet, b, p, t);
    return `${w.holdings.length} holdings, ${w.tokens ?? '?'} tokens with PnL, ${w.swaps.length} swaps reaching back ${w.swaps.length ? hours(w.swaps[w.swaps.length - 1].t) : '-'}`;
  });
}
console.log('\nDone. Paste this output into the chat; it holds no secrets.');
