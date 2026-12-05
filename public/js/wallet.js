/* The wallet scan: any Solana wallet, through CoinGecko's wallet data.
   What it holds (plates by value, tinted by profit or loss), how it did
   (open and closed PnL), and its latest swaps. Reading only: ZUUM never
   connects a wallet. */
import { esc, usd, short, pct, ago, fit, toast, logoHTML } from './dom.js';
import { BUY, SELL, OTH, PJ, camOf, drawBlock, shadow, pill, rot } from './g3d.js';

const QUOTE = new Set(['So11111111111111111111111111111111111111112', '11111111111111111111111111111111', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const roi = h => (h.unrealized == null || h.value == null || h.value - h.unrealized <= 0 ? null : h.unrealized / (h.value - h.unrealized));
const signedUsd = v => (v == null || !Number.isFinite(v) ? '–' : `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '+' : '-'}${usd(Math.abs(v))}</span>`);

export function renderWallet(host, w, opt) {
  const tags = [];
  if (w.value >= 250_000) tags.push(['Whale', true]);
  if (w.tokens >= 150) tags.push(['Busy: ' + w.tokens + ' tokens', false]);
  if (w.firstSeenDays != null && w.firstSeenDays < 7) tags.push([`Fresh, ${w.firstSeenDays} days`, false]);
  if (opt.label) tags.push([opt.label, true]);
  const holds = (w.holdings || []).filter(h => h.value > 0.5);
  const firstSeen = w.firstSeenDays != null ? `${w.firstSeenDays} d` : w.swaps?.length ? ago(w.swaps[w.swaps.length - 1].t).replace(' ago', '') : '–';
  const named = () => { const n = opt.nick?.(); return `<span class="addr${n ? ' addr--nk' : ''}" title="${esc(w.address)}">${esc(n || short(w.address))}</span>${n ? `<span class="ws__a mono">${esc(short(w.address))}</span>` : ''}`; };
  host.innerHTML = `<div class="ws__h"><span class="ws__name">${named()}</span><button class="chip chip--ic ws__nk" data-w="nick" aria-label="Nickname this wallet" title="Nickname"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8M3 10.2 10.9 2.3a1 1 0 0 1 1.4 0l1.4 1.4a1 1 0 0 1 0 1.4L5.8 13 2.5 13.5 3 10.2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>`
    + `<button class="chip" data-w="follow" aria-pressed="${!!opt.followed?.()}">${opt.followed?.() ? '★ Following' : '☆ Follow'}</button>`
    + `<button class="chip" data-w="copy">Copy address</button><a class="chip" href="https://solscan.io/account/${encodeURIComponent(w.address)}" target="_blank" rel="noopener noreferrer">Solscan ↗</a>`
    + `<div class="tags">${tags.map(([t, k]) => `<span class="tag${k ? ' tag--k' : ''}">${esc(t)}</span>`).join('') || '<span class="tag">Wallet</span>'}</div></div>`
    + `<div class="kpis"><div><b>${usd(w.value)}</b><i>Holdings on Solana</i></div><div><b>${signedUsd(w.unrealized)}</b><i>Open PnL</i></div><div><b>${signedUsd(w.realized)}</b><i>Closed PnL</i></div>`
    + `<div><b>${w.winShare == null ? '–' : w.winShare + '%'}</b><i>Closed in profit</i></div><div><b>${w.tokens ?? '–'}</b><i>Tokens traded</i></div><div><b>${esc(firstSeen)}</b><i>${w.firstSeenDays != null ? 'Since first trade' : 'Oldest swap shown'}</i></div></div>`
    + `<div class="ws__g"><div class="ws__stack"><canvas aria-label="Holdings stacked by value, tinted by profit or loss"></canvas></div><div class="ws__l">`
    + `<div><h3>Holdings · ${holds.length}</h3>${holds.length ? holds.slice(0, 20).map(h => { const r = roi(h); return `<button class="hrow" ${QUOTE.has(h.mint) ? 'disabled' : `data-mint="${esc(h.mint)}"`}>${logoHTML(h, 'xs')}<span><b>${esc(h.symbol)}</b>${h.mint === opt.here ? '<span class="here">this chart</span>' : ''}</span><span class="mono">${usd(h.value)}</span><span class="mono ${r == null ? '' : r >= 0 ? 'up' : 'dn'}">${r == null ? '–' : pct(r * 100)}</span></button>`; }).join('') : '<p class="empty">No holdings on Solana.</p>'}</div>`
    + `<div><h3>Latest swaps</h3>${w.swaps?.length ? w.swaps.slice(0, 12).map(s => `<div class="srow"><span class="mute">${esc(ago(s.t))}</span><span class="side-b ${s.buy ? 'up' : 'dn'}">${s.buy ? '▲ buy' : '▼ sell'}</span><b class="srow__t">${logoHTML(s, 'xs')}${esc(s.symbol || short(s.mint))}</b><span class="mono">${usd(s.usd)}</span></div>`).join('') : '<p class="empty">No swaps in CoinGecko\'s recent wallet trades.</p>'}</div>`
    + `<p class="note">Holdings, PnL and swaps from CoinGecko's wallet data on Solana. Tags and the profit share are ZUUM's own reading. Click a holding to open its chart.</p></div></div>`;
  host.scrollTop = 0;
  opt.bind?.(() => { const el = host.querySelector('.ws__name'); if (el) el.innerHTML = named(); });

  host.onclick = e => {
    const b = e.target.closest('[data-w],[data-mint]'); if (!b) return;
    if (b.dataset.w === 'nick') opt.onNick?.();
    else if (b.dataset.w === 'follow' && opt.onFollow) { const on = opt.onFollow(); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '★ Following' : '☆ Follow'; }
    else if (b.dataset.w === 'copy') navigator.clipboard?.writeText(w.address).then(() => toast('Address copied.'), () => toast(w.address));
    else if (b.dataset.mint) opt.onToken(b.dataset.mint);
  };

  const cv = host.querySelector('canvas');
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
