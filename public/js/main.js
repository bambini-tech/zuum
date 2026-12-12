/* ZUUM by DigitalDon: zoom into any Solana candle and see who moved it.
   Home field → token card → Open chart → the chart in a glass window → anchor a
   candle → scroll in → the candle in 3D, its wallets inside → a wallet's scan. */
import { $, $$, esc, price, pct, usd, short, logoHTML, toast, B58, REDUCED, age } from './dom.js';
import * as API from './api.js';
import { store } from './store.js';
import { water, logoHue } from './water.js';
import { makeField } from './field.js';
import { makeCity } from './city.js';
import { makeChart } from './chart.js';
import { drawMini } from './mini.js';
import { askNick } from './nick.js';
import { makeCinema } from './cinema.js';
import { renderWallet } from './wallet.js';
import { shareCard } from './share.js';
import { makeLoader, notice } from './loader.js';
import { horizons, HORIZON, MIN_BARS } from './ta.js';
import { inside, candlesOf, perCandle, withCandle, candleAt } from '../lib/inside.js';
import { marksOf } from '../lib/history.js';
import { candlePath, wantedCandle } from '../lib/link.js';
import { createRoute } from '../lib/route.js';

const TF = { '1m': 60_000, '5m': 300_000, '15m': 900_000, '1h': 3_600_000, '4h': 14_400_000, '1d': 86_400_000 };
const A = {
  demo: false, list: 'trending', items: [], view: 'home',
  tok: null, tf: TF[store.tf] ? store.tf : '15m', candles: [], tr: null, top: {}, counts: [], vols: [], memo: new Map(), deep: new Map(), fail: new Map(),
  wallet: null, back: null, peek: null, load: 0, unWallet: null,
  fh: new Map(), fmarks: new Map(), fcur: -1,   // followed wallets' trades in this token, and the candles they mark
};

/* ---------- status, footer ---------- */
API.status().then(s => {
  A.demo = !!s.demo; $('#demo').hidden = !A.demo;
  if (A.demo) $('#eye span').textContent = 'Sample data: this server has no CoinGecko key';
  $('#eye').classList.add('intro__eye--on');
  $('#ver').textContent = 'ZUUM v' + s.version;
}).catch(() => {});

/* ---------- the field and the list ---------- */
const field = makeField($('#fcv'), {
  onPick: (t, at) => peek(t, at),
  onHover: m => $$('#rows .row').forEach(r => r.classList.toggle('row--hot', r.dataset.mint === m)),
  listOf: m => { const k = LISTS.find(k => (A.lists[k] || []).includes(m)); return k ? `On ${LIST_NAME[k]} · pick that list to light it` : 'Read by ZUUM'; },
  // the hover card's chart: the chart window's own read, in its timeframe
  mini: (t, cv) => API.ohlcv(t.mint, A.tf).then(d => { if (cv.isConnected && !drawMini(cv, d.candles, A.tf, 40)) cv.remove(); }).catch(() => cv.remove()),
});

/* ---------- the candle city: the home page's skyline (city.js) ---------- */
const city = makeCity($('#scv'), {
  onPick: (t, at, c) => peek(t, at, c),
  // scrolled in over a tower: straight into its candle
  onZuum: (t, c) => dive(t, c),
  onHover: m => $$('#rows .row').forEach(r => r.classList.toggle('row--hot', r.dataset.mint === m)),
  // the hover card's chart: hourly, the city's own timeframe
  mini: (t, cv) => API.ohlcv(t.mint, '1h').then(d => { if (cv.isConnected && !drawMini(cv, d.candles, '1h', 36)) cv.remove(); }).catch(() => cv.remove()),
});
const focusHome = m => { field.focus(m); city.focus(m); };

/* ---------- the dive: from a tower of the city into its candle, one camera move ----------
   The push hands over to a flight: the city falls away into light while the
   tower glides to the middle and grows. Behind it, the window opens unseen
   and reads the candle. When both are ready the window fades in and the
   tower itself grows into the glass candle (cinema's start rect). If the
   candle cannot open, the window shows the chart with the reason. */
let diveFlight = null, diveOut = 0;
function dive(t, c) {
  if (A.diving) return;
  closePeek(); A.tf = c.tf; A.diving = true;
  document.body.classList.add('diving', 'dive-hold');
  city.say('Reading the candle from CoinGecko');
  diveFlight = city.fly();
  openToken(t, { at: c.t0 }).finally(endDive);
}
/* the tower's body on screen, in the candle view's own coordinates */
function diveStart() {
  const r = city.diveRect(), b = cview.querySelector('canvas')?.getBoundingClientRect();
  return r && b && b.width ? [r.x - b.left, r.y - b.top, r.w, r.h] : null;
}
function endDive() {
  if (!A.diving) return;
  A.diving = false; diveFlight = null;
  document.body.classList.remove('dive-hold');
  if (win.hidden) { document.body.classList.remove('diving'); return; }
  document.body.classList.add('win-open'); win.classList.add('win--dive');
  clearTimeout(diveOut);
  // win--dive stays until the window closes: taking it off would replay the window's own entrance
  diveOut = setTimeout(() => document.body.classList.remove('diving'), 900);
}
A.home = store.home;
function setHome(k) {
  A.home = k; store.setHome(k);
  document.body.classList.toggle('home-field', k === 'field');
  $$('#hview .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.home === k)));
  $('#tip').hidden = true; $('#csrcp').hidden = true; $('#csrc').setAttribute('aria-expanded', 'false');
  field.relayout(); city.relayout(); homeLoad();
}
$('#hview').addEventListener('click', e => { const b = e.target.closest('[data-home]'); if (b) setHome(b.dataset.home); });
const utc = t => new Date(t).toISOString().slice(11, 16);

/* ---------- the home's loader: the DigitalDon mark over the empty middle ----------
   It says what is being read right now. For the city those are the server's
   real build steps (/api/city/progress), so the figure is true progress. */
const HL = makeLoader($('#cload'), { size: 'lg', veil: false });
const PHASE = {
  pools: () => ['Finding the busiest Solana pools on CoinGecko', 8],
  candles: (n, of) => [`Reading hourly candles · ${n} of ${of} pools`, 10 + 62 * (of ? n / of : 0)],
  trades: (n, of) => [`Reading every trade of the biggest candles · ${n} of ${of}`, 74 + 20 * (of ? n / of : 0)],
  done: () => ['Raising the city', 97],
};
let cityWait = false, listWait = false, cityStep = null;
function homeLoad() {
  const onCity = A.home === 'city', busy = onCity ? cityWait && !city.doc : listWait && !A.items.length;
  if (!busy) { if (HL.on) HL.done(); return; }
  const b = city.box(), h = $('#cload');
  h.style.left = b.left + 'px'; h.style.top = b.top + 'px'; h.style.width = (b.right - b.left) + 'px'; h.style.height = (b.bot - b.top) + 'px';
  const [label, to] = onCity ? (PHASE[cityStep?.step] || (() => ['Building the city from CoinGecko', 6]))(cityStep?.n || 0, cityStep?.of || 0) : ['Reading Solana tokens from CoinGecko', 90];
  HL.show(label, {
    to, rate: onCity ? 0.09 : 0.03, after: 6000,
    note: onCity ? 'Built once from CoinGecko for everyone: the pools, 30 hourly charts and every trade of the biggest candles.' : 'CoinGecko is taking longer than usual.',
  });
}
addEventListener('resize', () => { if (HL.on) homeLoad(); });
async function watchBuild() {
  while (cityWait) {
    if (!document.hidden) {
      const p = await API.cityProgress();
      if (!cityWait) return;
      if (p?.building) { cityStep = p; homeLoad(); }
    }
    await new Promise(r => setTimeout(r, 1000));
  }
}

let cityFailed = false;
function loadCity() {
  if (!city.doc) { cityWait = true; cityStep = null; setTimeout(() => { if (cityWait) { homeLoad(); watchBuild(); } }, 150); }
  return API.city().then(d => {
    cityWait = false; cityFailed = false; city.set(d); homeLoad();
    // the server's counts, as numbers only: nothing else can land in this markup
    const s = Object.fromEntries(['pools', 'ohlcv', 'trades', 'stars', 'wallets'].map(k => [k, Number(d.src?.[k]) || 0]));
    $('#csrc').innerHTML = `<b>Built ${esc(utc(d.at))} UTC from CoinGecko</b><span>${s.pools} pools · ${s.ohlcv} hourly charts · ${s.trades.toLocaleString('en-US')} trades read in the ${s.stars} biggest candles</span><i aria-hidden="true">ⓘ</i>`;
    $('#csrcp').innerHTML = `<p class="csrcp__h">How CoinGecko's on-chain API builds this city</p>`
      + `<p class="csrcp__s">${d.demo ? 'Sample data: this server has no CoinGecko key. The build is the same.' : 'Rebuilt on ZUUM\'s server every 30 minutes: one copy for every visitor, so looking costs no credits.'}</p><ol class="csrcp__l">`
      + `<li><b>The pools</b><code>/onchain/networks/solana/trending_pools</code><code>/onchain/pools/megafilter</code><span>What Solana trends on, and pools with a good GeckoTerminal score, real liquidity and volume. The ${s.pools} busiest stand in the city.</span></li>`
      + `<li><b>Their hourly candles</b><code>/onchain/networks/solana/tokens/{token}/ohlcv/hour</code><span>${s.ohlcv} tokens, the last 24 hours: every tower is one of these candles.</span></li>`
      + `<li><b>Every trade of the biggest candles</b><code>/onchain/networks/solana/tokens/{token}/trades/range</code><span>${s.trades.toLocaleString('en-US')} trades by ${s.wallets} wallets in ${s.stars} candles, page by page: who moved them, the boats, the crown floors.</span></li>`
      + `<li><b>Who the wallets are</b><code>/onchain/networks/solana/tokens/{token}/top_traders</code><code>…/top_holders</code><span>CoinGecko's names for the addresses: exchanges, pools, known traders.</span></li></ol>`;
  }).catch(e => {
    cityWait = false; homeLoad(); cityFailed = true;
    $('#csrc').innerHTML = `<b>The city did not load</b><span>${esc(e.message)} · Try again</span>`;
  });
}
$('#csrc').addEventListener('click', () => {
  if (cityFailed) { $('#csrc').innerHTML = '<b>Building the city from CoinGecko…</b>'; loadCity(); return; }
  const p = $('#csrcp'), open = p.hidden; p.hidden = !open; $('#csrc').setAttribute('aria-expanded', String(open));
});
document.addEventListener('pointerdown', e => { if (!$('#csrcp').hidden && !e.target.closest('#csrcp, #csrc')) { $('#csrcp').hidden = true; $('#csrc').setAttribute('aria-expanded', 'false'); } });

function rowHTML(t, sel) {
  return `<button class="row" data-mint="${esc(t.mint)}" aria-current="${sel === t.mint}">${logoHTML(t)}`
    + `<span class="row__t"><span class="row__s">${esc(t.symbol)}</span><span class="row__n">${Number(t.rank) > 0 ? `<span class="row__rk">#${Number(t.rank)}</span>` : ''}${esc(t.name)}</span></span>`
    + `<span class="row__v"><span class="row__p">$${price(t.price)}</span><span class="row__c ${t.ch24 >= 0 ? 'up' : 'dn'}">${pct(t.ch24)}</span></span></button>`;
}
const LISTS = ['trending', 'top', 'new', 'tail', 'gainers'];
const LIST_NAME = { trending: 'Trending', top: 'Top', new: 'New', tail: 'Long tail', gainers: 'Gainers' };
/* Every list read so far, as one pool: the field draws all of it, the list
   picked lit and the rest faint around it. */
A.pool = new Map(); A.lists = {};
function remember(k, items) {
  A.lists[k] = items.map(t => t.mint);
  for (const t of items) A.pool.set(t.mint, { ...(A.pool.get(t.mint) || {}), ...t });
}
const paint = () => { field.set([...A.pool.values()], (A.lists[A.list] || []).slice(0, A.list === 'top' ? 30 : 24)); pulse(); };

/* ---------- the pulse: the picked list, read as a whole ---------- */
function pulse() {
  const el = $('#pulse'), ts = (A.lists[A.list] || []).map(m => A.pool.get(m)).filter(Boolean);
  if (!ts.length) { el.innerHTML = ''; return; }
  const sum = k => ts.reduce((s, t) => s + (Number.isFinite(t[k]) ? t[k] : 0), 0);
  const ch = ts.filter(t => Number.isFinite(t.ch24)), up = ch.filter(t => t.ch24 >= 0).length, dn = ch.length - up;
  const buys = sum('buys'), sells = sum('sells'), flow = buys + sells ? buys / (buys + sells) : null;
  const best = (f, ok = () => true) => ts.filter(ok).reduce((a, t) => (a == null || f(t) > f(a) ? t : a), null);
  const mover = best(t => Math.abs(t.ch24 ?? 0), t => Number.isFinite(t.ch24));
  const busy = best(t => (t.vol24 || 0) / Math.max(t.liq || 0, 2e4), t => t.vol24 > 0);
  const young = best(t => -Date.parse(t.created), t => !!t.created && Number.isFinite(Date.parse(t.created)));
  const split = (a, b, la, lb) => `<div class="pulse__bar" role="img" aria-label="${la}, ${lb}"><i class="pulse__a" data-w="${a / (a + b || 1)}"></i><i class="pulse__b"></i></div><div class="pulse__lg"><span>${la}</span><span>${lb}</span></div>`;
  const lead = (t, k, v) => t ? `<button class="pulse__ld" data-mint="${esc(t.mint)}">${logoHTML(t)}<span class="pulse__lk">${k}</span><span class="pulse__ls">${esc(t.symbol)}</span><span class="pulse__lv">${v}</span></button>` : '';
  el.innerHTML = `<div class="ph"><h2>Pulse · ${esc(LIST_NAME[A.list])}</h2><span class="cnt">${ts.length} tokens</span></div>`
    + `<div class="pulse__body">`
    + `<div class="pulse__fig"><div><b>${usd(sum('vol24'))}</b><i>Volume 24h</i></div><div><b>${usd(sum('liq'))}</b><i>Liquidity</i></div></div>`
    + (ch.length ? `<p class="pulse__k">Up or down on the day</p>` + split(up, dn, `${up} up`, `${dn} down`) : '')
    + (flow != null ? `<p class="pulse__k">Buys against sells, 24 h</p>` + split(buys, sells, `${Math.round(flow * 100)}% buys`, `${Math.round((1 - flow) * 100)}% sells`) : '')
    + `<div class="pulse__lds">`
    + lead(mover, 'Biggest move', `<span class="${mover?.ch24 >= 0 ? 'up' : 'dn'}">${pct(mover?.ch24)}</span>`)
    + lead(busy, 'Most turnover', busy ? `${((busy.vol24 || 0) / Math.max(busy.liq || 0, 2e4)).toFixed(1)}× liq.` : '')
    + lead(young, 'Youngest pool', young ? age(young.created) : '')
    + `</div></div>`;
  // bar widths through the CSSOM (the page allows no inline styles)
  for (const i of el.querySelectorAll('.pulse__a')) i.style.flexGrow = String(Math.max(0.02, Math.min(0.98, +i.dataset.w)));
  for (const i of el.querySelectorAll('.pulse__b')) i.style.flexGrow = String(1 - Math.max(0.02, Math.min(0.98, +i.previousElementSibling.dataset.w)));
}
$('#pulse').addEventListener('click', e => {
  const b = e.target.closest('[data-mint]'); if (!b) return;
  const t = A.pool.get(b.dataset.mint); if (t) peek(t, { row: b.getBoundingClientRect(), left: true });
});
$('#pulse').addEventListener('pointerover', e => { const b = e.target.closest('[data-mint]'); focusHome(b ? b.dataset.mint : null); });
$('#pulse').addEventListener('pointerleave', () => focusHome(null));
let others = false;
function readOthers() {
  if (others) return; others = true;
  // the rest of the field, one list after another, so the lit one comes first
  LISTS.filter(k => k !== A.list).reduce((p, k) => p.then(() => API.field(k).then(d => { remember(k, d.items || []); paint(); }).catch(() => {})), Promise.resolve());
}
async function loadList(k) {
  A.list = k; store.setList(k);
  $$('#lists .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.list === k)));
  $('#rows').innerHTML = '<div class="skel"></div>'.repeat(8);
  listWait = true; setTimeout(() => { if (listWait) homeLoad(); }, 150);
  try {
    const d = await API.field(k);
    if (A.list !== k) return;
    A.items = d.items || [];
    $('#rows').innerHTML = A.items.length ? A.items.map(t => rowHTML(t, A.peek?.mint)).join('') : '<p class="empty">Nothing on this list right now.</p>';
    remember(k, A.items); paint(); readOthers();
    if (d.stale) toast('CoinGecko is slow to answer: showing the last list ZUUM read.');
  } catch (e) {
    $('#rows').innerHTML = `<p class="empty">${esc(e.message)}</p>`;
  } finally {
    if (A.list === k) { listWait = false; homeLoad(); }
  }
}
$('#lists').addEventListener('click', e => { const b = e.target.closest('[data-list]'); if (b) loadList(b.dataset.list); });
$('#rows').addEventListener('pointerover', e => { const b = e.target.closest('[data-mint]'); focusHome(b ? b.dataset.mint : null); });
$('#rows').addEventListener('pointerleave', () => focusHome(null));
$('#rows').addEventListener('click', e => {
  const b = e.target.closest('[data-mint]'); if (!b) return;
  const t = A.items.find(x => x.mint === b.dataset.mint); if (!t) return;
  const r = b.getBoundingClientRect(); peek(t, { row: r });
});

/* ---------- watchlist and recent ---------- */
function side() {
  const row = (t, rm) => `<div class="row row--s" data-mint="${esc(t.mint)}" role="button" tabindex="0">${logoHTML(t)}<span class="row__t"><span class="row__s">${esc(t.symbol)}</span><span class="row__n">${esc(t.name)}</span></span><span></span>`
    + (rm ? `<button class="row__x" data-unwatch="${esc(t.mint)}" aria-label="Remove ${esc(t.symbol)} from the watchlist">×</button>` : '<span></span>') + '</div>';
  $('#wcount').textContent = store.watch.length || '';
  $('#watch').innerHTML = store.watch.length ? store.watch.map(t => row(t, true)).join('') : '<p class="empty">Watch a token from its card and it waits here.</p>';
  $('#fcount').textContent = store.wallets.length || '';
  $('#wallets').innerHTML = store.wallets.length ? store.wallets.map(w => {
    const nk = store.nick(w.a), sub = [nk ? short(w.a) : w.label || 'Wallet', nk ? w.label : null, w.value != null ? usd(w.value) : null].filter(Boolean).join(' · ');
    return `<div class="row row--s row--w${nk ? ' row--nk' : ''}" data-wallet="${esc(w.a)}" role="button" tabindex="0" aria-label="Scan wallet ${esc(nk || short(w.a))}">`
      + `<span class="logo wmark" aria-hidden="true">${esc((nk || w.a).slice(0, 2))}</span><span class="row__t"><span class="row__s${nk ? '' : ' mono'}">${esc(nk || short(w.a))}</span><span class="row__n">${esc(sub)}</span></span>`
      + `<button class="row__x row__nk" data-renick="${esc(w.a)}" aria-label="Nickname ${esc(nk || short(w.a))}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8M3 10.2 10.9 2.3a1 1 0 0 1 1.4 0l1.4 1.4a1 1 0 0 1 0 1.4L5.8 13 2.5 13.5 3 10.2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>`
      + `<button class="row__x" data-unfollow="${esc(w.a)}" aria-label="Stop following ${esc(nk || short(w.a))}">×</button></div>`;
  }).join('')
    : '<p class="empty">Follow a wallet from a candle or its scan and it waits here. Rings mark its candles on every chart.</p>';
  $('#recent').innerHTML = store.recent.length ? store.recent.map(t => row(t, false)).join('') : '<p class="empty">Tokens you scan show up here.</p>';
  $('#clr').hidden = !store.recent.length;
}
$('#sidepane').addEventListener('click', e => {
  const x = e.target.closest('[data-unwatch]');
  if (x) { store.unwatch(x.dataset.unwatch); side(); return; }
  const u = e.target.closest('[data-unfollow]');
  if (u) { store.unfollow(u.dataset.unfollow); side(); followRings(); if (cinema.on) cinema.refollow(); return; }
  const rn = e.target.closest('[data-renick]');
  if (rn) { renick(rn.dataset.renick); return; }
  const wr = e.target.closest('[data-wallet]');
  if (wr) { openWallet(wr.dataset.wallet, null); return; }
  const r = e.target.closest('[data-mint]'); if (!r) return;
  const t = [...store.watch, ...store.recent].find(q => q.mint === r.dataset.mint);
  if (t) openToken(t);
});
$('#sidepane').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.row')) e.target.click(); });
$('#clr').addEventListener('click', () => { store.clearRecent(); side(); });
$('#watchbtn').addEventListener('click', () => { const on = document.body.classList.toggle('side'); $('#watchbtn').setAttribute('aria-pressed', String(on)); field.relayout(); city.relayout(); });

/* ---------- search: a name, a symbol, a mint or a wallet ---------- */
let qT = 0, qN = 0, sItems = [], sFor = '';
const sres = $('#sres'), q = $('#q');
q.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(runSearch, 260); });
q.addEventListener('focus', () => { if (q.value.trim().length >= 2) runSearch(); });
q.addEventListener('keydown', e => {
  if (e.key === 'Escape') { q.blur(); sres.hidden = true; }
  if (e.key === 'Enter') { e.preventDefault(); enterSearch(); }
  if (e.key === 'ArrowDown') { const f = sres.querySelector('button'); if (f) { e.preventDefault(); f.focus(); } }
});
sres.addEventListener('keydown', e => {
  const bs = $$('button', sres), i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' && i < bs.length - 1) { e.preventDefault(); bs[i + 1].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? bs[i - 1] : q).focus(); }
  if (e.key === 'Escape') { sres.hidden = true; q.focus(); }
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#search')) sres.hidden = true; });
/* Enter: the first result for what is typed now, never a list still showing
   an earlier search; a pasted address opens its token, else its wallet. */
async function enterSearch() {
  clearTimeout(qT);
  const s = q.value.trim();
  if (s.length < 2) return;
  if (sFor !== s) { await runSearch(); if (q.value.trim() !== s || sFor !== s) return; }
  (sres.querySelector('[data-pick]') || sres.querySelector('[data-wallet]'))?.click();
}
async function runSearch() {
  clearTimeout(qT);
  const s = q.value.trim(), n = ++qN;
  if (s.length < 2) { sres.hidden = true; sFor = ''; return; }
  sres.hidden = false; sres.innerHTML = '<div class="skel"></div><div class="skel"></div>';
  try {
    const d = await API.search(s);
    if (n !== qN) return;
    sItems = d.items || [];
    let h = sItems.map((t, k) => rowHTML(t).replace('class="row"', `class="row" data-pick="${k}"`)).join('');
    if (B58.test(s)) h += `<button class="row" data-wallet="${esc(s)}"><span class="logo" aria-hidden="true">◎</span><span class="row__t"><span class="row__s">Scan this wallet</span><span class="row__n mono">${esc(short(s))}</span></span><span class="row__v"><span class="lbl">Wallet</span></span></button>`;
    sres.innerHTML = h || `<p class="empty">No Solana token matches “${esc(s)}”. Try a symbol, a name, or paste a mint or wallet address.</p>`;
    sFor = s;
  } catch (e) {
    if (n !== qN) return;
    sFor = s;
    sres.innerHTML = (B58.test(s) ? `<button class="row" data-wallet="${esc(s)}"><span class="logo" aria-hidden="true">◎</span><span class="row__t"><span class="row__s">Scan this wallet</span><span class="row__n mono">${esc(short(s))}</span></span><span></span></button>` : '') + `<p class="empty">${esc(e.message)}</p>`;
  }
}
sres.addEventListener('click', e => {
  const w = e.target.closest('[data-wallet]'), b = e.target.closest('[data-pick]');
  if (!w && !b) return;
  // a pick ends the search: no late result or pending keystroke opens the list again
  clearTimeout(qT); qN += 1;
  if (w) { sres.hidden = true; q.value = ''; openWallet(w.dataset.wallet, null); return; }
  const t = sItems[+b.dataset.pick]; sres.hidden = true; q.blur(); if (t) openToken(t);
});

/* ---------- the token card ---------- */
const pk = $('#peek');
/* `candle`: the candle the card was opened from (a tower in the city), or,
   with the city on, the token's biggest candle there. It adds Zuum into the
   candle, which opens the chart straight into it. */
async function peek(t, at, candle) {
  if (candle === undefined && A.home === 'city' && win.hidden) candle = city.bestOf(t.mint);
  A.peek = t; A.peekCandle = candle || null; $$('#rows .row').forEach(r => r.setAttribute('aria-current', String(r.dataset.mint === t.mint)));
  const w = store.watching(t.mint);
  pk.innerHTML = `<div class="pk__h">${logoHTML(t, 'lg')}<div><div class="pk__s">${esc(t.symbol)}</div><span class="pk__n">${esc(t.name)}</span></div><button class="chip chip--x" data-p="close" aria-label="Close">✕</button></div>`
    + `<div class="pk__p"><b>$${price(t.price)}</b><span class="${t.ch24 >= 0 ? 'up' : 'dn'}">${pct(t.ch24)} 24h</span></div>`
    + `<canvas class="pk__mini" aria-label="${esc(A.tf.toUpperCase())} chart, newest candles"></canvas>`
    + `<div class="pk__ta" data-f="ta"><span class="pk__tak">TA</span><span class="pk__tav">Reading…</span></div>`
    + `<div class="facts"><div><b>${usd(t.mcap)}</b><i>Market cap</i></div><div><b>${usd(t.liq)}</b><i>Liquidity</i></div><div><b>${usd(t.vol24)}</b><i>Volume 24h</i></div>`
    + `<div><b data-f="age">${age(t.created)}</b><i>Age</i></div><div><b data-f="gt">…</b><i>GT score</i></div><div><b data-f="top10">…</b><i>Top 10 hold</i></div>`
    + `<div><b data-f="holders">…</b><i>Holders</i></div><div><b data-f="mint">…</b><i>Mint auth.</i></div><div><b data-f="freeze">…</b><i>Freeze auth.</i></div></div>`
    + (candle ? `<button class="btn pk__z" data-p="zuum"><span class="pk__zt">Zuum into the candle</span><span class="pk__zm">1H · ${esc(utc(candle.t0))} UTC · <b class="${candle.ch >= 0 ? 'up' : 'dn'}">${pct(candle.ch * 100)}</b></span></button>` : '')
    + `<div class="pk__b"><button class="btn" data-p="scan">Open chart</button><button class="btn btn--ghost" data-p="watch" aria-pressed="${w}">${w ? '★ Watching' : '☆ Watch'}</button></div>`
    + `<p class="pk__m">Market data and safety facts from CoinGecko · GeckoTerminal.</p>`;
  pk.hidden = false;
  place(at);
  const mint = t.mint;
  API.token(mint).then(d => {
    if (A.peek?.mint !== mint || !d) return;
    const s = d.safety || {}, set = (k, v) => { const el = pk.querySelector(`[data-f="${k}"]`); if (el) el.textContent = v; };
    set('gt', s.gtScore != null ? Math.round(s.gtScore) : '–');
    set('top10', s.top10 != null ? Math.round(s.top10) + '%' : '–');
    set('mint', s.mintAuthority == null ? '–' : s.mintAuthority ? 'Active' : 'Renounced');
    set('freeze', s.freezeAuthority == null ? '–' : s.freezeAuthority ? 'Active' : 'Renounced');
    set('holders', s.holders != null ? Math.round(s.holders).toLocaleString('en-US') : '–');
    if (d.created) set('age', age(d.created));
    A.peek = { ...t, ...d, logo: t.logo || d.logo };
  }).catch(() => { if (A.peek?.mint === mint) ['gt', 'top10', 'mint', 'freeze', 'holders'].forEach(k => { const el = pk.querySelector(`[data-f="${k}"]`); if (el) el.textContent = '–'; }); });
  // the chart in miniature: the same candles Open chart opens with
  const mc = pk.querySelector('.pk__mini');
  const tl = pk.querySelector('[data-f="ta"]');
  API.ohlcv(mint, A.tf).then(d => { if (A.peek?.mint === mint && mc.isConnected && !drawMini(mc, d.candles, A.tf, 60)) mc.remove(); }).catch(() => mc.remove());
  // the technical read on both horizons, in one line
  readHorizons(t).then(r => {
    if (A.peek?.mint !== mint || !tl.isConnected) return;
    const one = (k, n) => (r[k].ok ? `${n} <b>${r[k].score}</b> ${esc(r[k].v)}` : `${n} –`);
    if (!r.short.ok && !r.long.ok) { tl.remove(); return; }
    tl.querySelector('.pk__tav').innerHTML = `${one('short', 'Short')} · ${one('long', 'Long')}`;
  });
}
function place(at) {
  if (innerWidth < 720) return; // the phone pins it above the sheet (CSS)
  const W = innerWidth, H = innerHeight, w = pk.offsetWidth || 340, h = pk.offsetHeight || 360;
  let x, y;
  if (at?.row && at.left) { x = at.row.left - w - 16; y = at.row.top - 20; }
  else if (at?.row) { x = at.row.right + 16; y = at.row.top - 20; }
  else if (at) { x = at.x + at.r + 18; y = at.y - h / 2; if (x + w > W - 300) x = at.x - at.r - 18 - w; }
  else { x = (W - w) / 2; y = (H - h) / 2; }
  pk.style.left = Math.max(16, Math.min(W - w - 16, x)) + 'px';
  pk.style.top = Math.max(72, Math.min(H - h - 48, y)) + 'px';
}
function closePeek() { pk.hidden = true; A.peek = null; $$('#rows .row').forEach(r => r.setAttribute('aria-current', 'false')); }
pk.addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b || !A.peek) return;
  if (b.dataset.p === 'close') closePeek();
  else if (b.dataset.p === 'scan') openToken(A.peek);
  else if (b.dataset.p === 'zuum' && A.peekCandle) { const c = A.peekCandle; A.tf = c.tf; openToken(A.peek, { at: c.t0 }); }
  else if (b.dataset.p === 'watch') { const on = store.toggleWatch(A.peek); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '★ Watching' : '☆ Watch'; side(); }
});

/* ---------- the chart window ---------- */
const acts = $('#cacts'), win = $('#win'), chartEl = $('#chart'), cview = $('#cview'), wview = $('#wview'), hint = $('#hint'), cstate = $('#cstate');
/* One loader for the window: the mark fills while a read is out. Each read
   takes a turn number, so only the newest one ends it. */
const WL = makeLoader($('.wb'));
let turn = 0;
const wait = (label, o = {}) => { WL.show(label, { restart: true, ...o }); return ++turn; };
const ready = k => (k === turn ? WL.done() : Promise.resolve());
const unwait = k => { if (k === turn) WL.hide(); };
/* a state in the chart's place, with a way to try again */
function chartState(title, text, retry) {
  cstate.hidden = false; cstate.innerHTML = notice(title, text, retry ? 'Try again' : '');
  A.retry = retry || null; hint.hidden = true; acts.hidden = true;
}
$('.wb').addEventListener('click', e => { if (e.target.closest('[data-retry]') && A.retry) { const r = A.retry; A.retry = null; r(); } });
const chart = makeChart($('#ccv'), {
  openable: i => openable(i),
  // zone names sit right of the read's card when it stands beside the chart
  tagX: () => { const b = $('#ta'); return b.hidden || b.offsetWidth > b.parentElement.offsetWidth / 2 ? 12 : b.offsetLeft + b.offsetWidth + 10; },
  trades: i => A.counts[i] || 0,
  notOpenable: () => toast('Nothing was traded in this candle.'),
  onAnchor: i => { setHint(); if (i != null) soon(i); },
  onOpen: (i, rect) => openCandle(i, rect),
  hint: () => setHint(),
});
/* Every candle with volume opens: its trades are read in full when it does. */
const openable = i => (A.counts[i] || 0) > 0 || (A.candles[i]?.[5] || 0) > 0;
function setHint() {
  const i = chart.anchor, ok = i != null && openable(i);
  const touch = matchMedia('(pointer: coarse)').matches;
  hint.textContent = i == null ? (touch ? 'Pinch to zoom · tap a candle' : 'Scroll to zoom · drag to pan · click a candle to anchor it')
    : ok ? (touch ? 'Anchored · pinch in or tap Open' : 'Anchored · scroll in, double-click or press Enter to open it')
      : 'Anchored · nothing traded in this candle';
  acts.hidden = !A.candles.length;
  $('#openc').hidden = !ok;
}
/* The candle with the most volume on the chart: one click to the most
   telling candle. */
function busiest() {
  let best = -1, bv = 0;
  A.candles.forEach((c, i) => { if (c[5] > bv) { bv = c[5]; best = i; } });
  return best;
}

/* ---------- a candle read in full ----------
   /api/candle reads every trade between a candle's open and close from
   CoinGecko's trades-in-a-range endpoint. It starts as soon as a candle is
   anchored, so the read is usually done before the scroll in ends. */
const deepKey = c => A.tf + ':' + c[0];
function readCandle(i) {
  const c = A.candles[i]; if (!c || !A.tok) return Promise.resolve(null);
  const k = deepKey(c), have = A.deep.get(k);
  if (have) return have.then ? have : Promise.resolve(have);
  const n = A.load;
  A.fail.delete(k);
  const p = API.candle(A.tok.mint, A.tf, c[0]).then(d => {
    if (n !== A.load || !A.tr) return null;
    A.deep.set(k, d);
    // its trades join the token's, so Follow and the dots see them too
    A.tr = { ...A.tr, trades: withCandle(A.tr.trades, {}, d).trades };
    countTrades(); chart.draw(); followRings();
    return d;
  }, e => { A.deep.delete(k); if (n === A.load) { A.fail.set(k, e.message); A.memo.delete(k); } throw e; });
  A.deep.set(k, p);
  return p;
}
let soonT = 0;
/* a candle the newest trades already cover in full needs no read of its own */
const needsRead = i => { const r = A.candles[i] && resOf(i); return !!r && (r.loading || r.state !== 'all') && openable(i); };
/* before Cinema shows a candle: start its read, so it shows as reading
   rather than empty, and the next one in the direction of travel */
function prepare(i, d = 0) {
  if (needsRead(i)) readCandle(i).catch(() => {});
  if (d && needsRead(i + d)) readCandle(i + d).catch(() => {});
}
const soon = i => { clearTimeout(soonT); soonT = setTimeout(() => { if (chart.anchor === i && needsRead(i)) readCandle(i).catch(() => {}); }, 280); };
const cinema = makeCinema(cview, {
  at: i => resOf(i),
  count: () => A.candles.length,
  candle: i => A.candles[i],
  sym: () => A.tok?.symbol || '',
  tf: () => A.tf,
  stack: () => store.stack,
  setStack: s => store.setStack(s),
  trader: a => (A.top.traders || []).find(x => x.a === a),
  reach: a => candlesOf(a, A.candles, TF[A.tf], A.tr?.trades || []).size,
  // one wallet's trades in this token, for the history beside the candle
  history: a => API.history(a, A.tok.mint),
  range: () => (A.candles.length ? [A.candles[0][0], A.candles[A.candles.length - 1][0] + TF[A.tf]] : [0, 0]),
  tfMs: () => TF[A.tf],
  candleAt: t => candleAt(A.candles, TF[A.tf], t),
  followed: a => store.followed(a),
  nameOf: a => store.nick(a),
  onNick: a => renick(a),
  onFollow: (a, label) => follow(a, { label }),
  onScan: a => openWallet(a, 'candle'),
  prepare: (i, d) => prepare(i, d),
  retry: i => { const c = A.candles[i]; if (c) A.fail.delete(deepKey(c)); A.memo.clear(); fillIn(i); if (cinema.on) cinema.refresh(); },
  onStep: i => { chart.state.anchor = i; crumbs(); here(i); placeAt(true); fillIn(i); },
  onShare: () => openShare(),
  onExit: () => { here(null); cview.hidden = true; chartEl.classList.remove('off'); A.view = 'chart'; chart.anchorAt(cinema.i); setHint(); crumbs(); placeAt(); },
});
function resOf(i) {
  const c = A.candles[i]; if (!c || !A.tr) return null;
  const k = deepKey(c), d = A.deep.get(k);
  if (d && d.then) return { ...inside(c, TF[A.tf], A.tr.trades, A.tr, A.top), loading: true };
  if (!A.memo.has(k)) A.memo.set(k, inside(c, TF[A.tf], A.tr.trades, d ? withCandle([], A.tr, d).meta : A.tr, A.top));
  const r = A.memo.get(k), f = !d && A.fail.get(k);
  return f && r.state !== 'all' ? { ...r, failed: f } : r;
}
/* Follow: the wallet joins Wallets on the home page, and rings mark the
   candles it traded on every chart. */
function follow(a, info) {
  const on = store.toggleFollow(a, info), name = store.nick(a) || short(a);
  side(); followRings();
  if (on) followScan([a]);
  if (!on) { toast(`Stopped following ${name}.`); return on; }
  // a new wallet on the list: offer it a name of its own
  if (!store.nick(a)) {
    askNick(a, { title: 'Following. Give it a nickname?', skip: 'Not now' }).then(n => {
      if (n) { store.setNick(a, n); nicked(); }
      toast(`Following ${store.nick(a) || short(a)}: it waits under Wallets on the home page, and rings mark its candles on every chart.`);
    });
  } else toast(`Following ${name}: it waits under Wallets on the home page, and rings mark its candles on every chart.`);
  return on;
}
/* give a wallet a nickname, or change or remove it */
async function renick(a) {
  const n = await askNick(a, { current: store.nick(a) || '' });
  if (n === undefined) return;
  const got = store.setNick(a, n);
  nicked();
  toast(got ? `${short(a)} is now “${got}”.` : `Nickname removed from ${short(a)}.`);
}
/* a nickname changed: every place that shows wallets follows */
function nicked() {
  side(); crumbs();
  if (A.view === 'wallet' && A.wallet) { document.title = `${store.nick(A.wallet) || 'Wallet ' + short(A.wallet)} · ZUUM`; A.renameWallet?.(); }
  if (cinema.on) cinema.refollow();
}
function followRings() {
  const marks = new Map(), add = (i, a) => { const l = marks.get(i) || []; if (!l.includes(a)) l.push(a); marks.set(i, l); };
  if (A.tr) for (const w of store.wallets) for (const i of candlesOf(w.a, A.candles, TF[A.tf], A.tr.trades)) add(i, w.a);
  for (const [a, trades] of A.fh) if (store.followed(a)) for (const i of marksOf(trades, A.candles, TF[A.tf], candleAt).keys()) add(i, a);
  A.fmarks = marks;
  chart.setFollow(new Set(marks.keys()));
  const who = new Set([...marks.values()].flat()), fw = $('#fwhere');
  fw.hidden = !who.size || !A.candles.length;
  if (who.size) fw.innerHTML = `◎ ${who.size} <span class="cacts__fl">followed wallet${who.size > 1 ? 's' : ''} traded ${esc(A.tok?.symbol || 'this token')}</span><span class="cacts__fs">followed</span>`;
}
/* Each followed wallet's own trades in this token (CoinGecko's trades by
   wallet, filtered by token): its candles light up on the chart even where
   the newest trades do not reach. At most 12 wallets a chart; the answers
   are shared through ZUUM's cache. */
function followScan(only = null) {
  const mint = A.tok?.mint, n = A.load; if (!mint) return;
  // as far back as the chart reaches: the last week, then 6-day windows, at most 3 a wallet
  const back = A.candles.length ? Date.now() - A.candles[0][0] : 0, w = Math.min(3, 1 + Math.max(0, Math.ceil((back - 7 * 86_400_000) / (6 * 86_400_000))));
  for (const a of only || store.wallets.slice(0, 12).map(w => w.a)) {
    API.history(a, mint, w).then(d => { if (n === A.load && A.tok?.mint === mint) { A.fh.set(a, d.trades || []); followRings(); } }).catch(() => {});
  }
}
/* the next candle a followed wallet traded, newest first: opened with that
   wallet selected and its history beside it */
async function nextFollowed() {
  const idx = [...A.fmarks.keys()].sort((x, y) => y - x); if (!idx.length) return;
  const k = idx.indexOf(A.fcur), i = idx[(k + 1) % idx.length], a = A.fmarks.get(i)[0];
  A.fcur = i;
  chart.anchorAt(i); setHint();
  await openCandle(i, null);
  if (A.view === 'candle' && cinema.i === i) cinema.focus(a);
}
function countTrades() {
  const tfm = TF[A.tf], tr = A.tr?.trades || [], c = A.candles;
  A.memo.clear();
  ({ counts: A.counts, vols: A.vols } = perCandle(c, tfm, tr));
}

function trail() {
  const t = A.tok;
  if (!t) { $('#trail').innerHTML = `<span class="logo" aria-hidden="true">◎</span><div class="trail__t"><div class="trail__s">Wallet</div><div class="crumbs" id="crumbs"></div></div>`; crumbs(); return; }
  $('#trail').innerHTML = `${logoHTML(t)}<div class="trail__t"><div class="trail__s"><span class="trail__sym">${esc(t.symbol)}</span> <span class="trail__n">${esc(t.name)}</span></div><div class="crumbs" id="crumbs"></div></div>`;
  crumbs();
}
function crumbs() {
  const el = $('#crumbs'); if (!el) return;
  const parts = [];
  if (A.tok) parts.push(A.view === 'chart' ? '<b>Chart</b>' : '<button data-c="chart">Chart</button>');
  if (A.tok && (A.view === 'candle' || (A.view === 'wallet' && A.back === 'candle'))) {
    const c = A.candles[cinema.i], lab = c ? new Date(c[0]).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
    parts.push(A.view === 'candle' ? `<b>Candle ${esc(lab)}</b>` : `<button data-c="candle">Candle ${esc(lab)}</button>`);
  }
  if (A.view === 'wallet') parts.push(`<b>${esc(store.nick(A.wallet) || 'Wallet ' + short(A.wallet))}</b>`);
  el.innerHTML = parts.join('<span aria-hidden="true">›</span>');
  // ✕ on a wallet opened from a chart or a candle closes the wallet only
  const x = $('#wclose'), lay = A.view === 'wallet' && A.back && A.tok;
  x.setAttribute('aria-label', lay ? 'Close the wallet' : 'Close the window'); x.title = lay ? 'Back to the ' + (A.back === 'candle' ? 'candle' : 'chart') : 'Close';
}
$('#win').addEventListener('click', e => {
  const c = e.target.closest('[data-c]'); if (!c) return;
  if (c.dataset.c === 'chart') backToChart();
  if (c.dataset.c === 'candle') walletBack();
});
function tape(t) {
  const cell = (v, l) => `<div><b>${v}</b><i>${l}</i></div>`;
  $('#tape').innerHTML = !t ? '' : cell('$' + price(t.price), 'Price') + cell(`<span class="${t.ch24 >= 0 ? 'up' : 'dn'}">${pct(t.ch24)}</span>`, '24h')
    + cell(usd(t.mcap), 'Market cap') + cell(usd(t.liq), 'Liquidity') + cell(usd(t.vol24), 'Volume 24h') + cell(age(t.created), 'Age');
}

let winFrom = null;
function showWin() {
  closePeek(); sres.hidden = true;
  const opening = win.hidden;
  win.hidden = false; if (!A.diving) document.body.classList.add('win-open');
  // a keyboard or screen reader lands in the window it opened, not behind it
  if (opening) { winFrom = document.activeElement; win.focus({ preventScroll: true }); }
}
async function tintFor(t) {
  const want = t?.mint;
  let hue = t?.logo ? await logoHue(t.logo) : null;
  if (hue == null && A.demo && t?.mint) hue = [...t.mint].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  if (A.tok?.mint === want || (!A.tok && !want)) water.tint(hue);
}

async function openToken(t, want = null) {
  const n = ++A.load;
  A.tok = { ...t }; A.view = 'chart'; A.back = null; A.wallet = null; A.candles = []; A.tr = null; A.top = {}; A.counts = []; A.memo.clear(); A.deep.clear(); A.fail.clear(); A.fh = new Map(); A.fmarks = new Map(); A.fcur = -1;
  if (A.unWallet) { A.unWallet(); A.unWallet = null; }
  showWin(); trail(); tape(A.tok);
  $$('#tfs .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tf === A.tf)));
  $('#tfs').hidden = false; $('#zi').hidden = false; $('#zo').hidden = false; $('#wstar').hidden = false; $('#tabtn').hidden = false;
  $('#pop').hidden = false; $('#pop').href = '/t/' + t.mint;
  $('#wstar').setAttribute('aria-pressed', String(store.watching(t.mint)));
  chartEl.classList.remove('off'); cview.hidden = true; wview.hidden = true; cinema.on = false;
  cstate.hidden = true; A.retry = null; A.ta = null; chart.setTA(null); $('#ta').hidden = true;  // read again after the candles
  const k = wait('Reading the chart', { note: 'CoinGecko is taking longer than usual.', after: 8000 });
  hint.hidden = true; acts.hidden = true;
  if (!want) placeAt();  // a link to a candle marks its step once the candle is open
  document.title = `${t.symbol || 'Token'} · ZUUM`;
  tintFor(A.tok);
  API.token(t.mint).then(d => { if (n !== A.load || !d) return; const got = Object.fromEntries(Object.entries(d).filter(([, v]) => v != null)); A.tok = { ...A.tok, ...got, mint: A.tok.mint, logo: A.tok.logo || d.logo }; trail(); tape(A.tok); store.seen(A.tok); side(); relabel(); if (A.view !== 'wallet') document.title = `${A.tok.symbol || 'Token'} · ZUUM`; if (!t.logo && d.logo) tintFor(A.tok); }).catch(() => { if (n === A.load) store.seen(A.tok), side(); });
  try {
    let tf = A.tf, [o, tr] = await Promise.all([API.ohlcv(t.mint, tf), API.trades(t.mint).catch(e => ({ error: e.message, trades: [] }))]);
    // the timeframe changed while this read was out: draw the one on the chips, never the one asked for
    while (n === A.load && tf !== A.tf) { tf = A.tf; o = await API.ohlcv(t.mint, tf); }
    if (n !== A.load) return;
    A.candles = o.candles || []; A.tr = tr;
    if (!A.candles.length) { unwait(k); chartState('No candles yet', 'CoinGecko has no price history for this token yet. A token this new shows up within minutes.'); return; }
    countTrades();
    cstate.hidden = true; hint.hidden = false; ready(k);
    chart.set(A.candles, TF[tf], tf); followRings(); setHint(); taRead(); followScan();
    if (tr.error) toast('Trades did not load: the chart works, its candles cannot open yet.');
    const top = API.top(t.mint).then(tp => { if (n === A.load) { A.top = tp || {}; A.memo.clear(); } }).catch(() => {});
    if (want?.at != null) {
      // a shared link: straight into its candle, once the labels are in
      const i = A.candles.findIndex(c => c[0] === want.at);
      if (i < 0) { toast('That candle is not on this chart any more.'); here(null); placeAt(true); }
      else { await top; if (n === A.load) { chart.anchorAt(i); setHint(); await openCandle(i, null); } }
    }
  } catch (e) {
    if (n === A.load) { unwait(k); chartState('The chart did not load', e.message, () => openToken(A.tok, want)); }
  }
}
async function switchTf(tf) {
  if (!A.tok || tf === A.tf) return;
  A.tf = tf; store.setTf(tf);
  $$('#tfs .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tf === tf)));
  if (A.view !== 'chart') forceChart();
  const n = A.load, k = wait(`Reading the ${tf.toUpperCase()} chart`, { note: 'CoinGecko is taking longer than usual.', after: 8000 });
  try {
    const o = await API.ohlcv(A.tok.mint, tf);
    if (n !== A.load || tf !== A.tf) return;
    A.candles = o.candles || []; countTrades(); chart.set(A.candles, TF[tf], tf); followRings(); setHint(); chart.setTA(taZones());
    cstate.hidden = true; ready(k);
  } catch (e) { if (n === A.load && tf === A.tf) { unwait(k); toast(`The ${tf.toUpperCase()} chart did not load: ${e.message}`); } }
}
/* ---------- the technical read: two horizons ---------- */
/* The token's 24 h buyers and sellers when ZUUM has them, else the trades it read;
   its age from its top pool. */
function flowOf(t) {
  let buys = t?.buys, sells = t?.sells;
  if (!(buys + sells > 0) && A.tr?.trades?.length && A.tok?.mint === t?.mint) {
    const since = Date.now() - 86_400_000, day = A.tr.trades.filter(x => x.t >= since);
    buys = day.filter(x => x.buy).length; sells = day.length - buys;
  }
  const born = Date.parse(t?.created || ''), ageDays = Number.isFinite(born) ? (Date.now() - born) / 86_400_000 : null;
  return { buys, sells, ageDays };
}
/* Both horizons for a token: each reads its own candles (hourly, daily), the
   next timeframe only when a young token has too few. The chart's own
   candles are used when they are the ones needed. */
async function readHorizons(t) {
  const series = {};
  const get = tf => (A.tok?.mint === t.mint && tf === A.tf && A.candles.length ? Promise.resolve(A.candles) : API.ohlcv(t.mint, tf).then(d => d.candles || []).catch(() => null));
  const need = async tfs => { for (const tf of tfs) { const c = await get(tf); if (c) series[tf] = c; if (c && c.length >= MIN_BARS) return; } };
  await Promise.all([need(HORIZON.short.tfs), need(HORIZON.long.tfs)]);
  // the token as it is now: its buyers and sellers may have arrived while the candles were read
  return horizons(series, flowOf(A.tok?.mint === t.mint ? A.tok : t));
}
const hzNow = () => (store.taHz === 'long' ? 'long' : 'short');
/* the zones of the horizon picked, as the chart draws them */
function taZones() {
  const r = A.ta?.[hzNow()];
  if (!store.ta || !r?.ok || r.plan.none) return null;
  return hzNow() === 'short'
    ? { entry: r.plan.entry, exit: r.plan.exit, names: ['ENTRY', 'EXIT'] }
    : { entry: r.plan.entry, exit: r.plan.exit, names: ['LT ENTRY', 'LT TARGET'], long: true };
}
async function taRead() {
  const box = $('#ta'), on = store.ta, tok = A.tok, n = A.load;
  $('#tabtn').setAttribute('aria-pressed', String(on));
  box.hidden = !on || !tok;
  if (!tok) { A.ta = null; chart.setTA(null); return; }
  if (!A.ta) {
    if (on) taCard(box, null);
    const r = await readHorizons(tok);
    // the token's details may have arrived meanwhile (a new A.tok object): same token, same read
    if (n !== A.load || A.tok?.mint !== tok.mint) return;
    A.ta = r;
  }
  if (on) taCard(box, A.ta);
  chart.setTA(taZones());
}
const mark = v => (v == null ? '' : v > 0.1 ? '<span class="ta__m ta__m--u" aria-label="bullish">▲</span>' : v < -0.1 ? '<span class="ta__m ta__m--d" aria-label="bearish">▼</span>' : '<span class="ta__m" aria-label="neutral">•</span>');
function taTab(k, r) {
  const h = HORIZON[k], sel = hzNow() === k, tf = r?.tf ? ' · ' + r.tf.toUpperCase() : '';
  const fig = !r ? '<span class="ta__ts ta__ts--wait">Reading…</span>'
    : !r.ok ? '<span class="ta__ts ta__ts--wait">No read yet</span>'
    : `<span class="ta__ts"><b>${r.score}</b>${esc(r.v)}</span>`;
  return `<button class="ta__tab" role="tab" data-hz="${k}" aria-selected="${sel}"><span class="ta__tk">${h.label}${tf}</span>${fig}`
    + `<span class="ta__bar" aria-hidden="true"><i data-s="${r?.ok ? r.score : ''}"></i></span><span class="ta__tn">${h.span}</span></button>`;
}
function taCard(box, both) {
  const open = store.taOpen ?? innerWidth >= 1000, k = hzNow(), r = both?.[k];
  let body = '';
  if (!both) body = '<p class="ta__foot">Reading the hourly and daily candles.</p>';
  else if (!r.ok) body = `<p class="ta__foot">${esc(r.why)}</p>`;
  else {
    const P = r.plan, p = r.price, rg = (a, b) => `${price(a)} – ${price(b)}`, unit = { '1h': 'hours', '15m': '15-minute candles', '1d': 'days', '4h': '4-hour candles' }[r.tf];
    const where = P.none ? '' : p < P.entry[0] ? `price is ${pct(((P.entry[0] - p) / p) * 100).slice(1)} under it` : p <= P.entry[1] ? 'price is in the zone' : `price is ${pct(((p - P.entry[1]) / P.entry[1]) * 100).slice(1)} above it`;
    const zones = k === 'short'
      ? (P.none
        ? `<div class="ta__z ta__z--none"><dt>Trade</dt><dd>None right now</dd><small>The last 72 ${unit} move in a ${P.band.toFixed(1)}% band: too narrow to hold one. See the long term.</small></div>`
        : `<div class="ta__z"><dt>Entry</dt><dd>${rg(P.entry[0], P.entry[1])}</dd><small>support of the last 72 ${unit} · ${where}</small></div>`
        + `<div class="ta__z"><dt>Exit</dt><dd>${rg(P.exit[0], P.exit[1])}</dd><small>resistance · +${P.upside.toFixed(1)}% from the entry · reward/risk ${P.rr.toFixed(1)}</small></div>`
        + `<div class="ta__z"><dt>Invalidation</dt><dd>${price(P.stop)}</dd><small>a close under it ends the setup</small></div>`)
      : `<div class="ta__z"><dt>Entry</dt><dd>${rg(P.entry[0], P.entry[1])}</dd><small>the deepest support in ${r.bars} ${unit} · ${where}</small></div>`
        + `<div class="ta__z"><dt>Target</dt><dd>${rg(P.exit[0], P.exit[1])}</dd><small>${P.discovery ? 'nothing overhead: past the chart high' : 'levels where price turned before'} · ${pct(P.toTarget)} from today</small></div>`;
    const R = r.read, bandAt = R.bands == null ? null : R.bands >= 0.8 ? 'near the upper band' : R.bands <= 0.2 ? 'near the lower band' : 'mid-band';
    const sigs = [
      ['Trend', R.trendL ? `${R.trendL.v}, ${R.trendL.why}` : null, r.sig.trendL],
      ['Recent', R.trendS ? `${R.trendS.v}, ${R.trendS.why}` : null, r.sig.trendS],
      ['RSI', R.rsi != null ? R.rsi.toFixed(0) + (R.rsi >= 70 ? ', overbought' : R.rsi <= 30 ? ', oversold' : '') : null, r.sig.rsi],
      ['Stoch RSI', R.stoch != null ? R.stoch.toFixed(0) : null, r.sig.stoch],
      ['MACD', R.macd, r.sig.macd],
      ['Bollinger', bandAt, r.sig.bands],
      ['Averages', R.ema ? R.ema + (R.cross ? ', ' + R.cross : '') : null, r.sig.ema],
      ['Volume', R.volume != null ? `${R.volume.toFixed(1)}× its recent pace` : null, r.sig.volume],
      ['Buyers', R.flow != null ? `${Math.round(R.flow * 100)}% of 24 h trades` : null, r.sig.flow],
      ['Pattern', R.pattern || null, r.sig.pattern],
      ['Divergence', R.div ? `${R.div} RSI divergence` : null, r.sig.div],
    ].filter(x => x[1]);
    body = `<p class="ta__line">${esc(r.line)}</p><dl class="ta__zones">${zones}</dl>`
      + `<ul class="ta__sig">${sigs.map(([n, v, s]) => `<li>${mark(s)}<span class="ta__sk">${n}</span><span class="ta__sv">${esc(v)}</span></li>`).join('')}</ul>`
      + `<p class="ta__foot">Read by ZUUM from the last ${r.bars} ${r.tf.toUpperCase()} candles${r.limited ? ' (few: a rough read)' : ''}, whatever timeframe the chart shows. A read, not advice.</p>`;
  }
  box.innerHTML = `<button class="ta__head" aria-expanded="${open}"><span class="ta__k">Technical read</span><span class="ta__chev" aria-hidden="true">▾</span></button>`
    + `<div class="ta__tabs" role="tablist" aria-label="Horizon">${taTab('short', both?.short)}${taTab('long', both?.long)}</div>`
    + `<div class="ta__body">${body}</div>`;
  box.classList.toggle('ta--open', open);
  for (const i of box.querySelectorAll('.ta__bar i')) i.style.width = (i.dataset.s === '' ? 0 : +i.dataset.s) + '%';
}
$('#ta').addEventListener('click', e => {
  const tab = e.target.closest('[data-hz]');
  if (tab) {
    store.setTaHz(tab.dataset.hz);
    if (!$('#ta').classList.contains('ta--open')) store.setTaOpen(true);
    taRead(); return;
  }
  const h = e.target.closest('.ta__head'); if (!h) return;
  const open = !$('#ta').classList.contains('ta--open'); store.setTaOpen(open);
  $('#ta').classList.toggle('ta--open', open); h.setAttribute('aria-expanded', String(open));
});
$('#tabtn').addEventListener('click', () => { store.setTa(!store.ta); taRead(); toast(store.ta ? 'Technical read on: short and long term, with their zones.' : 'Technical read off.'); });

$('#tfs').addEventListener('click', e => { const b = e.target.closest('[data-tf]'); if (b) switchTf(b.dataset.tf); });
$('#zi').addEventListener('click', () => { if (A.view === 'candle') cinema.zoom(0.3); else chart.zoom(-1); });
$('#zo').addEventListener('click', () => { if (A.view === 'candle') cinema.zoom(-0.3); else chart.zoom(1); });
$('#wstar').addEventListener('click', () => { if (!A.tok) return; const on = store.toggleWatch(A.tok); $('#wstar').setAttribute('aria-pressed', String(on)); side(); toast(on ? `${A.tok.symbol} is on your watchlist.` : `${A.tok.symbol} left your watchlist.`); });
$('#wclose').addEventListener('click', () => (A.view === 'wallet' && A.back && A.tok ? walletBack() : closeWin()));
$('#openc').addEventListener('click', () => chart.open());
$('#fwhere').addEventListener('click', () => { if (A.view === 'chart') nextFollowed(); });
$('#busiest').addEventListener('click', () => {
  const i = busiest(); if (i < 0) return;
  chart.anchorAt(i); setHint();
  setTimeout(() => { if (A.view === 'chart' && chart.anchor === i) chart.open(); }, REDUCED ? 0 : 420);
});

let opening = null;
async function openCandle(i, rect) {
  const c = A.candles[i]; if (!c || opening === c) return;
  let res = resOf(i); if (!res) return;
  const d = A.deep.get(deepKey(c));
  if ((!d || d.then) && res.state !== 'all') {
    // read the candle in full before it opens
    const n = A.load, tf = A.tf; opening = c;
    if (A.diving) city.say('Reading every trade in this candle');
    const k = wait('Reading every trade in this candle', { to: 94, rate: 0.022, note: 'A busy candle is read in pages of 300 trades.', after: 4500 });
    let failed = null;
    try { await readCandle(i); } catch (e) { failed = e; }
    opening = null;
    if (n !== A.load || tf !== A.tf) return;
    if (A.view !== 'chart') { unwait(k); return; }
    res = resOf(i);
    if (failed && !res.n) { unwait(k); toast(`This candle did not load: ${failed.message}`); return; }
    if (failed) toast('CoinGecko did not send the whole candle: showing the trades ZUUM holds.');
    if (res.n) ready(k); else unwait(k);
  }
  if (!res.n) { toast(res.state === 'all' ? 'CoinGecko has no trades on record for this candle.' : 'No trades held for this candle.'); return; }
  if (A.diving && diveFlight) {
    // the camera lands first; the candle grows out of the tower it landed on
    city.say('Opening the candle'); const n = A.load;
    await Promise.race([diveFlight, new Promise(r => setTimeout(r, 1800))]);   // a hidden tab draws no frames
    if (n !== A.load || !A.diving) return;
  }
  A.view = 'candle'; chartEl.classList.add('off'); cview.hidden = false; wview.hidden = true; hint.hidden = true;
  cinema.open(i, A.diving ? diveStart() || rect : rect); crumbs(); here(i); placeAt();
  // its neighbours, so ‹ › step straight into full candles
  for (const j of [i - 1, i + 1]) if (needsRead(j)) readCandle(j).catch(() => {});
}
/* a step in Cinema onto a candle not read yet: read it, then redraw */
function fillIn(i) {
  const c = A.candles[i], d = c && A.deep.get(deepKey(c));
  if ((d && !d.then) || !needsRead(i)) return;
  readCandle(i).then(() => { if (cinema.on && cinema.i === i) cinema.refresh(); }, () => { if (cinema.on && cinema.i === i) cinema.refresh(); });
}
/* The address of what is on screen: an opened candle has its own link. */
const candleUrl = i => candlePath(A.tok.mint, A.tf, A.candles[i][0]);
function here(i) {
  if (!A.tok) return;
  const url = i == null || !A.candles[i] ? '/t/' + A.tok.mint : candleUrl(i);
  $('#pop').href = url;
}
function backToChart() {
  if (A.view === 'candle') { cinema.close(); return; }
  if (A.view === 'wallet' && A.tok) forceChart();
}
function forceChart() {
  if (A.unWallet) { A.unWallet(); A.unWallet = null; }
  wview.hidden = true; cview.hidden = true; cinema.on = false; chartEl.classList.remove('off');
  if (A.view === 'wallet') { turn++; WL.hide(); }
  A.view = 'chart'; hint.hidden = false; tbar(true); chart.draw(); setHint(); crumbs(); placeAt();
}
function closeWin() {
  if (A.unWallet) { A.unWallet(); A.unWallet = null; }
  A.load++; turn++; WL.hide(); A.tok = null; A.view = 'home'; cinema.on = false; win.hidden = true; city.reset(); document.body.classList.remove('win-open');
  endDive(); win.classList.remove('win--dive'); document.body.classList.remove('diving');
  water.tint(null); document.title = 'ZUUM by DigitalDon';
  if (win.contains(document.activeElement) || document.activeElement === document.body) {
    if (winFrom?.isConnected && winFrom !== document.body) winFrom.focus({ preventScroll: true }); else document.activeElement?.blur?.();
  }
  winFrom = null;
  placeAt();
}
function tbar(on) { for (const s of ['#tfs', '#zi', '#zo', '#wstar', '#pop', '#tabtn']) $(s).hidden = !on || !A.tok; }

/* ---------- the wallet scan ---------- */
async function openWallet(addr, back) {
  const n = ++A.load;
  if (!A.tok) back = null;
  A.wallet = addr; A.back = back; A.view = 'wallet';
  if (!back) { A.tok = null; water.tint(null); }
  showWin(); trail(); if (!A.tok) tape(null); tbar(false);
  chartEl.classList.add('off'); cview.hidden = true; cinema.on = back === 'candle' ? cinema.on : false; hint.hidden = true;
  wview.hidden = false; wview.replaceChildren(); A.retry = null;
  const k = wait('Scanning the wallet', { note: 'A wallet with many holdings takes a little longer.', after: 6000 });
  crumbs(); placeAt();
  if (!back) document.title = `${store.nick(addr) || 'Wallet ' + short(addr)} · ZUUM`;
  try {
    const w = await API.wallet(addr);
    if (n !== A.load) return;
    const tr = (A.top.traders || []).findIndex(x => x.a === addr);
    const label = tr >= 0 && A.tok ? `Top trader #${tr + 1} of ${A.tok.symbol}` : null;
    store.noteWallet(addr, { value: w.value }); side();
    A.unWallet = renderWallet(wview, w, {
      bind: rename => { A.renameWallet = rename; },
      here: A.tok?.mint, label, onToken: mint => openHolding(mint, w),
      followed: () => store.followed(addr),
      nick: () => store.nick(addr),
      onNick: () => renick(addr),
      onFollow: () => { const on = follow(addr, { label, value: w.value }); if (cinema.on) cinema.refollow(); return on; },
    });
    ready(k);
  } catch (e) {
    if (n !== A.load) return;
    unwait(k);
    wview.innerHTML = `<div class="wstate">${notice('The wallet scan did not finish', e.message, 'Try again')}</div>`;
    A.retry = () => openWallet(addr, back);
  }
}
function openHolding(mint, w) {
  const h = (w.holdings || []).find(x => x.mint === mint) || {};
  openToken({ mint, symbol: h.symbol, name: h.name, price: h.price, ch24: h.ch24, liq: h.liq });
}
function walletBack() {
  if (A.unWallet) { A.unWallet(); A.unWallet = null; }
  if (A.back === 'candle') { turn++; WL.hide(); A.view = 'candle'; wview.hidden = true; cview.hidden = false; cinema.on = true; tbar(true); crumbs(); placeAt(); return; }
  if (A.back === 'chart' || A.tok) { backToChart(); return; }
  closeWin();
}

/* ---------- share a candle ---------- */
const sh = $('#share');
let shUrl = null, shBlob = null, shN = 0, shFrom = null;
async function openShare() {
  const i = cinema.i, res = resOf(i); if (!res || !A.tok) return;
  const link = location.origin + candleUrl(i), sym = A.tok.symbol || short(A.tok.mint);
  const from = sh.hidden ? document.activeElement : shFrom;
  closeShare(false);
  // each card has its number: a picture drawn for a closed or older card is dropped
  const n = ++shN; shFrom = from;
  sh.hidden = false; sh.setAttribute('aria-busy', 'true');
  sh.innerHTML = `<div class="sh__card"><div class="sh__h"><b>Share this candle</b><button class="chip chip--x" data-s="x" aria-label="Close">✕</button></div>`
    + `<div class="sh__pic"></div>`
    + `<p class="sh__url" title="${esc(link)}">${esc(link.replace(/^https?:\/\//, ''))}</p>`
    + `<div class="sh__b"><button class="btn" data-s="dl">Download image</button><button class="btn btn--ghost" data-s="link">Copy link</button><button class="btn btn--ghost" data-s="native" hidden>Share…</button></div>`
    + `<p class="note">The picture is made in your browser. Nothing is uploaded.</p></div>`;
  makeLoader(sh.querySelector('.sh__pic'), { size: 'xs', veil: false }).show('Drawing the card');
  let blob = null;
  try { blob = await shareCard({ scene: cinema.snapshot(), res, sym, name: A.tok.name, tf: A.tf, url: link, demo: A.demo }); } catch { /* shown below */ }
  if (n !== shN || sh.hidden) return;
  if (!blob) {
    const p = document.createElement('p'); p.className = 'note sh__err'; p.textContent = 'This browser could not draw the picture. The link still opens this candle.';
    sh.querySelector('.sh__pic').replaceChildren(p); sh.removeAttribute('aria-busy');
    sh.querySelector('[data-s="dl"]').hidden = true; sh.querySelector('[data-s="link"]').focus();
    sh.dataset.link = link;
    return;
  }
  shBlob = blob; shUrl = URL.createObjectURL(blob);
  const img = new Image(); img.className = 'sh__img'; img.alt = `${sym} ${A.tf} candle: ${res.n} trades. Made by ZUUM from CoinGecko data.`; img.src = shUrl;
  sh.querySelector('.sh__pic').replaceChildren(img); sh.removeAttribute('aria-busy');
  const name = `zuum-${sym.replace(/[^a-z0-9]/gi, '').slice(0, 16) || 'token'}-${A.tf}-${new Date(res.t0).toISOString().slice(0, 16).replace(/\D/g, '')}.png`;
  sh.dataset.name = name; sh.dataset.link = link;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) sh.querySelector('[data-s="native"]').hidden = false;
  sh.querySelector('[data-s="dl"]').focus();
}
function closeShare(back = true) {
  const was = !sh.hidden;
  shN++; sh.hidden = true; sh.replaceChildren();
  if (shUrl) URL.revokeObjectURL(shUrl);
  shUrl = null; shBlob = null;
  // focus goes back to where it was when the card opened
  if (back && was && shFrom?.isConnected) shFrom.focus({ preventScroll: true });
  if (back) shFrom = null;
}
sh.addEventListener('click', e => {
  if (e.target === sh) { closeShare(); return; }
  const b = e.target.closest('[data-s]'); if (!b) return;
  const a = b.dataset.s, link = sh.dataset.link;
  if (a === 'x') closeShare();
  else if (a === 'dl' && shUrl) { const l = document.createElement('a'); l.href = shUrl; l.download = sh.dataset.name; document.body.append(l); l.click(); l.remove(); }
  else if (a === 'link') navigator.clipboard?.writeText(link).then(() => toast('Link copied: it opens straight into this candle.'), () => toast(link));
  else if (a === 'native' && shBlob) navigator.share({ files: [new File([shBlob], sh.dataset.name, { type: 'image/png' })], title: 'ZUUM', text: `Who moved this ${A.tok?.symbol || ''} candle`, url: link }).catch(() => {});
});

/* ---------- keys, history, the loop ---------- */
document.addEventListener('keydown', e => {
  const typing = e.target.matches('input, textarea');
  if (e.key === '/' && !typing) { e.preventDefault(); q.focus(); q.select(); return; }
  if (typing) return;
  if (e.key === 'Escape') {
    if (!sh.hidden) closeShare();
    else if (!$('#csrcp').hidden) { $('#csrcp').hidden = true; $('#csrc').setAttribute('aria-expanded', 'false'); $('#csrc').focus(); }
    else if (!pk.hidden) closePeek();
    else if (A.view === 'wallet') walletBack();
    else if (A.view === 'candle') cinema.close();
    else if (A.view === 'chart') closeWin();
    return;
  }
  if (A.view === 'candle' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); cinema.step(e.key === 'ArrowLeft' ? -1 : 1); }
  if (A.view === 'candle' && (e.key === '+' || e.key === '=' || e.key === '-')) cinema.zoom(e.key === '-' ? -0.3 : 0.3);
  if (A.view === 'chart' && (e.key === '+' || e.key === '=' || e.key === '-')) chart.zoom(e.key === '-' ? 1 : -1);
  if (A.view === 'chart' && e.key === 'Enter' && chart.anchor != null && !e.target.closest('button, a')) { e.preventDefault(); chart.open(); }
});
const tokFor = (mint, also = {}) => A.items.find(x => x.mint === mint) || store.watch.find(x => x.mint === mint) || store.recent.find(x => x.mint === mint) || { mint, symbol: '', name: '', ...also };
function route() {
  const m = location.pathname.match(/^\/(t|w)\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/);
  if (!m) { if (!win.hidden) closeWin(); else placeAt(); return; }
  if (m[1] === 't') {
    const w = wantedCandle(location.search);
    if (w.tf) A.tf = w.tf;
    openToken(tokFor(m[2]), w.at ? { at: w.at } : null);
  }
  else openWallet(m[2], null);
}

/* ---------- the route: every place visited, one history step each ----------
   Back, forward and the route pill go through the browser's own history, and
   a step puts its place back as it was left: a candle reopens, a wallet
   opened from a candle closes back onto it. A reload starts a new route. */
const way = createRoute();
/* Each entry this page writes carries this load's id: an entry from before a
   reload, or the one the visitor landed on, is not one of this route's steps. */
const LOAD = Math.random().toString(36).slice(2);
const zNow = () => (history.state?.load === LOAD ? history.state.z : null);
const st = z => ({ z, load: LOAD });
const stamp = (at, tf) => new Date(at).toLocaleString([], tf === '1d' ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
function placeNow() {
  // home keeps the query it was opened with (a campaign tag, ?e2e)
  if (win.hidden || A.view === 'home') return { kind: 'home', url: location.pathname === '/' ? '/' + location.search : '/', label: 'Home' };
  if (A.view === 'wallet') {
    const c = A.back === 'candle' && A.tok ? A.candles[cinema.i] : null;
    return { kind: 'wallet', url: '/w/' + A.wallet, addr: A.wallet, label: short(A.wallet), ctx: A.back && A.tok ? { from: A.back, mint: A.tok.mint, at: c?.[0] ?? null } : null };
  }
  const t = A.tok, sym = t.symbol || short(t.mint), base = { mint: t.mint, sym: t.symbol || '', logo: t.logo || '' };
  const c = A.view === 'candle' ? A.candles[cinema.i] : null;
  if (c) return { ...base, kind: 'candle', url: candlePath(t.mint, A.tf, c[0]), tf: A.tf, at: c[0], label: `${A.tf.toUpperCase()} · ${stamp(c[0], A.tf)}`, title: `${sym} candle, ${A.tf.toUpperCase()} · ${stamp(c[0], A.tf)}` };
  return { ...base, kind: 'token', url: '/t/' + t.mint, label: sym };
}
/* Note the place on screen. A place reached by back or forward is already in
   the history; the way you came is walked back rather than added again. */
function placeAt(replace = false) {
  const p = placeNow(), url = location.pathname + location.search, z = zNow();
  if (url === p.url && way.here && way.here.z === z) way.replace(p);
  // the entry already at this address, or the one the visitor landed on (with a ?utm_ tag or a
  // trailing slash): it becomes this place, so Back still leaves ZUUM rather than reopening it
  else if (url === p.url || z == null) history.replaceState(st(way.push(p).z), '', p.url);
  else if (replace) history.replaceState(st(way.replace(p).z), '', p.url);
  else if (way.prev()?.url === p.url) { history.back(); return; }
  else if (way.next()?.url === p.url) { history.forward(); return; }
  else history.pushState(st(way.push(p).z), '', p.url);
  pill();
}
/* a name or logo that arrived after its step was written */
function relabel() { const p = placeNow(); if (way.here?.url === p.url && location.pathname + location.search === p.url) { way.replace(p); pill(); } }
/* put a step's place back on screen, reusing what is already loaded */
function restore(s) {
  if (s.kind === 'home') { if (!win.hidden) closeWin(); return; }
  if (s.kind === 'wallet') {
    if (A.view === 'wallet' && A.wallet === s.addr) return;
    const ctx = s.ctx, own = ctx && A.tok?.mint === ctx.mint && A.candles.length && A.view !== 'wallet';
    openWallet(s.addr, own ? (A.view === 'candle' && ctx.from === 'candle' ? 'candle' : 'chart') : null);
    return;
  }
  const held = A.tok?.mint === s.mint && A.candles.length > 0;
  if (s.kind === 'token') {
    if (!held) { openToken(tokFor(s.mint, { symbol: s.sym, logo: s.logo })); return; }
    if (A.view === 'candle') cinema.close();
    else if (A.view === 'wallet') forceChart();
    return;
  }
  const i = held && A.tf === s.tf ? A.candles.findIndex(c => c[0] === s.at) : -1;
  if (i < 0 || (A.view === 'candle' && cinema.i !== i)) { A.tf = s.tf; openToken(tokFor(s.mint, { symbol: s.sym, logo: s.logo }), { at: s.at }); return; }
  if (A.view === 'wallet' && A.back === 'candle' && cinema.i === i) { walletBack(); return; }
  if (A.view === 'wallet') forceChart();
  if (A.view === 'chart') { chart.anchorAt(i); openCandle(i, null); }
}
addEventListener('popstate', () => {
  const z = zNow(), s = z != null ? way.moveTo(z) : null;
  if (s) restore(s); else { way.restart(); route(); }
  pill();
});

/* The route pill, in the band: where you are, the steps before it and the
   one after; the rest fold into a count. Opened, it lists the whole way. */
const rp = $('#route');
function pill() {
  const S = way.steps, show = S.length > 1;
  rp.hidden = !show; if (!show) { rp.classList.remove('route--open'); return; }
  const open = rp.classList.contains('route--open'), w = way.window(1), a = open ? 0 : w.from, b = open ? S.length - 1 : w.to;
  const markOf = s => s.kind === 'wallet' ? '<i class="route__w" aria-hidden="true">◇</i>'
    : s.kind === 'home' ? '<svg class="route__h" aria-hidden="true"><use href="#ddm"/></svg>'
      : `<span class="route__lg${s.kind === 'candle' ? ' route__lg--c' : ''}">${logoHTML({ symbol: s.sym || '?', logo: s.logo }, 'xs')}</span>`;
  const nameOf = s => s.kind === 'wallet' ? store.nick(s.addr) || s.label : s.label;
  const more = (n, side) => n ? `<button type="button" class="route__more" data-more aria-label="${n} more step${n > 1 ? 's' : ''}: show the whole route">${side === 'l' ? '+' + n : n + '+'}</button>` : '';
  let h = '<span class="route__k" aria-hidden="true">Route</span>' + (open ? '' : more(w.left, 'l')) + '<div class="route__v">';
  for (let k = a; k <= b; k++) {
    const s = S[k], cls = k === way.at ? ' is-here' : k === way.at - 1 ? ' is-prev' : k === way.at + 1 ? ' is-next' : '';
    h += `${k > a ? '<span class="route__sep" aria-hidden="true">›</span>' : ''}<button type="button" class="route__s${cls}" data-z="${s.z}"${k === way.at ? ' aria-current="step"' : ''} title="${esc(s.title || nameOf(s))}">${markOf(s)}<span class="route__t">${esc(nameOf(s))}</span></button>`;
  }
  rp.innerHTML = h + '</div>' + (open ? '' : more(w.right, 'r'));
  // the step you are on stays in view, the steps before it slide under the fold
  const v = rp.querySelector('.route__v'), cur = rp.querySelector('.is-here');
  if (v && cur) v.scrollLeft = Math.max(0, cur.offsetLeft + cur.offsetWidth - v.clientWidth + (open ? v.clientWidth / 3 : 0));
}
let rpT = 0;
rp.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-more')) { rp.classList.add('route--open'); pill(); return; }
  const k = way.find(+b.dataset.z);
  rp.classList.remove('route--open');
  if (k >= 0 && k !== way.at) history.go(k - way.at); else pill();
});
rp.addEventListener('mouseleave', () => { clearTimeout(rpT); rpT = setTimeout(() => { if (rp.classList.contains('route--open') && !rp.contains(document.activeElement)) { rp.classList.remove('route--open'); pill(); } }, 600); });
rp.addEventListener('mouseenter', () => clearTimeout(rpT));
rp.addEventListener('focusout', e => { if (!rp.contains(e.relatedTarget) && rp.classList.contains('route--open')) { rp.classList.remove('route--open'); pill(); } });

function loop(ms) {
  water.frame(ms);
  if (!document.hidden) {
    if (win.hidden || A.diving) (A.home === 'city' ? city : field).frame(ms / 1000);
    if (A.view === 'candle' && cinema.on) cinema.frame();
  }
  requestAnimationFrame(loop);
}

// what the visitor saved draws first; a broken entry in it never stops the page
try { side(); } catch { /* the lists draw empty */ }
setHome(A.home);
loadCity(); setInterval(() => { if (win.hidden && A.home === 'city' && !document.hidden) loadCity(); }, 10 * 60_000);
loadList(LISTS.includes(store.list) ? store.list : 'trending');
route();   // a shared link opens at once; it does not wait for the home list
requestAnimationFrame(loop);
if (/[?&]e2e\b/.test(location.search)) window.ZUUM_TEST = { A, chart, cinema, field, city, way };
