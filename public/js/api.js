/* ZUUM's own API (server/index.mjs). The page talks to nothing else. */
const memo = new Map();

export async function api(path, ttl = 30_000) {
  const hit = memo.get(path);
  if (hit && Date.now() - hit.at < ttl) return hit.p;
  const p = fetch(path, { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then(async r => {
    let body = null;
    try { body = await r.json(); } catch { /* not JSON */ }
    if (!r.ok) {
      const e = new Error(body?.error || `ZUUM's server answered ${r.status}.`);
      e.status = r.status; throw e;
    }
    return body;
  });
  memo.set(path, { at: Date.now(), p });
  p.catch(() => memo.delete(path));
  if (memo.size > 200) memo.delete(memo.keys().next().value);
  return p;
}

export const status = () => api('/api/status', 60_000);
export const city = () => api('/api/city', 60_000);
export const cityProgress = () => fetch('/api/city/progress', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
export const field = k => api('/api/field?k=' + k, 60_000);
export const search = q => api('/api/search?q=' + encodeURIComponent(q), 60_000);
export const token = m => api('/api/token/' + m, 120_000);
export const ohlcv = (m, tf) => api(`/api/ohlcv/${m}?tf=${tf}`, 60_000);
export const trades = m => api('/api/trades/' + m, 45_000);
export const candle = (m, tf, t) => api(`/api/candle/${m}?tf=${tf}&t=${t}`, 300_000);
export const top = m => api('/api/top/' + m, 600_000);
export const wallet = a => api('/api/wallet/' + a, 240_000);
/* w: how many windows back (1 is CoinGecko's own week, 15 about 90 days) */
export const history = (a, m, w = 15) => api(`/api/history/${a}?mint=${m}&w=${w}`, 120_000);
