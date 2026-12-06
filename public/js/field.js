/* The discovery field: every token ZUUM reads from CoinGecko (Trending, Top,
   New, Long tail) as one organic field, in the language of DiDo's garden.

   - The list picked on the left is lit: glass bubbles, sized by liquidity,
     ringed by the last 24 hours of traders, buyers (mint) against sellers
     (coral). Everything else ZUUM read floats faint around them, so a click
     on another list lights a different part of the same field.
   - Height means the day: risers float up, fallers sink.
   - The few that stand out are in the spotlight (a halo and a tag): the ones
     whose 24 h volume turned over their liquidity the most, and new pools.
     The hover card says why.
   - The field drifts, slowly. Scroll or pinch to zoom (names appear on the
     faint ones as you come closer), drag to move, double-click to see it
     whole. Hover for the numbers and the chart in miniature, click for the
     token's card. */
import { $, esc, price, pct, usd, fit, REDUCED } from './dom.js';
import { pressure } from '../lib/inside.js';
import { INK, UP, DN } from './g3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const MONO = 'ui-monospace,"SF Mono",Menlo,monospace', SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
const NEW_MS = 72 * 3_600_000;

const imgs = new Map();
function logoImg(url) {
  if (!url) return null;
  let e = imgs.get(url);
  if (!e) {
    if (imgs.size > 200) imgs.delete(imgs.keys().next().value);
    e = { ok: false, img: new Image() };
    e.img.decoding = 'async';
    e.img.onload = () => { e.ok = true; };
    e.img.src = '/api/logo?u=' + encodeURIComponent(url);
    imgs.set(url, e);
  }
  return e.ok ? e.img : null;
}

/* a token's depth: liquidity, else what its market cap or volume suggest */
const depth = t => t.liq || (t.mcap ? t.mcap * 0.03 : 0) || (t.vol24 ? t.vol24 * 0.3 : 0) || 2e4;
/* how hard it traded: 24 h volume over its liquidity */
const turnover = t => (t.vol24 && t.liq ? t.vol24 / Math.max(t.liq, 2e4) : 0);
const isNew = t => { const c = Date.parse(t.created || ''); return Number.isFinite(c) && Date.now() - c < NEW_MS; };

export function makeField(cv, opt) {
  const F = { nodes: [], by: new Map(), W: 0, H: 0, hover: null, last: null, focus: null, box: null, time: 0, rips: [], lastTm: 0 };
  // the view: screen = world × k + (x, y); V eases toward T
  const V = { k: 1, x: 0, y: 0 }, T = { k: 1, x: 0, y: 0 };
  const clampView = v => {
    v.k = clamp(v.k, 0.75, 3.6);
    const W = F.W || cv.clientWidth, H = F.H || cv.clientHeight;
    v.x = Math.min(W * 0.3, Math.max(W * 0.7 - W * v.k, v.x));
    v.y = Math.min(H * 0.3, Math.max(H * 0.7 - H * v.k, v.y));
    if (v.k < 1) { v.x = (W - W * v.k) / 2; v.y = (H - H * v.k) / 2; }
    return v;
  };
  const toScreen = (x, y) => [x * V.k + V.x, y * V.k + V.y];
  // zoomed in: the headline steps back, and a way back to the whole field shows
  const whole = $('#fwhole');
  const mark = () => { const z = T.k > 1.04; document.body.classList.toggle('fzoom', z); if (whole) whole.hidden = !z; };
  whole?.addEventListener('click', () => { Object.assign(T, { k: 1, x: 0, y: 0 }); mark(); if (REDUCED) Object.assign(V, T); });
  function zoomAt(sx, sy, f, now) {
    const k = clamp(T.k * f, 0.75, 3.6), q = k / T.k;
    T.x = sx - (sx - T.x) * q; T.y = sy - (sy - T.y) * q; T.k = k; clampView(T); mark();
    if (now || REDUCED) Object.assign(V, T);
  }
  const tip = $('#tip');

  /* the open water between the panes, under the headline */
  function area() {
    const W = cv.clientWidth, H = cv.clientHeight, r = s => { const el = $(s); if (!el) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? b : null; };
    const band = r('.band'), L = r('#listpane'), R = r('#sidepane'), intro = r('#intro'), foot = 44;
    const phone = W < 720;
    const sheet = L || R, top = (intro ? intro.bottom : band ? band.bottom : 60) + (phone ? 8 : 22), bot = phone && sheet ? sheet.top - 12 : H - foot - 18;
    const left = !phone && L ? L.right + 18 : 10, right = !phone && R ? R.left - 18 : W - 10;
    return { left, right, top, bot, W, H, phone };
  }
  const scale = () => { const A = F.box; return A ? clamp(Math.min(A.right - A.left, A.bot - A.top) / 560, 0.62, 1.15) : 1; };

  /* Sizes and targets, from the tokens and the room there is. Positions stay
     with the node: a token already in the field keeps its place. */
  function measure() {
    const A = area(); F.box = A; F.W = A.W; F.H = A.H;
    const w = Math.max(80, A.right - A.left), h = Math.max(80, A.bot - A.top), s = scale();
    const lit = F.nodes.filter(n => n.lit), nl = Math.max(1, lit.length);
    const lq = n => Math.log10(Math.max(1e3, depth(n.t)));
    const lo = Math.min(...lit.map(lq), 9), hi = Math.max(...lit.map(lq), 3);
    // a longer list shares the room: its bubbles shrink a little so the faint field still shows
    const frac = (A.phone ? 0.3 : 0.33) * Math.pow(Math.min(1, 16 / nl), 0.4);
    const base = Math.sqrt((w * h * frac) / (nl * Math.PI));
    for (const n of F.nodes) {
      const q = hi > lo ? clamp((lq(n) - lo) / (hi - lo), 0, 1) : 0.5;
      n.rl = clamp(base * (0.6 + 0.72 * q), A.phone ? 15 : 20, A.phone ? 46 : 70);
      n.rf = (2.6 + 1.9 * clamp(lq(n) - 4, 0, 5)) * s;
      // height is the day: +40 % or more at the top, -40 % or less at the bottom
      const c = n.t.ch24 == null ? 0 : clamp(n.t.ch24, -60, 60) / 60, up = Math.sign(c) * Math.sqrt(Math.abs(c));
      n.ty = A.top + (0.5 - 0.4 * up) * h;
      n.tyf = A.top + (n.lane * 0.65 + (0.5 - 0.4 * up) * 0.35) * h;
    }
    $('#fbtns').innerHTML = lit.map(n => `<button data-k="${esc(n.t.mint)}">${esc(n.t.symbol)}, ${esc(n.t.name)}</button>`).join('');
  }
  const R = n => n.rf + (n.rl - n.rf) * n.lit01;

  /* Every token read, and the mints of the list picked (lit, in its order). */
  function set(all, litMints) {
    const A = area(), first = !F.nodes.length;
    const want = new Set(litMints), seen = new Set(), rand = seeded(all.length * 13 + litMints.length);
    // the faint ones: the deepest first, as many as the room takes
    const cap = A.phone ? 60 : 120;
    const keep = all.filter(t => t && t.mint && !want.has(t.mint)).sort((a, b) => depth(b) - depth(a)).slice(0, cap);
    const list = litMints.map(m => all.find(t => t.mint === m)).filter(Boolean).concat(keep);
    const nodes = [];
    for (const t of list) {
      if (seen.has(t.mint)) continue; seen.add(t.mint);
      let n = F.by.get(t.mint);
      if (!n) {
        n = { t, x: A.left + rand() * Math.max(1, A.right - A.left), y: 0, vx: 0, vy: 0, ph: rand() * TAU, lane: 0.08 + rand() * 0.84, lit01: 0, spot01: 0, born: 0, fresh: true };
      }
      n.t = t; n.lit = want.has(t.mint);
      nodes.push(n);
    }
    F.nodes = nodes; F.by = new Map(nodes.map(n => [n.t.mint, n]));
    if (F.hover && !F.by.has(F.hover.t.mint)) { F.hover = null; tip.hidden = true; }
    // the spotlight: the lit ones that turned over their liquidity the most, and new pools
    const lit = nodes.filter(n => n.lit);
    const hot = lit.filter(n => turnover(n.t) >= 0.5).sort((a, b) => turnover(b.t) - turnover(a.t)).slice(0, lit.length > 8 ? 4 : 2);
    // new pools: only where they are the exception (on the New list every one is), the two youngest
    const young = lit.filter(n => isNew(n.t)).sort((a, b) => Date.parse(b.t.created) - Date.parse(a.t.created));
    const fresh = young.length <= lit.length / 4 ? young.slice(0, 2) : [];
    for (const n of nodes) {
      n.isNew = fresh.includes(n);
      n.spot = n.lit && (hot.includes(n) || n.isNew);
      n.why = hot.includes(n) ? `In the spotlight: traded ${turnover(n.t).toFixed(1)}× its liquidity in 24 h` : n.isNew ? 'In the spotlight: a pool opened in the last three days' : '';
    }
    measure();
    // a fresh field settles out of sight first, then rises into place
    for (const n of nodes) if (n.fresh) { n.y = (n.lit ? n.ty : n.tyf) + (rand() - 0.5) * 40; n.lit01 = n.lit ? 1 : 0; }
    if (first) for (let i = 0; i < 160; i++) step(1 / 30, false);
    for (const n of nodes) if (n.fresh) { n.fresh = false; n.born = REDUCED ? 1 : 0; if (!REDUCED && first) n.y += 26 + rand() * 30; }
  }

  function step(dt, drift = true) {
    const A = F.box; if (!A) return;
    const s = scale(), calm = V.k > 1.5 ? 0.3 : 1, N = F.nodes, t = F.time;
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      n.lit01 += ((n.lit ? 1 : 0) - n.lit01) * Math.min(1, dt * 3.2);
      n.spot01 += ((n.spot ? 1 : 0) - n.spot01) * Math.min(1, dt * 2.4);
      n.born += (1 - n.born) * Math.min(1, dt * 1.6);
      n._r = R(n); n._pad = n.lit ? 8 + n.spot01 * 14 : 2;
      n.vy += ((n.lit ? n.ty : n.tyf) - n.y) * (n.lit ? 0.5 : 0.22) * dt;
      if (n.lit) n.vx += ((A.left + A.right) / 2 - n.x) * 0.02 * dt;
      if (drift && !REDUCED) {
        // slow and small: alive without asking to be watched
        n.vx += Math.sin(t * 0.13 + i * 1.7) * 1.5 * dt;
        n.vy += Math.cos(t * 0.11 + i * 2.3) * 0.95 * dt;
        n.ph += dt * 0.9;
      }
    }
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i], b = N[j], dx = b.x - a.x, dy = b.y - a.y;
      const m = a._r + b._r + Math.max(a._pad, b._pad) * s + (a.lit && b.lit ? 6 : 2), d2 = dx * dx + dy * dy;
      if (d2 >= m * m) continue;
      const d = Math.sqrt(d2) || 0.01, push = ((m - d) / d) * 0.5 * Math.min(1, dt * 9);
      // a lit bubble holds its place; the faint ones make way
      const wa = b.lit && !a.lit ? 1.7 : a.lit && !b.lit ? 0.3 : 1;
      a.x -= dx * push * wa; a.y -= dy * push * wa; b.x += dx * push * (2 - wa); b.y += dy * push * (2 - wa);
    }
    for (const n of N) {
      n.vx *= 0.93; n.vy *= 0.93; n.x += n.vx * dt * 18 * calm; n.y += n.vy * dt * 18 * calm;
      const r = n._r, below = n.spot01 * 4;
      n.x = clamp(n.x, A.left + r, Math.max(A.left + r, A.right - r));
      n.y = clamp(n.y, A.top + r + n.spot01 * 14, Math.max(A.top + r, A.bot - r - below));
    }
  }

  /* ---------- drawing ---------- */
  function glass(g, x, y, r, a, hot) {
    // contact shadow, the body lit from the top left, rim and highlight
    g.globalAlpha = a;
    g.fillStyle = 'rgba(10,10,10,.07)'; g.beginPath(); g.ellipse(x + 2, y + r * 0.96, r * 0.74, r * 0.15, 0, 0, TAU); g.fill();
    const body = g.createRadialGradient(x - r * 0.34, y - r * 0.42, r * 0.06, x, y, r);
    body.addColorStop(0, 'rgba(255,255,255,.99)'); body.addColorStop(0.55, 'rgba(255,255,255,.9)'); body.addColorStop(0.88, 'rgba(240,244,246,.84)'); body.addColorStop(1, 'rgba(10,10,10,.09)');
    g.fillStyle = body; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.lineWidth = hot ? 1.3 : 0.9; g.strokeStyle = hot ? 'rgba(10,10,10,.55)' : 'rgba(10,10,10,.13)'; g.stroke();
    g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(x, y, Math.max(0.5, r - 2.2), Math.PI * 1.06, Math.PI * 1.46); g.stroke();
    g.save(); g.translate(x - r * 0.36, y - r * 0.5); g.rotate(-0.6); g.scale(1, 0.52);
    const hl = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.34); hl.addColorStop(0, 'rgba(255,255,255,1)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.beginPath(); g.arc(0, 0, r * 0.34, 0, TAU); g.fill(); g.restore();
  }
  function ring(g, n, x, y, r, a) {
    const rr = r - Math.max(4.5, r * 0.11); if (rr < 2) return;
    const a0 = -Math.PI / 2, gap = 0.06, p = pressure(n.t), split = a0 + p * TAU;
    g.lineCap = 'round'; g.lineWidth = r > 40 ? 3 : r > 26 ? 2.4 : 1.8;
    g.globalAlpha = a; g.strokeStyle = 'rgba(10,10,10,.06)'; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke();
    if (n.t.buyers != null || n.t.buys != null) {
      g.globalAlpha = a * 0.88;
      if (p > 0.02) { g.strokeStyle = UP; g.beginPath(); g.arc(x, y, rr, a0 + gap, split - gap); g.stroke(); }
      if (p < 0.98) { g.strokeStyle = DN; g.beginPath(); g.arc(x, y, rr, split + gap, a0 + TAU - gap); g.stroke(); }
    }
    g.lineCap = 'butt'; g.globalAlpha = 1;
  }
  function tag(g, word, x, y, a) {
    g.font = `700 7.5px ${MONO}`; const label = word.split('').join(' '), w = g.measureText(label).width + 12, h = 14;
    g.globalAlpha = a; g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x, y + 0.5); g.globalAlpha = 1;
  }
  function halo(g, n, x, y, r, tm) {
    const a = n.spot01; if (a < 0.02) return;
    const h = g.createRadialGradient(x, y, r * 0.9, x, y, r * 2.1);
    h.addColorStop(0, `rgba(10,10,10,${0.09 * a})`); h.addColorStop(0.45, `rgba(10,10,10,${0.035 * a})`); h.addColorStop(1, 'rgba(10,10,10,0)');
    g.fillStyle = h; g.beginPath(); g.arc(x, y, r * 2.1, 0, TAU); g.fill();
    // the beacon: a thin ring that leaves it now and then
    if (!REDUCED) {
      const k = ((tm * 0.32 + n.ph * 0.1) % 1);
      g.globalAlpha = a * (1 - k) * 0.35; g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + 6 + k * 26, 0, TAU); g.stroke(); g.globalAlpha = 1;
    }
    g.globalAlpha = a * 0.5; g.strokeStyle = INK; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.arc(x, y, r + 7, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  }

  function draw(tm) {
    const C = fit(cv); if (!C) return;
    const { g, W, H } = C;
    if (W !== F.W || H !== F.H) { measure(); clampView(T); Object.assign(V, T); }
    const dt = Math.min(0.05, Math.max(0, tm - (F.lastTm || tm))); F.lastTm = tm; F.time += dt;
    step(dt || 1 / 60);
    g.clearRect(0, 0, W, H);
    for (const k of ['k', 'x', 'y']) V[k] += (T[k] - V[k]) * (REDUCED ? 1 : 0.22);
    g.save(); g.translate(V.x, V.y); g.scale(V.k, V.k);
    const k = V.k, fNames = ease(k, 1.35, 1.9), fMore = ease(k, 2.1, 2.7), inv = 1 / k, ts = Math.pow(k, -0.6);
    // ripples from a hover
    F.rips = F.rips.filter(rp => tm - rp.t0 < rp.d);
    for (const rp of F.rips) {
      const q = (tm - rp.t0) / rp.d;
      for (let j = 0; j < 3; j++) { const qq = q - j * 0.14; if (qq <= 0) continue; g.strokeStyle = INK; g.globalAlpha = (1 - qq) * 0.14; g.lineWidth = inv; g.beginPath(); g.arc(rp.x, rp.y, rp.r0 + qq * rp.span, 0, TAU); g.stroke(); }
    }
    g.globalAlpha = 1;
    const labels = [], taken = [];
    // faint first, then the lit ones, the spotlight on top
    const order = F.nodes.slice().sort((a, b) => (a.lit01 + a.spot01) - (b.lit01 + b.spot01));
    for (const n of order) {
      const t = n.t, hv = F.hover === n, fo = F.focus === t.mint;
      const breath = n.lit && !REDUCED ? 1 + 0.018 * Math.sin(n.ph) : 1;
      const r = n._r * breath * (hv || fo ? 1.05 : 1), x = n.x, y = n.y;
      const sx = x * k + V.x, sy = y * k + V.y;
      if (sx + r * k < -60 || sx - r * k > W + 60 || sy + r * k < -60 || sy - r * k > H + 60) continue;
      const born = n.born, fa = (1 - n.lit01) * born, la = n.lit01 * born;
      // faint: a small glass bead
      if (fa > 0.01) {
        g.globalAlpha = fa;
        g.fillStyle = hv || fo ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.42)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.strokeStyle = hv || fo ? 'rgba(10,10,10,.5)' : 'rgba(10,10,10,.14)'; g.lineWidth = 0.8 * inv + 0.2; g.stroke();
        if (r > 3) { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 0.9; g.beginPath(); g.arc(x, y, r - 0.6, Math.PI * 1.08, Math.PI * 1.62); g.stroke(); }
        if (r * k > 4 && (fNames > 0 || hv || fo)) labels.push({ n, x, y: y + r + 9 * inv, a: hv || fo ? 1 : fNames * fa, pri: hv || fo ? 1e9 : r });
        g.globalAlpha = 1;
      }
      if (la > 0.01) {
        halo(g, n, x, y, r, tm);
        glass(g, x, y, r, la, hv || fo);
        ring(g, n, x, y, r, la);
        if (fo) { g.globalAlpha = 0.55; g.strokeStyle = INK; g.lineWidth = inv; g.beginPath(); g.arc(x, y, r + 12, 0, TAU); g.stroke(); g.globalAlpha = 1; }
        // logo, symbol, the day's change
        const img = logoImg(t.logo), big = r * k >= 34;  // by its size on screen
        let ty = y + 4;
        g.globalAlpha = la;
        if (img && big) {
          const s = Math.min(28, r * 0.48);
          g.save(); g.beginPath(); g.arc(x, y - r * 0.3, s / 2, 0, TAU); g.clip(); g.drawImage(img, x - s / 2, y - r * 0.3 - s / 2, s, s); g.restore();
          ty = y + r * 0.17;
        } else if (big) ty = y - 2;
        g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `650 ${clamp(r * 0.3, 9.5, 14.5) * ts}px ${SANS}`;
        g.fillText(String(t.symbol || '?').slice(0, 9), x, ty);
        if (big && t.ch24 != null) { g.font = `500 ${clamp(r * 0.22, 9, 11) * ts}px ${MONO}`; g.fillStyle = t.ch24 >= 0 ? UP : DN; g.fillText(pct(t.ch24), x, ty + Math.max(13, r * 0.27) * ts); }
        if (n.spot01 > 0.02) { g.save(); g.translate(x, y - r - 13 * ts); g.scale(ts, ts); tag(g, n.isNew ? 'NEW' : 'HOT', 0, 0, la * n.spot01); g.restore(); }
        if (!big && fNames > 0 && t.ch24 != null) labels.push({ n, x, y: y + r + 9 * inv, a: fNames * la, pri: 1e8 + r, ch: true });
        g.globalAlpha = 1;
      }
    }
    // names on the faint ones as the field comes closer: the bigger first, none over another
    if (labels.length) {
      labels.sort((p, q) => q.pri - p.pri);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const l of labels) {
        const t = l.n.t, txt = String(t.symbol || '?').slice(0, 10), more = (fMore > 0 || l.ch) && t.ch24 != null ? pct(t.ch24) : '';
        g.font = `600 ${9.5 * inv}px ${MONO}`;
        const w1 = g.measureText(txt).width; g.font = `500 ${9 * inv}px ${MONO}`; const w2 = more ? g.measureText(more).width + 5 * inv : 0;
        const w = w1 + w2, b = [l.x - w / 2 - 2 * inv, l.y - 6 * inv, l.x + w / 2 + 2 * inv, l.y + 6 * inv];
        if (taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        taken.push(b);
        g.globalAlpha = Math.min(1, l.a);
        g.font = `600 ${9.5 * inv}px ${MONO}`; g.fillStyle = 'rgba(10,10,10,.72)'; g.textAlign = 'left'; g.fillText(txt, l.x - w / 2, l.y);
        if (more) { g.font = `500 ${9 * inv}px ${MONO}`; g.fillStyle = t.ch24 >= 0 ? UP : DN; g.fillText(more, l.x - w / 2 + w1 + 5 * inv, l.y); }
        g.textAlign = 'center';
      }
      g.globalAlpha = 1;
    }
    g.restore();
    if (F.hover) { const [hx, hy] = toScreen(F.hover.x, F.hover.y); placeTip(hx, hy, F.hover._r * V.k); }
  }

  /* the bubble under a pointer: world position, and where it sits on screen */
  function hit(e) {
    const b = cv.getBoundingClientRect(), mx = (e.clientX - b.left - V.x) / V.k, my = (e.clientY - b.top - V.y) / V.k;
    let best = null;
    for (const n of F.nodes) {
      if (n.born < 0.3) continue;
      const d = Math.hypot(mx - n.x, my - n.y), reach = Math.max(n._r + 3, 9 / V.k);
      // a lit bubble wins over a faint one under the same pointer
      if (d < reach && (!best || (n.lit && !best.n.lit) || (n.lit === best.n.lit && d < best.d))) best = { n, d };
    }
    if (best) { [best.sx, best.sy] = toScreen(best.n.x, best.n.y); best.sr = best.n._r * V.k; }
    return best;
  }
  let miniT = 0;
  function showTip(h) {
    const n = h.n, t = n.t, p = Math.round(pressure(t) * 100), fresh = F.last !== n, traders = (t.buyers || 0) + (t.sellers || 0) || (t.buys || 0) + (t.sells || 0);
    if (fresh) {
      tip.innerHTML = `<b>${esc(t.symbol)}</b> <span class="mute">${esc(t.name)}</span><div class="pr">$${price(t.price)} <span class="${t.ch24 >= 0 ? 'up' : 'dn'}">${pct(t.ch24)}</span></div>`
        + (n.why ? `<p class="tip__why">${esc(n.why)}</p>` : '')
        + (opt.mini ? '<canvas class="tip__mini" aria-hidden="true"></canvas>' : '')
        + (traders ? `<div class="pbar"><i class="b"></i><i class="s"></i></div><p>${p}% of 24 h traders bought · ${traders} traders</p>` : '')
        + `<p>${t.liq ? `Liquidity ${usd(t.liq)} · ` : t.mcap ? `Market cap ${usd(t.mcap)} · ` : ''}volume ${usd(t.vol24)}</p>`
        + (n.lit ? '' : `<p class="tip__on">${esc(opt.listOf?.(t.mint) || 'Read by ZUUM')}</p>`);
      const bar = tip.querySelector('.b'); if (bar) bar.style.width = p + '%';
      // the chart in miniature, once the pointer rests on the bubble a moment
      clearTimeout(miniT);
      const mc = tip.querySelector('.tip__mini');
      if (mc) miniT = setTimeout(() => { if (F.hover === n) opt.mini(t, mc); }, 140);
      if (!REDUCED) F.rips.push({ x: n.x, y: n.y, r0: n._r, span: 46, t0: performance.now() / 1000, d: 1.6 });
      F.last = n;
    }
    tip.hidden = false;
    placeTip(h.sx, h.sy, h.sr);
  }
  function placeTip(sx, sy, sr) {
    const tw = tip.offsetWidth || 248, th = tip.offsetHeight || 200;
    const bx = sx + sr + 14 > F.W - tw - 10 ? sx - sr - tw - 14 : sx + sr + 14;
    tip.style.left = Math.max(8, bx) + 'px'; tip.style.top = Math.max(70, Math.min(F.H - th - 50, sy - 46)) + 'px';
  }

  // pointers: hover, drag to pan, two fingers to pinch
  const P = new Map();
  let drag = null, pinch = null, moved = 0;
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    P.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId);
    if (P.size === 1) { drag = { x: e.clientX, y: e.clientY }; moved = 0; }
    if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; moved = 99; tip.hidden = true; }
  });
  cv.addEventListener('pointermove', e => {
    if (P.has(e.pointerId)) P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && P.size >= 2) {
      const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, r = cv.getBoundingClientRect();
      T.x += mx - pinch.mx; T.y += my - pinch.my;
      zoomAt(mx - r.left, my - r.top, d / pinch.d, true);
      pinch = { d, mx, my }; return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy); drag = { x: e.clientX, y: e.clientY };
      if (moved > 5) { T.x += dx; T.y += dy; clampView(T); Object.assign(V, T); cv.style.cursor = 'grabbing'; tip.hidden = true; F.hover = null; F.last = null; return; }
    }
    if (e.pointerType === 'touch') return;
    const h = hit(e); F.hover = h ? h.n : null; cv.style.cursor = h ? 'pointer' : 'grab';
    opt.onHover?.(h ? h.n.t.mint : null);
    if (!h) { tip.hidden = true; F.last = null; return; }
    showTip(h);
  });
  const up = e => { P.delete(e.pointerId); if (P.size < 2) pinch = null; if (!P.size) { drag = null; cv.style.cursor = 'grab'; } };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { up(e); moved = 99; });
  cv.addEventListener('pointerleave', () => { F.hover = null; F.last = null; tip.hidden = true; opt.onHover?.(null); });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const r = cv.getBoundingClientRect(), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)));
    tip.hidden = true; F.last = null; F.hover = null;
  }, { passive: false });
  cv.addEventListener('dblclick', e => { if (!hit(e)) whole?.click(); });
  cv.addEventListener('click', e => { if (moved > 5) return; const h = hit(e); if (h) { tip.hidden = true; opt.onPick(h.n.t, { x: h.sx, y: h.sy, r: h.sr }); } });
  $('#fbtns').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = F.by.get(b.dataset.k); if (n) { const [x, y] = toScreen(n.x, n.y); opt.onPick(n.t, { x, y, r: n._r * V.k }); } });
  new ResizeObserver(() => measure()).observe(cv);

  return {
    set,
    frame: tm => draw(tm),
    relayout: () => measure(),
    /* a row of the list under the pointer: its bubble steps forward */
    focus: mint => { F.focus = mint || null; },
    get zoomed() { return Math.abs(T.k - 1) > 0.01; },
    reset() { whole?.click(); },
    /* test hook: where a token's bubble is on screen, and how the field stands */
    probe: mint => { const n = F.by.get(mint); if (!n) return null; const [x, y] = toScreen(n.x, n.y); const b = cv.getBoundingClientRect(); return { x: b.left + x, y: b.top + y, r: n._r * V.k, lit: n.lit, spot: n.spot }; },
    get count() { return { all: F.nodes.length, lit: F.nodes.filter(n => n.lit).length, spot: F.nodes.filter(n => n.spot).length }; },
  };
}

function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
