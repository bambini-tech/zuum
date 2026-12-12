/* CoinGecko's answers, turned into ZUUM's own small shapes. Pure functions:
   no network, no clock, tested in test/parse.test.mjs. Anything missing reads
   as null, never as zero or "safe". */

export const QUOTES = new Set([
  'So11111111111111111111111111111111111111112',  // wrapped SOL
  '11111111111111111111111111111111',             // native SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
]);
export const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const num = v => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
/* CoinGecko's lists, or nothing: a missing or odd field never breaks a read */
const arr = v => (Array.isArray(v) ? v : []);
/* Token names and symbols: some arrive HTML-encoded from upstream ("W&amp;K").
   Decoded to plain text here; the page escapes them on the way out. */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = v => String(v ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const addrOf = id => (typeof id === 'string' && id.startsWith('solana_') ? id.slice(7) : null);

/** Pool lists (trending, new, megafilter, search) into field items, one per base token. */
export function fieldFromPools(json) {
  const tokens = new Map();
  for (const t of arr(json?.included)) if (t?.attributes?.address) tokens.set(t.id, t.attributes);
  const out = [], seen = new Set();
  for (const p of arr(json?.data)) {
    const a = p?.attributes || {};
    const baseId = p?.relationships?.base_token?.data?.id;
    const base = tokens.get(baseId) || {};
    const mint = base.address || addrOf(baseId);
    if (!mint || !B58.test(mint) || QUOTES.has(mint) || seen.has(mint)) continue;
    seen.add(mint);
    const tx = a.transactions?.h24 || {};
    out.push({
      mint,
      symbol: decode(base.symbol || (a.name || '').split('/')[0] || '').trim().slice(0, 24),
      name: decode(base.name || a.name || '').slice(0, 64),
      price: num(a.base_token_price_usd),
      ch1: num(a.price_change_percentage?.h1),
      ch24: num(a.price_change_percentage?.h24),
      liq: num(a.reserve_in_usd),
      vol24: num(a.volume_usd?.h24),
      mcap: num(a.market_cap_usd) ?? num(a.fdv_usd),
      buys: num(tx.buys), sells: num(tx.sells), buyers: num(tx.buyers), sellers: num(tx.sellers),
      pool: a.address || null,
      dex: p?.relationships?.dex?.data?.id || null,
      created: a.pool_created_at || null,
      logo: null,
    });
  }
  return out;
}

/** CoinGecko's coin list with platforms into coin id -> Solana mint. Only the
    coins that live on Solana are kept; SOL itself has no mint of its own. */
export function solanaMints(json) {
  const m = new Map();
  for (const c of arr(json)) {
    const a = c?.platforms?.solana;
    if (typeof c?.id === 'string' && typeof a === 'string' && B58.test(a.trim())) m.set(c.id, a.trim());
  }
  return m;
}

/* A dollar stablecoin: a USD-named symbol at a dollar. Its candles hold no
   story, so the Top list leaves it out (CoinGecko still lists it). */
const isStable = c => /usd|dai|eur/i.test(String(c?.symbol || '')) && Math.abs((num(c?.current_price) ?? 0) - 1) < 0.03;
/* A pegged or yield token (a tokenised treasury or fund, a staked dollar, a
   token on gold): its price barely moved in a day and in the last hour.
   Its candles hold no story either; on 2026-12-10 such tokens were half of
   the thirty the field draws. A token without a day's change is kept. */
export const isPegged = c => {
  const day = num(c?.price_change_percentage_24h_in_currency) ?? num(c?.price_change_percentage_24h);
  const hour = num(c?.price_change_percentage_1h_in_currency);
  return day != null && Math.abs(day) < 0.25 && (hour == null || Math.abs(hour) < 0.15);
};

/** The biggest Solana tokens, as CoinGecko ranks them by market cap
    (/coins/markets on a category), with their mints. Quote tokens,
    stablecoins and pegged tokens are left out: a candle of USDC says nothing. */
export function topFromMarkets(json, mints) {
  const out = [], seen = new Set();
  for (const c of arr(json)) {
    const mint = mints.get(c?.id);
    if (!mint || QUOTES.has(mint) || seen.has(mint) || isStable(c) || isPegged(c)) continue;
    seen.add(mint);
    out.push({
      mint,
      symbol: decode(c.symbol || '').toUpperCase().slice(0, 24),
      name: decode(c.name || '').slice(0, 64),
      price: num(c.current_price),
      ch1: num(c.price_change_percentage_1h_in_currency),
      ch24: num(c.price_change_percentage_24h_in_currency) ?? num(c.price_change_percentage_24h),
      mcap: num(c.market_cap),
      vol24: num(c.total_volume),
      rank: num(c.market_cap_rank),
      liq: null, buys: null, sells: null, buyers: null, sellers: null, pool: null, dex: null, created: null,
      logo: typeof c.image === 'string' && /^https:\/\//.test(c.image) ? c.image : null,
    });
  }
  return out;
}

/** On-chain facts for list items from a tokens/multi answer with top_pools:
    liquidity, the top pool, its buyers and sellers. Keyed by mint. */
export function chainFacts(json) {
  const pools = new Map();
  for (const p of arr(json?.included)) if (p?.type === 'pool') pools.set(p.id, p.attributes || {});
  const m = new Map();
  for (const t of arr(json?.data)) {
    const a = t?.attributes || {};
    if (!a.address) continue;
    const pid = arr(t?.relationships?.top_pools?.data)[0]?.id, p = pools.get(pid) || {}, tx = p.transactions?.h24 || {};
    m.set(a.address, {
      liq: num(a.total_reserve_in_usd),
      pool: p.address || addrOf(pid),
      created: p.pool_created_at || null,
      buys: num(tx.buys), sells: num(tx.sells), buyers: num(tx.buyers), sellers: num(tx.sellers),
      logo: typeof a.image_url === 'string' && /^https:\/\//.test(a.image_url) ? a.image_url : null,
    });
  }
  return m;
}

/** Logos from a tokens/multi answer, keyed by mint. */
export function logosFromMulti(json) {
  const m = new Map();
  for (const t of arr(json?.data)) {
    const a = t?.attributes || {};
    if (a.address && typeof a.image_url === 'string' && /^https:\/\//.test(a.image_url)) m.set(a.address, a.image_url);
  }
  return m;
}

/* An authority as CoinGecko gives it ("yes"/"no", a flag, or an address) into
   true (still active), false (renounced) or null (not known). */
export function authority(v) {
  if (v == null || v === '') return null;
  if (v === false || /^(no|false|none|null|renounced|disabled|0)$/i.test(String(v).trim())) return false;
  return true;
}

/** One token: its market data and top pool, plus the safety facts from /info. */
export function tokenSummary(tokJson, infoJson) {
  const a = tokJson?.data?.attributes || {};
  const pool = arr(tokJson?.included).find(x => x?.type === 'pool')?.attributes || {};
  const i = infoJson?.data?.attributes || {};
  const dist = i.holders?.distribution_percentage || {};
  return {
    mint: a.address || null,
    symbol: decode(a.symbol || '').slice(0, 24),
    name: decode(a.name || '').slice(0, 64),
    logo: typeof a.image_url === 'string' && /^https:\/\//.test(a.image_url) ? a.image_url : null,
    price: num(a.price_usd),
    ch24: num(pool.price_change_percentage?.h24),
    liq: num(a.total_reserve_in_usd),
    vol24: num(a.volume_usd?.h24),
    mcap: num(a.market_cap_usd) ?? num(a.fdv_usd),
    pool: pool.address || null,
    created: pool.pool_created_at || null,   // the top pool's launch: the token's age on the market
    safety: {
      gtScore: num(i.gt_score),
      verified: i.gt_verified === true,
      mintAuthority: authority(i.mint_authority),
      freezeAuthority: authority(i.freeze_authority),
      honeypot: i.is_honeypot ?? null,
      top10: num(dist.top_10),
      holders: num(i.holders?.count),
    },
  };
}

/** Candles as [ms, open, high, low, close, volumeUsd], oldest first. */
export function candles(json) {
  const list = arr(json?.data?.attributes?.ohlcv_list);
  return list
    .filter(Array.isArray)
    .map(r => [num(r[0]) * 1000, num(r[1]), num(r[2]), num(r[3]), num(r[4]), num(r[5]) ?? 0])
    .filter(c => c.slice(0, 5).every(v => v != null))
    .sort((x, y) => x[0] - y[0]);
}

/** One trade, seen from `mint`: a buy when the token is what came out. */
export function tradeOf(row, mint) {
  const a = row?.attributes || {};
  const t = Date.parse(a.block_timestamp || '');
  const usd = num(a.volume_in_usd);
  if (!Number.isFinite(t) || usd == null || usd < 0) return null;
  const buy = a.to_token_address === mint ? true : a.from_token_address === mint ? false : a.kind === 'buy';
  const wallet = String(a.tx_from_address || '');
  if (!B58.test(wallet)) return null;
  return {
    id: String(row.id || `${a.tx_hash}:${a.block_number}`),
    t,
    buy,
    usd,
    price: num(buy ? a.price_to_in_usd : a.price_from_in_usd),
    wallet,
    tx: String(a.tx_hash || ''),
  };
}

/** One wallet's trades in one token (CoinGecko's trades by wallet, filtered
   by token), seen from `mint`. A row that does not touch the token is left
   out, so the answer holds even if the filter were not applied. A row with no
   price of its own gets one from its amount. */
export function walletTradesIn(json, mint, wallet) {
  const out = [];
  for (const r of arr(json?.data)) {
    const a = r?.attributes || {};
    if (a.from_token_address !== mint && a.to_token_address !== mint) continue;
    const x = tradeOf({ ...r, attributes: { ...a, tx_from_address: wallet } }, mint);
    if (!x) continue;
    if (x.price == null) { const amt = num(x.buy ? a.to_token_amount : a.from_token_amount); if (amt > 0 && x.usd > 0) x.price = x.usd / amt; }
    out.push(x);
  }
  return out;
}

export function tradesFrom(json, mint) {
  return arr(json?.data).map(r => tradeOf(r, mint)).filter(Boolean);
}

/** Several trade lists into one, without duplicates, newest first. */
export function mergeTrades(...lists) {
  const m = new Map();
  for (const l of lists) for (const t of arr(l)) if (t && !m.has(t.id)) m.set(t.id, t);
  return [...m.values()].sort((a, b) => b.t - a.t);
}

/* CoinGecko's name for an address (an exchange, a pool, a known trader), as
   plain text; its placeholder names ("Wallet 1") say nothing and are dropped */
const nameOf = v => {
  const t = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) : '';
  return t && !/^wallet \d+$/i.test(t) ? t : null;
};

/** Top traders and holders: addresses, a number each and CoinGecko's address labels. */
export function topLists(tradersJson, holdersJson) {
  const traders = arr(tradersJson?.data?.attributes?.traders)
    .filter(x => B58.test(x?.address || ''))
    .map(x => ({ a: x.address, realized: num(x.realized_pnl_usd), label: nameOf(x.label || x.name) }));
  const holders = arr(holdersJson?.data?.attributes?.holders)
    .filter(x => B58.test(x?.address || ''))
    .map(x => ({ a: x.address, pct: num(x.percentage), label: nameOf(x.label) }));
  return { traders, holders };
}

/** A wallet: what it holds, how each position did, the swaps behind it. */
export function walletSummary(address, balJson, pnlJson, tradesJson) {
  const b = balJson?.data?.attributes || {};
  const p = pnlJson?.data?.attributes || {};
  const stats = new Map();
  for (const s of arr(p.token_stats)) {
    if (!s?.address) continue;
    stats.set(s.address, {
      realized: num(s.realized_pnl_usd), unrealized: num(s.unrealized_pnl_usd),
      buyUsd: num(s.total_buy_usd), sellUsd: num(s.total_sell_usd),
      buys: num(s.total_buy_count), sells: num(s.total_sell_count), symbol: s.symbol ? decode(s.symbol) : null,
    });
  }
  const holdings = arr(b.balances)
    .filter(h => !h.network || h.network === 'solana')
    .map(h => {
      const st = stats.get(h.address) || {};
      return {
        mint: h.address,
        symbol: decode(h.symbol || '').slice(0, 24),
        name: decode(h.name || '').slice(0, 64),
        value: num(h.value_usd),           // null: CoinGecko could not value it
        price: num(h.price_usd),
        ch24: num(h.h24_price_change_percentage),
        liq: num(h.total_reserve_in_usd),
        unrealized: st.unrealized ?? null,
        realized: st.realized ?? null,
      };
    })
    .sort((x, y) => (y.value ?? -1) - (x.value ?? -1));
  const symbolOf = m => holdings.find(h => h.mint === m)?.symbol || stats.get(m)?.symbol || (m ? m.slice(0, 4) + '…' : '?');
  const swaps = [];
  for (const r of arr(tradesJson?.data)) {
    const a = r?.attributes || {};
    const t = Date.parse(a.block_timestamp || '');
    const from = a.from_token_address, to = a.to_token_address;
    if (!Number.isFinite(t) || (!from && !to)) continue;
    const buy = QUOTES.has(from) ? true : QUOTES.has(to) ? false : a.kind === 'buy';
    const mint = buy ? to : from;
    swaps.push({ t, buy, mint: mint || null, symbol: symbolOf(mint), usd: num(a.volume_in_usd), tx: String(a.tx_hash || '') });
  }
  swaps.sort((x, y) => y.t - x.t);
  let closed = 0, won = 0;
  for (const s of stats.values()) if (s.realized != null && s.sellUsd) { closed += 1; if (s.realized > 0) won += 1; }
  return {
    address,
    value: num(b.total_value_usd),
    holdings: holdings.slice(0, 50),
    realized: num(p.total_realized_pnl_usd),
    unrealized: num(p.total_unrealized_pnl_usd),
    tokens: num(p.total_tokens),
    winShare: closed ? Math.round((won / closed) * 100) : null,   // ZUUM's own reading
    swaps: swaps.slice(0, 30),
  };
}
