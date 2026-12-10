/* Link previews: what X, Telegram, Discord and the rest show when someone
   posts a ZUUM link. Every page gets ZUUM's own title, description and
   picture. A link crawler asking for a token or a candle gets that token's
   name and, for a candle, its finding, read with the same cached calls the
   page makes and ZUUM's own reading of them (public/lib/inside.js).

   People never wait on this: only crawlers get the token-level text, it has a
   short time limit, and anything that fails falls back to the plain preview. */
import { inside, finding, short, withCandle } from '../public/lib/inside.js';
import { wantedCandle, cardWhen } from '../public/lib/link.js';

const TFMS = { '1m': 60_000, '5m': 300_000, '15m': 900_000, '1h': 3_600_000, '4h': 14_400_000, '1d': 86_400_000 };
const PLAIN = {
  title: 'ZUUM by DigitalDon',
  description: 'Zoom into any Solana candle and see who moved it: every wallet inside, biggest first. Data from CoinGecko.',
};
const BOTS = /bot\b|crawler|spider|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|whatsapp|skypeuripreview|embedly|iframely|pinterest|redditbot|applebot|vkshare|mastodon|bluesky|cardyb|preview/i;

export const isCrawler = ua => BOTS.test(String(ua || ''));

const escAttr = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const pct = v => (v == null || !Number.isFinite(v) ? '' : (v >= 0 ? '+' : '') + v.toFixed(Math.abs(v) < 10 ? 1 : 0) + '%');
function price(v) {
  if (v == null || !Number.isFinite(v) || v <= 0) return '';
  if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return '$' + v.toPrecision(3).replace(/0+$/, '');
}
/* token text is chosen by whoever launched the token: plain characters only */
const plain = s => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim();

/* The title and description for one address. Never throws. Crawlers wait
   several seconds for a page and a candle read in full takes a few, so the
   time limit leaves room for one; people never wait on this. */
export async function previewFor(api, path, search, { timeoutMs = 5000 } = {}) {
  const m = /^\/(t|w)\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/.exec(path);
  if (!m) return PLAIN;
  if (m[1] === 'w') return { title: `Wallet ${short(m[2])} · ZUUM`, description: 'A Solana wallet on ZUUM: its holdings, open and closed PnL, and latest swaps. Data from CoinGecko.' };
  const mint = m[2], want = wantedCandle(search);
  const work = (async () => {
    const tok = await api.token(mint);
    const sym = clip(plain(tok.symbol) || short(mint), 16), name = clip(plain(tok.name), 40);
    const head = name && name.toLowerCase() !== sym.toLowerCase() ? `${sym} (${name})` : sym;
    if (want.at == null) {
      const bits = [price(tok.price), tok.ch24 != null ? `${pct(tok.ch24)} in 24 h` : ''].filter(Boolean).join(', ');
      return { title: `${head} on ZUUM`, description: `${bits ? bits + '. ' : ''}Zoom into any ${sym} candle and see which wallets moved it. Data from CoinGecko.` };
    }
    const tf = want.tf || '1h';
    const [o, tr] = await Promise.all([api.ohlcv(mint, tf), api.trades(mint)]);
    const c = (o.candles || []).find(x => x[0] === want.at);
    if (!c) return { title: `${head} on ZUUM`, description: `Zoom into any ${sym} candle and see which wallets moved it. Data from CoinGecko.` };
    // a real candle of the chart: read it in full, as the page does when it opens
    const full = api.candle ? await api.candle(mint, tf, c[0]).catch(() => null) : null;
    const { trades, meta } = withCandle(tr.trades || [], tr, full);
    const res = inside(c, TFMS[tf], trades, meta);
    return {
      title: `${sym} · ${tf.toUpperCase()} candle · ${cardWhen(c[0], tf)} · ${pct(res.ch * 100)}`,
      description: `${finding(res)} ${res.n} trades inside. ZUUM's reading of CoinGecko data.`,
    };
  })();
  let timer;
  const late = new Promise(done => { timer = setTimeout(() => done(PLAIN), timeoutMs); });
  try { return await Promise.race([work.catch(() => PLAIN), late]); } finally { clearTimeout(timer); }
}

/* The page with its preview tags. `origin` is ZUUM's public address. */
export function withPreview(html, { title, description }, origin, path) {
  const url = origin + path, img = origin + '/og.png';
  const tags = [
    ['property', 'og:type', 'website'], ['property', 'og:site_name', 'ZUUM by DigitalDon'],
    ['property', 'og:title', title], ['property', 'og:description', description], ['property', 'og:url', url],
    ['property', 'og:image', img], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', 'ZUUM by DigitalDon: zoom into any Solana candle and see who moved it'],
    ['name', 'twitter:card', 'summary_large_image'], ['name', 'twitter:title', title],
    ['name', 'twitter:description', description], ['name', 'twitter:image', img],
  ].map(([k, n, v]) => `<meta ${k}="${n}" content="${escAttr(v)}">`).join('\n');
  // replaced by functions: a name with "$'" or "$&" in it is text, never a replacement pattern
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escAttr(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escAttr(description)}">`)
    .replace('<!--preview-->', () => tags);
}

export { PLAIN };
