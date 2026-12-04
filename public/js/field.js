/* The discovery field: one glass bubble per token. Size is liquidity; the
   ring is the last 24 hours of traders, buyers (mint) against sellers
   (coral). Hover for numbers, click for the token's card. */
import { $, esc, price, pct, usd, fit, REDUCED } from './dom.js';
import { pressure } from '../lib/inside.js';
import { INK, UP, DN } from './g3d.js';

const imgs = new Map();
function logoImg(url) {
  if (!url) return null;
  let e = imgs.get(url);
  if (!e) {
    if (imgs.size > 120) imgs.delete(imgs.keys().next().value);
    e = { ok: false, img: new Image() };
    e.img.decoding = 'async';
    e.img.onload = () => { e.ok = true; };
    e.img.src = '/api/logo?u=' + encodeURIComponent(url);
    imgs.set(url, e);
  }
  return e.ok ? e.img : null;
}

export function makeField(cv, opt) {
  const F = { nodes: [], ghosts: [], rips: [], W: 0, H: 0, hover: null, last: null, items: [], box: null };
  const tip = $('#tip');

  function area() {
    const W = cv.clientWidth, H = cv.clientHeight, r = s => { const el = $(s); if (!el) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? b : null; };
    const band = r('.band'), L = r('#listpane'), R = r('#sidepane'), intro = r('#intro'), foot = 44;
    const phone = W < 720;
    const sheet = L || R, top = (intro ? intro.bottom : band ? band.bottom : 60) + (phone ? 8 : 18), bot = phone && sheet ? sheet.top - 12 : H - foot - 14;
    const left = !phone && L ? L.right + 18 : 12, right = !phone && R ? R.left - 18 : W - 12;
    return { left, right, top, bot, W, H };
  }

  function layout() {
    const A = area(); F.box = A; F.W = A.W; F.H = A.H;
    const w = Math.max(80, A.right - A.left), h = Math.max(80, A.bot - A.top), cx = (A.left + A.right) / 2, cy = (A.top + A.bot) / 2;
    const items = F.items, n = items.length;
    if (!n) { F.nodes = []; return; }
    const liq = items.map(t => Math.log10(Math.max(1e3, t.liq || 1e3))), lo = Math.min(...liq), hi = Math.max(...liq);
    const area0 = w * h * 0.42, base = Math.sqrt(area0 / (n * Math.PI));
    const rand = seeded(n * 7 + 3);
    const old = new Map(F.nodes.map(nd => [nd.t.mint, nd]));
    const N = items.map((t, k) => {
      const q = hi > lo ? (liq[k] - lo) / (hi - lo) : 0.5;
      const r = Math.max(22, Math.min(74, base * (0.62 + 0.75 * q)));
      const was = old.get(t.mint);
      return { t, r, x: was ? was.x : cx + (rand() - 0.5) * w * 0.6, y: was ? was.y : cy + (rand() - 0.5) * h * 0.6, ph: rand() * 6.28, p: pressure(t) };
    });
    for (let it = 0; it < 220; it++) {
      for (let a = 0; a < N.length; a++) {
        const P = N[a];
        for (let b = a + 1; b < N.length; b++) {
          const Q = N[b], dx = Q.x - P.x, dy = Q.y - P.y, d = Math.hypot(dx, dy) || 0.01, m = P.r + Q.r + 14;
          if (d < m) { const p = (m - d) / 2, ux = dx / d, uy = dy / d; P.x -= ux * p; P.y -= uy * p; Q.x += ux * p; Q.y += uy * p; }
        }
        P.x += (cx - P.x) * 0.006; P.y += (cy - P.y) * 0.006;
        P.x = Math.max(A.left + P.r, Math.min(A.right - P.r, P.x)); P.y = Math.max(A.top + P.r, Math.min(A.bot - P.r, P.y));
      }
    }
    F.nodes = N;
    // a faint long tail behind: decoration only
    const gr = seeded(91);
    F.ghosts = Array.from({ length: 34 }, () => ({ x: A.left + gr() * w, y: A.top + gr() * h, r: 3 + gr() * 9, ph: gr() * 6.28 }))
      .filter(gh => !N.some(nd => Math.hypot(nd.x - gh.x, nd.y - gh.y) < nd.r + gh.r + 8));
    $('#fbtns').innerHTML = N.map((nd, k) => `<button data-k="${k}">${esc(nd.t.symbol)}, ${esc(nd.t.name)}</button>`).join('');
  }

  const pos = (n, tm) => (REDUCED ? [n.x, n.y] : [n.x + Math.cos(tm * 0.35 + n.ph) * 2.4, n.y + Math.sin(tm * 0.6 + n.ph) * 3.6]);

  function draw(tm) {
    const C = fit(cv); if (!C) return;
    const { g, W, H } = C;
    if (W !== F.W || H !== F.H) layout();
    g.clearRect(0, 0, W, H);
    F.rips = F.rips.filter(rp => tm - rp.t0 < rp.d);
    for (const rp of F.rips) {
      const k = (tm - rp.t0) / rp.d;
      for (let j = 0; j < 3; j++) { const kk = k - j * 0.14; if (kk <= 0) continue; g.strokeStyle = INK; g.globalAlpha = (1 - kk) * 0.16; g.lineWidth = 1; g.beginPath(); g.arc(rp.x, rp.y, rp.r0 + kk * rp.span, 0, 6.283); g.stroke(); }
    }
    g.globalAlpha = 1;
    for (const gh of F.ghosts) {
      const x = gh.x + (REDUCED ? 0 : Math.cos(tm * 0.3 + gh.ph) * 2), y = gh.y + (REDUCED ? 0 : Math.sin(tm * 0.5 + gh.ph) * 2);
      g.fillStyle = 'rgba(255,255,255,.4)'; g.strokeStyle = 'rgba(10,10,10,.07)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, gh.r, 0, 6.283); g.fill(); g.stroke();
    }
    for (const n of F.nodes) {
      const [x, y] = pos(n, tm), hv = F.hover === n, R = n.r * (hv ? 1.06 : 1), t = n.t;
      g.fillStyle = 'rgba(10,10,10,.06)'; g.beginPath(); g.ellipse(x + 2, y + R * 0.95, R * 0.72, R * 0.14, 0, 0, 6.283); g.fill();
      const body = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
      body.addColorStop(0, 'rgba(255,255,255,.98)'); body.addColorStop(1, 'rgba(244,247,248,.86)');
      g.fillStyle = body; g.strokeStyle = hv ? 'rgba(10,10,10,.4)' : 'rgba(10,10,10,.1)'; g.lineWidth = hv ? 1.4 : 1;
      g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R - 2.5, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
      // the ring: buyers against sellers
      const rr = R - 6, a0 = -Math.PI / 2, gap = 0.06, split = a0 + n.p * Math.PI * 2;
      g.lineCap = 'round'; g.lineWidth = R > 40 ? 3 : 2.2;
      g.strokeStyle = 'rgba(10,10,10,.06)'; g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.stroke();
      if (n.p > 0.02) { g.strokeStyle = UP; g.globalAlpha = 0.85; g.beginPath(); g.arc(x, y, rr, a0 + gap, split - gap); g.stroke(); }
      if (n.p < 0.98) { g.strokeStyle = DN; g.globalAlpha = 0.85; g.beginPath(); g.arc(x, y, rr, split + gap, a0 + Math.PI * 2 - gap); g.stroke(); }
      g.globalAlpha = 1; g.lineCap = 'butt';
      // logo, symbol, change
      const img = logoImg(t.logo), big = R >= 36;
      let ty = y + 4;
      if (img && big) {
        const s = Math.min(26, R * 0.48);
        g.save(); g.beginPath(); g.arc(x, y - R * 0.3, s / 2, 0, 6.283); g.clip(); g.drawImage(img, x - s / 2, y - R * 0.3 - s / 2, s, s); g.restore();
        ty = y + R * 0.16;
      } else if (big) ty = y - 2;
      g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `650 ${Math.max(10.5, Math.min(14.5, R * 0.3))}px "Helvetica Neue",Helvetica,Arial,sans-serif`;
      const sym = String(t.symbol || '?').slice(0, 9);
      g.fillText(sym, x, ty);
      if (big) { g.font = `500 ${Math.max(9.5, Math.min(11, R * 0.22))}px ui-monospace,"SF Mono",Menlo,monospace`; g.fillStyle = t.ch24 >= 0 ? UP : DN; g.fillText(pct(t.ch24), x, ty + Math.max(13, R * 0.27)); }
      g.textAlign = 'left';
    }
  }

  function hit(e) {
    const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top, tm = performance.now() / 1000;
    let best = null;
    for (const n of F.nodes) { const [x, y] = pos(n, tm), d = Math.hypot(mx - x, my - y); if (d < n.r + 3 && (!best || d < best.d)) best = { n, d, x, y }; }
    return best;
  }
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const h = hit(e); F.hover = h ? h.n : null; cv.style.cursor = h ? 'pointer' : 'default';
    if (!h) { tip.hidden = true; F.last = null; return; }
    const t = h.n.t, p = Math.round(h.n.p * 100);
    tip.innerHTML = `<b>${esc(t.symbol)}</b> <span class="mute">${esc(t.name)}</span><div class="pr">$${price(t.price)} <span class="${t.ch24 >= 0 ? 'up' : 'dn'}">${pct(t.ch24)}</span></div>`
      + `<div class="pbar"><i class="b"></i><i class="s"></i></div><p>${p}% of 24 h traders bought · ${(t.buyers || 0) + (t.sellers || 0) || (t.buys || 0) + (t.sells || 0)} traders</p><p>Liquidity ${usd(t.liq)} · volume ${usd(t.vol24)}</p>`;
    tip.querySelector('.b').style.width = p + '%';
    tip.hidden = false;
    const bx = h.x + h.n.r + 14 > F.W - 250 ? h.x - h.n.r - 246 : h.x + h.n.r + 14;
    tip.style.left = Math.max(8, bx) + 'px'; tip.style.top = Math.max(70, Math.min(F.H - 150, h.y - 46)) + 'px';
    if (!REDUCED && F.last !== h.n) { F.last = h.n; F.rips.push({ x: h.x, y: h.y, r0: h.n.r, span: 46, t0: performance.now() / 1000, d: 1.6 }); }
  });
  cv.addEventListener('pointerleave', () => { F.hover = null; F.last = null; tip.hidden = true; });
  cv.addEventListener('click', e => { const h = hit(e); if (h) { tip.hidden = true; opt.onPick(h.n.t, { x: h.x, y: h.y, r: h.n.r }); } });
  $('#fbtns').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = F.nodes[+b.dataset.k]; if (n) opt.onPick(n.t, { x: n.x, y: n.y, r: n.r }); });
  new ResizeObserver(() => { layout(); if (REDUCED) draw(0); }).observe(cv);

  return {
    set(items) { F.items = items.filter(t => t && t.mint).slice(0, 24); layout(); if (REDUCED) draw(0); },
    frame: tm => draw(tm),
    relayout: () => layout(),
  };
}

function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
