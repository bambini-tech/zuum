/* The wallet scan: any Solana wallet, through CoinGecko's wallet data.
   What it holds (plates by value, tinted by profit or loss), how it did
   (open and closed PnL), and its latest swaps. Reading only: ZUUM never
   connects a wallet. */
import { esc, usd, short, pct, ago, fit, toast, logoHTML } from './dom.js';
import { BUY, SELL, OTH, PJ, camOf, drawBlock, shadow, pill, rot } from './g3d.js';

const QUOTE = new Set(['So11111111111111111111111111111111111111112', '11111111111111111111111111111111', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const roi = h => (h.unrealized == null || h.value == null || h.value - h.unrealized <= 0 ? null : h.unrealized / (h.value - h.unrealized));
const signedUsd = v => (v == null || !Number.isFinite(v) ? '–' : `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '+' : '-'}${usd(Math.abs(v))}</span>`);

const SHOWN = 12;
const share = (v, total) => { const p = total > 0 ? (v / total) * 100 : 0; return p >= 10 ? p.toFixed(0) + '%' : p >= 0.1 ? p.toFixed(1) + '%' : '<0.1%'; };
/* widths through the CSSOM: the page's CSP takes no inline styles */
const bars = el => el.querySelectorAll('i[data-pct]').forEach(i => { i.style.width = i.dataset.pct + '%'; });
/* Where the value sits: a ring of the seven largest and the rest, ink at
   falling strength, its total in the middle. */
const INKS = [1, .74, .54, .4, .3, .22, .16, .1];
function alloc(holds, total) {
  const top = holds.slice(0, 7), rest = total - top.reduce((t, h) => t + h.value, 0);
  const parts = top.map(h => [h.symbol, h.value]); if (rest > total * 0.0005) parts.push(['Other', rest]);
  const r = 70, C = 2 * Math.PI * r; let off = 0;
  const ring = parts.map(([, v], k) => { const L = (v / total) * C, gap = parts.length > 1 ? Math.min(2, L / 2) : 0;
    const arc = `<circle cx="90" cy="90" r="${r}" fill="none" stroke="#0a0a0a" stroke-opacity="${INKS[k]}" stroke-width="22" stroke-dasharray="${(L - gap).toFixed(2)} ${(C - L + gap).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 90 90)"/>`; off += L; return arc; }).join('');
  return `<div class="ws__al"><svg class="ws__ring" viewBox="0 0 180 180" role="img" aria-label="Allocation by value">${ring}<text x="90" y="88" text-anchor="middle" class="ws__rv">${usd(total)}</text><text x="90" y="106" text-anchor="middle" class="ws__rl">${holds.length} TOKEN${holds.length === 1 ? '' : 'S'}</text></svg>`
    + `<ul class="ws__lg">${parts.map(([s, v], k) => `<li><i class="ws__k ws__k--${k}" aria-hidden="true"></i><b>${esc(String(s).slice(0, 10))}</b><span class="mono">${share(v, total)}</span></li>`).join('')}</ul></div>`;
}
/* The open positions furthest up and furthest down. */
function movers(holds) {
  const rs = holds.map(h => [h, roi(h)]).filter(([, r]) => r != null).sort((a, b) => b[1] - a[1]);
  if (!rs.length) return '<h3>Open PnL</h3><p class="empty">No open PnL to rank: CoinGecko has no cost for these holdings.</p>';
  const up = rs.filter(([, r]) => r > 0).slice(0, 3), dn = rs.filter(([, r]) => r < 0).slice(-2).reverse();
  const mx = Math.max(...[...up, ...dn].map(([, r]) => Math.abs(r)), 1e-9);
  const row = ([h, r]) => `<div class="ws__mr">${logoHTML(h, 'xs')}<b>${esc(h.symbol)}</b><span class="ws__bar ws__bar--${r >= 0 ? 'up' : 'dn'}"><i data-pct="${Math.max(3, (Math.abs(r) / mx) * 100).toFixed(1)}"></i></span><span class="mono ${r >= 0 ? 'up' : 'dn'}">${pct(r * 100)}</span></div>`;
  return `<h3>Best open</h3>${up.length ? up.map(row).join('') : '<p class="empty">Nothing in profit.</p>'}<h3>Worst open</h3>${dn.length ? dn.map(row).join('') : '<p class="empty">Nothing at a loss.</p>'}`;
}

export function renderWallet(host, w, opt) {
  const tags = [];
  if (w.value >= 250_000) tags.push(['Whale', true]);
  if (w.tokens >= 150) tags.push(['Busy: ' + w.tokens + ' tokens', false]);
  if (w.firstSeenDays != null && w.firstSeenDays < 7) tags.push([`Fresh, ${w.firstSeenDays} days`, false]);
  if (opt.label) tags.push([opt.label, true]);
  const holds = (w.holdings || []).filter(h => h.value > 0.5);
  const firstSeen = w.firstSeenDays != null ? `${w.firstSeenDays} d` : w.swaps?.length ? ago(w.swaps[w.swaps.length - 1].t).replace(' ago', '') : '–';
  const total = holds.reduce((t, h) => t + h.value, 0);
  const swapsHTML = `<section class="ws__sw"><h3>Latest swaps</h3>${w.swaps?.length ? `<div class="ws__swl">${w.swaps.slice(0, 12).map(s => `<div class="srow"><span class="mute">${esc(ago(s.t))}</span><span class="side-b ${s.buy ? 'up' : 'dn'}">${s.buy ? '▲ buy' : '▼ sell'}</span><b class="srow__t">${logoHTML(s, 'xs')}${esc(s.symbol || short(s.mint))}</b><span class="mono">${usd(s.usd)}</span></div>`).join('')}</div>` : '<p class="empty">No swaps in CoinGecko\'s recent wallet trades.</p>'}</section>`;
  const note = '<p class="note">Holdings, PnL and swaps from CoinGecko\'s wallet data on Solana. Tags, shares, movers and the profit share are ZUUM\'s own reading. Click a holding to open its chart.</p>';
  const named = () => { const n = opt.nick?.(); return `<span class="addr${n ? ' addr--nk' : ''}" title="${esc(w.address)}">${esc(n || short(w.address))}</span>${n ? `<span class="ws__a mono">${esc(short(w.address))}</span>` : ''}`; };
  host.innerHTML = `<div class="ws__h"><span class="ws__name">${named()}</span><button class="chip chip--ic ws__nk" data-w="nick" aria-label="Nickname this wallet" title="Nickname"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8M3 10.2 10.9 2.3a1 1 0 0 1 1.4 0l1.4 1.4a1 1 0 0 1 0 1.4L5.8 13 2.5 13.5 3 10.2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>`
    + `<button class="chip" data-w="follow" aria-pressed="${!!opt.followed?.()}">${opt.followed?.() ? '★ Following' : '☆ Follow'}</button>`
    + `<button class="chip" data-w="copy">Copy address</button><a class="chip" href="https://solscan.io/account/${encodeURIComponent(w.address)}" target="_blank" rel="noopener noreferrer">Solscan ↗</a>`
    + `<div class="tags">${tags.map(([t, k]) => `<span class="tag${k ? ' tag--k' : ''}">${esc(t)}</span>`).join('') || '<span class="tag">Wallet</span>'}</div></div>`
    + `<div class="kpis"><div><b>${usd(w.value)}</b><i>Holdings on Solana</i></div><div><b>${signedUsd(w.unrealized)}</b><i>Open PnL</i></div><div><b>${signedUsd(w.realized)}</b><i>Closed PnL</i></div>`
    + `<div><b>${Number.isFinite(w.winShare) ? w.winShare + '%' : '–'}</b><i>Closed in profit</i></div><div><b>${Number.isFinite(w.tokens) ? w.tokens : '–'}</b><i>Tokens traded</i></div><div><b>${esc(firstSeen)}</b><i>${w.firstSeenDays != null ? 'Since first trade' : 'Oldest swap shown'}</i></div></div>`
    + (holds.length ? `<div class="ws__g"><div class="ws__stack"><span class="ws__cap">The stack · top ${Math.min(10, holds.length)} by value</span><span class="ws__cap ws__cap--r">Tint = open PnL</span><canvas aria-label="Holdings stacked by value, tinted by profit or loss"></canvas></div>`
      + `<div class="ws__main"><div class="ws__tiles"><section class="ws__t"><h3>Allocation</h3>${alloc(holds, total)}</section><section class="ws__t ws__mv">${movers(holds)}</section></div>`
      + `<section><div class="ws__hh"><h3>Holdings · ${holds.length}</h3><div class="seg" role="group" aria-label="Sort holdings"><button class="chip" data-sort="v" aria-pressed="true">By value</button><button class="chip" data-sort="p" aria-pressed="false">By PnL</button></div></div><div class="ws__cards"></div>`
      + (holds.length > SHOWN ? `<button class="chip ws__all" data-w="all">Show all ${holds.length}</button>` : '') + '</section>'
      + swapsHTML + note + '</div></div>'
      : `<div class="ws__main ws__main--solo"><p class="empty">No holdings on Solana.</p>${swapsHTML}${note}</div>`);
  // the holdings as cards: the biggest first, or by open PnL; twelve until asked for all
  let sort = 'v', all = false;
  const cards = () => {
    const list = sort === 'v' ? holds : [...holds].sort((a, b) => (roi(b) ?? -Infinity) - (roi(a) ?? -Infinity));
    const el = host.querySelector('.ws__cards'); if (!el) return;
    const top = holds[0]?.value || 1;
    el.innerHTML = (all ? list : list.slice(0, SHOWN)).map(h => { const r = roi(h); return `<button class="ws__card" ${QUOTE.has(h.mint) ? 'disabled' : `data-mint="${esc(h.mint)}"`}>`
      + `<span class="ws__ct">${logoHTML(h, 'xs')}<b>${esc(h.symbol)}</b><span class="mono ${r == null ? 'ws__na' : r >= 0 ? 'up' : 'dn'}">${r == null ? '–' : pct(r * 100)}</span></span>`
      + `<span class="ws__cv"><span class="mono">${usd(h.value)}</span><span class="mono ws__sh">${h.mint === opt.here ? '<span class="here">this chart</span>' : ''}${share(h.value, total)}</span></span><span class="ws__bar"><i data-pct="${Math.max(1.5, (h.value / top) * 100).toFixed(1)}"></i></span></button>`; }).join('');
    bars(el);
  };
  cards(); bars(host);
  host.scrollTop = 0;
  opt.bind?.(() => { const el = host.querySelector('.ws__name'); if (el) el.innerHTML = named(); });

  host.onclick = e => {
    const so = e.target.closest('[data-sort]');
    if (so) { sort = so.dataset.sort; host.querySelectorAll('[data-sort]').forEach(x => x.setAttribute('aria-pressed', String(x === so))); cards(); return; }
    const b = e.target.closest('[data-w],[data-mint]'); if (!b) return;
    if (b.dataset.w === 'nick') opt.onNick?.();
    else if (b.dataset.w === 'follow' && opt.onFollow) { const on = opt.onFollow(); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '★ Following' : '☆ Follow'; }
    else if (b.dataset.w === 'all') { all = true; b.remove(); cards(); }
    else if (b.dataset.w === 'copy') navigator.clipboard?.writeText(w.address).then(() => toast('Address copied.'), () => toast(w.address));
    else if (b.dataset.mint) opt.onToken(b.dataset.mint);
  };

  const cv = host.querySelector('.ws__stack canvas');
  if (!cv) return () => {};
  // the holdings' logos on the plates' labels, drawn once they arrive (same origin: the canvas stays clean)
  const pics = new Map();
  for (const h of holds.slice(0, 8)) if (h.logo) {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { pics.set(h.mint, im); draw(); };
    im.src = '/api/logo?u=' + encodeURIComponent(h.logo);
  }
  const draw = () => {
    const F = fit(cv); if (!F) return;
    const { g, W, H } = F; g.clearRect(0, 0, W, H);
    const hs = holds.slice(0, 10); if (!hs.length) return;
    const mx = hs[0].value || 1, step = 3.2 / Math.max(1, hs.length), th = Math.min(0.26, step * 0.68);
    const C = camOf(1); C.D = 15; C.f = Math.min(H, W * 0.9) * 2.5; C.cx = W * (W < 520 ? 0.36 : 0.4); C.cy = H * 0.47;
    const L = hs.map((h, k) => {
      const r = roi(h), s = 1.05 * (0.26 + 0.74 * Math.sqrt(h.value / mx));
      return { h, r, o: { b: { buy: true }, col: r == null ? OTH : r >= 0 ? BUY : SELL, x: 0, y: 1.6 - step * (k + 0.5), z: 0, sx: s, sy: th / 2, sz: s, r: 12 } };
    });
    shadow(g, C, 0, -1.75, 1.2, 0.08);
    L.map(q => ({ q, d: rot(0, q.o.y, 0, C)[2] })).sort((a, b) => b.d - a.d).forEach(({ q }) => drawBlock(g, C, q.o, false, q.h.mint === opt.here));
    const placed = [];
    L.slice(0, 8).forEach(q => {
      const pt = PJ(q.o.sx, q.o.y, -q.o.sz, C);
      let y = pt[1];
      for (let k = 0; k < 6 && placed.some(v => Math.abs(v - y) < 26); k++) y += 26;
      placed.push(y);
      g.strokeStyle = 'rgba(10,10,10,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(pt[0], pt[1]); g.lineTo(pt[0] + 14, y); g.stroke();
      const im = pics.get(q.h.mint), x0 = pt[0] + 14;
      pill(g, x0, y, `${im ? '   ' : ''}${String(q.h.symbol).slice(0, 10)}  ${usd(q.h.value)}${q.r == null ? '' : '  ' + pct(q.r * 100)}`);
      if (im) { g.save(); g.beginPath(); g.arc(x0 + 13, y, 8, 0, 6.283); g.clip(); g.fillStyle = '#fff'; g.fill(); g.drawImage(im, x0 + 5, y - 8, 16, 16); g.restore(); }
    });
  };
  const ro = new ResizeObserver(draw); ro.observe(cv);
  return () => ro.disconnect();
}
