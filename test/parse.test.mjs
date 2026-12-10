import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldFromPools, logosFromMulti, solanaMints, topFromMarkets, chainFacts, tokenSummary, candles, tradeOf, mergeTrades, topLists, walletSummary, QUOTES, decode } from '../server/parse.mjs';

const MINT = 'MoSS1111111111111111111111111111111111111aa';
const POOL = 'PooL1111111111111111111111111111111111111aa';
const W1 = 'WaLLet111111111111111111111111111111111111a';
const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const pools = {
  data: [
    { id: 'solana_' + POOL, attributes: { name: 'MOSS / SOL', address: POOL, base_token_price_usd: '0.41', reserve_in_usd: '230873.31', market_cap_usd: '1200000', pool_created_at: '2026-11-03T20:41:29Z',
      price_change_percentage: { h1: '-1.6', h24: '-11.71' }, transactions: { h24: { buys: 4263, sells: 4019, buyers: 1503, sellers: 1789 } }, volume_usd: { h24: '425664.22' } },
      relationships: { base_token: { data: { id: 'solana_' + MINT } }, dex: { data: { id: 'pumpswap' } } } },
    { id: 'solana_x', attributes: { name: 'SOL / USDC', address: POOL }, relationships: { base_token: { data: { id: 'solana_' + SOL } } } },
    { id: 'solana_dup', attributes: { name: 'MOSS / USDC', address: POOL }, relationships: { base_token: { data: { id: 'solana_' + MINT } } } },
  ],
  included: [{ id: 'solana_' + MINT, attributes: { address: MINT, name: 'Moss', symbol: 'MOSS' } }],
};

test('field: one item per base token, quote tokens skipped, numbers parsed', () => {
  const f = fieldFromPools(pools);
  assert.equal(f.length, 1);
  assert.equal(f[0].mint, MINT);
  assert.equal(f[0].symbol, 'MOSS');
  assert.equal(f[0].ch24, -11.71);
  assert.equal(f[0].buyers, 1503);
  assert.equal(f[0].liq, 230873.31);
  assert.equal(f[0].dex, 'pumpswap');
  assert.ok(QUOTES.has(SOL));
});

test('logos: only https image urls are kept', () => {
  const m = logosFromMulti({ data: [{ attributes: { address: MINT, image_url: 'https://coin-images.coingecko.com/x.png' } }, { attributes: { address: W1, image_url: 'javascript:alert(1)' } }] });
  assert.equal(m.get(MINT), 'https://coin-images.coingecko.com/x.png');
  assert.equal(m.has(W1), false);
});

test('token: safety facts read as given, missing ones stay null', () => {
  const s = tokenSummary(
    { data: { attributes: { address: MINT, symbol: 'MOSS', name: 'Moss', price_usd: '0.41', total_reserve_in_usd: '1000' } }, included: [{ type: 'pool', attributes: { address: POOL, price_change_percentage: { h24: '5' } } }] },
    { data: { attributes: { gt_score: 74.2, mint_authority: 'no', freeze_authority: 'yes', holders: { distribution_percentage: { top_10: '63.9' } } } } },
  );
  assert.equal(s.ch24, 5);
  assert.equal(s.pool, POOL);
  assert.equal(s.safety.freezeAuthority, true);
  assert.equal(s.safety.mintAuthority, false);
  assert.equal(s.safety.top10, 63.9);
  assert.equal(s.safety.honeypot, null);
  assert.equal(tokenSummary({ data: { attributes: { address: MINT } } }, null).safety.gtScore, null);
});

test('candles: milliseconds, oldest first, broken rows dropped', () => {
  const c = candles({ data: { attributes: { ohlcv_list: [[200, '1', '2', '0.5', '1.5', '10'], [100, 1, 1, 1, 1, 1], [300, null, 1, 1, 1, 1]] } } });
  assert.deepEqual(c.map(x => x[0]), [100000, 200000]);
  assert.equal(c[1][4], 1.5);
});

test('trades: a buy is the token coming out, a sell the token going in', () => {
  const row = (from, to, kind) => ({ id: 'a', attributes: { block_timestamp: '2026-12-04T10:00:00Z', volume_in_usd: '120.5', from_token_address: from, to_token_address: to, kind, tx_from_address: W1, price_to_in_usd: '0.4', price_from_in_usd: '0.39', tx_hash: 'h' } });
  assert.equal(tradeOf(row(SOL, MINT, 'sell'), MINT).buy, true);
  assert.equal(tradeOf(row(MINT, USDC, 'buy'), MINT).buy, false);
  assert.equal(tradeOf(row(SOL, MINT), MINT).price, 0.4);
  assert.equal(tradeOf({ attributes: { block_timestamp: 'x', volume_in_usd: '1', tx_from_address: W1 } }, MINT), null);
  assert.equal(tradeOf({ attributes: { block_timestamp: '2026-12-04T10:00:00Z', volume_in_usd: '1', tx_from_address: 'not-a-wallet' } }, MINT), null);
});

test('merge: no duplicates, newest first', () => {
  const m = mergeTrades([{ id: 'a', t: 1 }, { id: 'b', t: 3 }], [{ id: 'a', t: 1 }, { id: 'c', t: 2 }]);
  assert.deepEqual(m.map(x => x.id), ['b', 'c', 'a']);
});

test('top lists: addresses only, invalid ones dropped', () => {
  const t = topLists({ data: { attributes: { traders: [{ address: W1, realized_pnl_usd: '4268490.5' }, { address: 'bad' }] } } }, { data: { attributes: { holders: [{ address: W1, percentage: '16.9', label: 'Raydium' }] } } });
  assert.equal(t.traders.length, 1);
  assert.equal(t.traders[0].realized, 4268490.5);
  assert.equal(t.holders[0].label, 'Raydium');
  const n = topLists({ data: { attributes: { traders: [{ address: W1, label: 'Jupiter <b>' }] } } }, { data: { attributes: { holders: [{ address: W1, label: 'Wallet 1' }] } } });
  assert.equal(n.traders[0].label, 'Jupiter b');
  assert.equal(n.holders[0].label, null);
});

test('wallet: holdings by value, PnL per token, swaps read from the quote side', () => {
  const w = walletSummary(W1,
    { data: { attributes: { total_value_usd: '1500', balances: [
      { network: 'solana', address: MINT, symbol: 'MOSS', name: 'Moss', value_usd: '500', price_usd: '0.4', h24_price_change_percentage: '2' },
      { network: 'solana', address: SOL, symbol: 'SOL', name: 'Solana', value_usd: '1000', price_usd: '140' },
      { network: 'solana', address: W1, symbol: 'FAKE', name: 'Look-alike', value_usd: null } ] } } },
    { data: { attributes: { total_realized_pnl_usd: '120', total_unrealized_pnl_usd: '-30', total_tokens: 3, token_stats: [
      { address: MINT, symbol: 'MOSS', realized_pnl_usd: '50', unrealized_pnl_usd: '-30', total_sell_usd: '200' },
      { address: SOL, realized_pnl_usd: '-10', total_sell_usd: '100' } ] } } },
    { data: [{ attributes: { block_timestamp: '2026-12-04T09:00:00Z', from_token_address: SOL, to_token_address: MINT, volume_in_usd: '75' } }] });
  assert.equal(w.holdings[0].symbol, 'SOL');
  assert.equal(w.holdings[2].value, null);
  assert.equal(w.holdings.find(h => h.mint === MINT).unrealized, -30);
  assert.equal(w.winShare, 50);
  assert.equal(w.swaps[0].buy, true);
  assert.equal(w.swaps[0].symbol, 'MOSS');
  assert.equal(walletSummary(W1, null, null, null).holdings.length, 0);
});

test('authority: "no" is renounced, "yes" or an address is active', async () => {
  const { authority } = await import('../server/parse.mjs');
  assert.equal(authority('no'), false);
  assert.equal(authority('No'), false);
  assert.equal(authority(false), false);
  assert.equal(authority('yes'), true);
  assert.equal(authority(true), true);
  assert.equal(authority('7xKpAbcdefghijkLmnopqrstuvwxyz3fQa1234'), true);
  assert.equal(authority(null), null);
  assert.equal(authority(''), null);
});

test('Top: CoinGecko ranking with mints, no quotes, no stablecoins, nothing off Solana', () => {
  const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
  const mints = solanaMints([
    { id: 'jupiter', platforms: { solana: JUP } },
    { id: 'bonk', platforms: { solana: BONK, ethereum: '0xabc' } },
    { id: 'usd-coin', platforms: { solana: USDC } },
    { id: 'eth-only', platforms: { ethereum: '0xdef' } },
    { id: 'odd', platforms: { solana: 'not an address' } },
    { id: 'usds', platforms: { solana: 'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA' } },
  ]);
  assert.deepEqual([...mints.keys()], ['jupiter', 'bonk', 'usd-coin', 'usds']);
  const items = topFromMarkets([
    { id: 'solana', symbol: 'sol', current_price: 140 },
    { id: 'usd-coin', symbol: 'usdc', current_price: 1 },
    { id: 'usds', symbol: 'usds', current_price: 0.999 },
    { id: 'jupiter', symbol: 'jup', name: 'Jupiter', current_price: 0.5, market_cap: 1.5e9, total_volume: 4e7, market_cap_rank: 60, price_change_percentage_24h_in_currency: -2.5, image: 'https://coin-images.coingecko.com/j.png' },
    { id: 'bonk', symbol: 'bonk', name: 'Bonk', current_price: 0.00002, market_cap: 1.4e9, price_change_percentage_24h: 3, image: 'javascript:alert(1)' },
    { id: 'eth-only', symbol: 'x', current_price: 2 },
  ], mints);
  assert.deepEqual(items.map(i => i.symbol), ['JUP', 'BONK']);
  assert.equal(items[0].mint, JUP);
  assert.equal(items[0].mcap, 1.5e9);
  assert.equal(items[0].ch24, -2.5);
  assert.equal(items[0].rank, 60);
  assert.equal(items[1].ch24, 3);
  assert.equal(items[1].logo, null);   // only https logos
  assert.equal(items[0].liq, null);    // never a made-up zero
});

test('Top: the on-chain side from one tokens/multi read', () => {
  const f = chainFacts({
    data: [{ attributes: { address: MINT, total_reserve_in_usd: '123456.7', image_url: 'https://assets.geckoterminal.com/a.png' }, relationships: { top_pools: { data: [{ id: 'solana_' + POOL, type: 'pool' }] } } }],
    included: [{ id: 'solana_' + POOL, type: 'pool', attributes: { address: POOL, pool_created_at: '2025-01-02T00:00:00Z', transactions: { h24: { buys: 10, sells: 4, buyers: 7, sellers: 3 } } } }],
  });
  const x = f.get(MINT);
  assert.equal(x.liq, 123456.7);
  assert.equal(x.pool, POOL);
  assert.equal(x.buyers, 7);
  assert.equal(x.sells, 4);
  assert.equal(chainFacts(null).size, 0);
});

test('token text arrives HTML-encoded sometimes: decoded once to plain text', () => {
  assert.equal(decode('W&amp;K'), 'W&K');
  assert.equal(decode('Wikie &amp; Keijo'), 'Wikie & Keijo');
  assert.equal(decode('&lt;b&gt; &quot;x&quot; &#39;y&#x27;'), '<b> "x" \'y\'');
  assert.equal(decode('&amp;lt;'), '&lt;'); // once, not twice
  assert.equal(decode('AT&T &unknown; &#0;'), 'AT&T &unknown; &#0;');
  const w = walletSummary(W1, { data: { attributes: { balances: [{ address: MINT, symbol: 'W&amp;K', name: 'Wikie &amp; Keijo', value_usd: '5' }] } } }, null, null);
  assert.equal(w.holdings[0].symbol, 'W&K');
  assert.equal(w.holdings[0].name, 'Wikie & Keijo');
});
