/* Settings, from the environment only. The CoinGecko key is read here and
   handed to the upstream client; nothing else in the server sees it, and it
   never reaches a response, a log line or the browser. */

const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);
const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);

export function loadConfig(env = process.env) {
  const key = String(env.COINGECKO_API_KEY || '').trim();
  return {
    key,
    demo: !key,                                   // no key: sample data, clearly marked in the UI
    // https only: the key goes to this host in a header
    base: /^https:\/\/[^/?#]+/.test(String(env.COINGECKO_BASE || '')) ? String(env.COINGECKO_BASE).replace(/\/+$/, '') : 'https://pro-api.coingecko.com/api/v3',
    keyHeader: String(env.COINGECKO_KEY_HEADER || 'x-cg-pro-api-key'),
    port: num(env.PORT, 3000),
    origin: String(env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
    dataDir: String(env.DATA_DIR || './data'),
    trustProxy: env.TRUST_PROXY === '1' || !!env.RAILWAY_ENVIRONMENT,
    dailyCredits: num(env.DAILY_CREDIT_CAP, 15000),   // every upstream call counts one
    perMinute: num(env.RATE_PER_MINUTE, 120),          // API requests per visitor per minute
    walletPerMinute: num(env.WALLET_PER_MINUTE, 20),   // wallet scans per visitor per minute
    visitorPerHour: num(env.VISITOR_CREDITS_HOUR, 1000), // credits one visitor's reads may spend in an hour (cache hits are free)
    visitorPerDay: num(env.VISITOR_CREDITS_DAY, 3000),  // and in a UTC day: one visitor can never spend the day's cap
    // the day's credit count and the last city survive a restart (state.mjs): on Railway, or when asked
    persist: env.PERSIST_STATE === '1' || (!!env.RAILWAY_ENVIRONMENT && env.PERSIST_STATE !== '0'),
    cacheBytes: Math.max(8, num(env.CACHE_MB, 96)) * 1024 * 1024, // answers kept in memory, measured as JSON
    recordTokens: list(env.RECORD_TOKENS),             // mints whose trades are kept from day one
    recordEvery: Math.max(60, num(env.RECORD_INTERVAL_S, 180)),
    candlePages: Math.max(1, Math.min(10, num(env.CANDLE_PAGES, 4))), // pages of 300 trades read for one opened candle
    candlePerMinute: num(env.CANDLE_PER_MINUTE, 40),  // opened candles per visitor per minute
    topCategory: /^[a-z0-9-]{2,60}$/.test(String(env.TOP_CATEGORY || '')) ? env.TOP_CATEGORY : 'solana-ecosystem', // the Top list: CoinGecko's category, by market cap
    bigTradeUsd: num(env.BIG_TRADE_USD, 500),          // the second trades read: only trades above this
  };
}
