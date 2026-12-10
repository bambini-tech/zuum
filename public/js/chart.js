/* The chart in the window: scroll to zoom, drag to pan, like any chart.
   Click a candle (its body and wicks, not the column) to anchor it; the
   same scroll then closes in on that candle, and past the last step it
   opens in Cinema. */
import { price, fit, REDUCED } from './dom.js';
import { INK, UP, DN, pill } from './g3d.js';

const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const PR = 74, PB = 28, PT = 34, OPEN_AT = 3.05, OPEN_PUSH = 150;

export function makeChart(cv, opt) {
  const S = { c: [], tf: 3_600_000, tfKey: '1h', cnt: 60, end: 0, anchor: null, acc: 0, hover: null, drag: null, boxes: [], W: 0, H: 0, rect: null, follow: new Set(), pts: new Map(), pinch: null, ta: null };

  function draw() {
    const F = fit(cv); if (!F) return;
    const { g, W, H } = F; S.W = W; S.H = H; g.clearRect(0, 0, W, H);
    const c = S.c, n = c.length; if (!n) return;
    const pw = W - PR, ph = H - PT - PB, vh = ph * 0.14, yh = ph - vh - 12, start = S.end - S.cnt;
    const i0 = Math.max(0, Math.floor(start)), i1 = Math.min(n - 1, Math.ceil(S.end)), vis = c.slice(i0, i1 + 1);
    if (!vis.length) return;
    let lo = Math.min(...vis.map(d => d[3])), hi = Math.max(...vis.map(d => d[2]));
    const pad = (hi - lo) * 0.08 || hi * 0.01; lo = Math.max(0, lo - pad); hi += pad;   // a price is never below zero, nor its axis
    const y = p => PT + ((hi - p) / (hi - lo)) * yh, x = i => ((i + 0.5 - start) / S.cnt) * pw, cw = pw / S.cnt, bw = Math.max(1.5, Math.min(cw * 0.64, 96));

    // grid and price axis
    g.font = '500 10.5px ui-monospace,"SF Mono",Menlo,monospace'; g.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) {
      const p = lo + ((hi - lo) * k) / 4, yy = Math.round(y(p)) + 0.5;
      g.strokeStyle = 'rgba(10,10,10,.05)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, yy); g.lineTo(pw, yy); g.stroke();
      g.fillStyle = 'rgba(10,10,10,.42)'; g.fillText(price(p), pw + 10, yy);
    }
    // the technical read's zones: entry at support, exit at resistance
    if (S.ta) zones(g, S.ta, y, pw, yh);
    const halo = (i, strong) => {
      const d = c[i], X = x(i), p = Math.max(5, Math.min(10, bw * 0.25)), y0 = y(d[2]) - p, y1 = y(d[3]) + p;
      g.fillStyle = strong ? 'rgba(255,255,255,.82)' : 'rgba(255,255,255,.55)'; g.strokeStyle = strong ? 'rgba(10,10,10,.6)' : 'rgba(10,10,10,.16)'; g.lineWidth = strong ? 1.5 : 1;
      g.beginPath(); g.roundRect(X - bw / 2 - p, y0, bw + p * 2, Math.max(14, y1 - y0), Math.min(12, (bw + p * 2) / 2)); g.fill(); g.stroke(); g.lineWidth = 1;
    };
    if (S.hover != null && S.hover !== S.anchor && S.hover >= i0 && S.hover <= i1) halo(S.hover, false);
    if (S.anchor != null && S.anchor >= i0 && S.anchor <= i1) halo(S.anchor, true);

    S.boxes = []; S.rect = null;
    const mv = Math.max(...vis.map(d => d[5])) || 1;
    for (let i = i0; i <= i1; i++) {
      const d = c[i], up = d[4] >= d[1], col = up ? UP : DN, X = x(i), top = y(Math.max(d[1], d[4])), bh = Math.max(1.5, Math.abs(y(d[1]) - y(d[4])));
      g.strokeStyle = col; g.lineWidth = Math.max(1, Math.min(3, bw * 0.06)); g.beginPath(); g.moveTo(X, y(d[2])); g.lineTo(X, y(d[3])); g.stroke();
      g.fillStyle = col; g.beginPath(); g.roundRect(X - bw / 2, top, bw, bh, Math.min(6, bw * 0.14, bh / 2)); g.fill();
      g.globalAlpha = 0.22; g.beginPath(); g.roundRect(X - bw / 2, PT + ph - (d[5] / mv) * vh, bw, (d[5] / mv) * vh, Math.min(3, bw * 0.1)); g.fill(); g.globalAlpha = 1;
      // a candle whose trades are already read: a small mark under it
      if (opt.trades(i) > 0 && bw >= 3) { g.fillStyle = 'rgba(10,10,10,.5)'; g.beginPath(); g.arc(X, PT + ph + 6, Math.min(2.2, bw * 0.18), 0, 6.283); g.fill(); }
      if (S.follow.has(i)) { g.strokeStyle = INK; g.lineWidth = 2; g.fillStyle = '#fff'; g.beginPath(); g.arc(X, y(d[2]) - 12, 4.5, 0, 6.283); g.fill(); g.stroke(); g.lineWidth = 1; }
      S.boxes.push([i, X - bw / 2 - 6, y(d[2]) - 6, X + bw / 2 + 6, Math.max(y(d[3]) + 6, y(d[2]) + 18)]);
      if (i === S.anchor) S.rect = [X - bw / 2, top, bw, bh];
    }
    zoneTags(g, pw);
    // last price
    const lp = c[n - 1][4], ly = y(lp);
    if (ly > PT && ly < PT + yh) {
      g.setLineDash([2, 3]); g.strokeStyle = 'rgba(10,10,10,.35)'; g.beginPath(); g.moveTo(0, ly); g.lineTo(pw, ly); g.stroke(); g.setLineDash([]);
      g.fillStyle = INK; g.beginPath(); g.roundRect(pw + 3, ly - 11, PR - 8, 22, 11); g.fill();
      g.fillStyle = '#fff'; g.font = '500 10.5px ui-monospace,"SF Mono",Menlo,monospace'; g.fillText(price(lp), pw + 10, ly + 0.5);
    }
    // time axis
    g.font = '500 10px ui-monospace,"SF Mono",Menlo,monospace'; g.fillStyle = 'rgba(10,10,10,.42)'; g.textAlign = 'center';
    const step = Math.max(1, Math.round(S.cnt / Math.max(3, Math.floor(pw / 110))));
    for (let i = Math.ceil(Math.max(0, start) / step) * step; i <= i1; i += step) g.fillText(timeLabel(c[i][0]), Math.max(24, Math.min(pw - 24, x(i))), H - 11);
    g.textAlign = 'left';
    // the anchor's label, and the hovered candle's numbers
    if (S.anchor != null && S.anchor >= i0 && S.anchor <= i1) {
      const d = c[S.anchor], xa = x(S.anchor), ok = opt.openable(S.anchor);
      const txt = !ok ? 'ANCHORED · NOTHING TRADED' : S.cnt <= OPEN_AT ? 'KEEP SCROLLING IN' : TOUCH ? 'ANCHORED · PINCH IN' : 'ANCHORED · SCROLL IN OR DOUBLE-CLICK';
      g.font = '500 11px ui-monospace,"SF Mono",Menlo,monospace';
      const w = g.measureText(txt).width + 18, right = xa + bw / 2 + 12;
      pill(g, right + w < pw ? right : Math.max(8, xa - bw / 2 - 12 - w), Math.max(PT + 14, y(d[2])), txt, null, true);
    }
    const hv = S.hover;
    if (hv != null && c[hv]) {
      const d = c[hv], k = opt.trades(hv);
      pill(g, 12, PT - 14, `${timeLabel(d[0], true)}   O ${price(d[1])}  H ${price(d[2])}  L ${price(d[3])}  C ${price(d[4])}` + (k ? `   ${k} trades` : ''));
    }
  }

  /* A zone is an ink wash between dashed edges, named at the left. One
     that is off the screen leaves a pill at the edge it lies beyond. */
  function zones(g, z, y, pw, yh) {
    const top = PT, bot = PT + yh, out = [];
    for (const [name, lo, hi, first] of [[z.names[0], z.entry[0], z.entry[1], true], [z.names[1], z.exit[0], z.exit[1], false]]) {
      const y0 = y(hi), y1 = y(lo);
      if (y1 < top) { out.push([name + ' ↑ ' + price(lo), top + 12]); continue; }
      if (y0 > bot) { out.push([name + ' ↓ ' + price(hi), bot - 12]); continue; }
      const a = Math.max(top, y0), b = Math.min(bot, y1);
      // the long term reads lighter, with longer dashes
      g.fillStyle = first ? (z.long ? 'rgba(10,10,10,.04)' : 'rgba(10,10,10,.055)') : (z.long ? 'rgba(10,10,10,.025)' : 'rgba(10,10,10,.035)'); g.fillRect(0, a, pw, Math.max(2, b - a));
      g.strokeStyle = 'rgba(10,10,10,.32)'; g.lineWidth = 1; g.setLineDash(z.long ? (first ? [10, 5] : [2, 5]) : first ? [5, 4] : [1.5, 3.5]);
      for (const yy of [y0, y1]) if (yy >= top && yy <= bot) { g.beginPath(); g.moveTo(0, Math.round(yy) + 0.5); g.lineTo(pw, Math.round(yy) + 0.5); g.stroke(); }
      g.setLineDash([]);
      out.push([`${name} ${price(lo)} – ${price(hi)}`, Math.max(top + 12, Math.min(bot - 12, (a + b) / 2))]);
    }
    S.zoneTags = out;
  }
  function zoneTags(g, pw) {
    // named at the left, clear of the newest candles (and of the read's card)
    const x = Math.min(pw * 0.5, opt.tagX ? opt.tagX() : 12);
    for (const [t, yy] of S.zoneTags || []) { g.globalAlpha = 0.94; pill(g, x, yy, t); g.globalAlpha = 1; }
    S.zoneTags = null;
  }

  function timeLabel(t, full) {
    const d = new Date(t);
    const day = d.toLocaleDateString([], { month: 'short', day: 'numeric' }), hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    if (S.tfKey === '1d' || (S.tfKey === '4h' && !full)) return day;
    if (full) return `${day} ${hm}`;
    return d.getHours() === 0 && d.getMinutes() === 0 ? day : hm;
  }

  const idxAt = e => {
    const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    // touch areas overlap where candles stand close: the nearest centre wins
    let best = null, bd = Infinity;
    for (const q of S.boxes) if (mx >= q[1] && mx <= q[3] && my >= q[2] && my <= q[4]) { const d = Math.abs(mx - (q[1] + q[3]) / 2); if (d < bd) { bd = d; best = q[0]; } }
    return best;
  };

  function zoom(dY, fx) {
    const n = S.c.length, pw = S.W - PR, start = S.end - S.cnt;
    if (dY < 0 && S.anchor != null && S.cnt <= OPEN_AT) {
      if (!opt.openable(S.anchor)) { opt.notOpenable(S.anchor); return; }
      S.acc += -dY;
      if (S.acc > OPEN_PUSH) { S.acc = 0; opt.onOpen(S.anchor, S.rect); return; }
      draw(); return;
    }
    S.acc = 0;
    let a, frac;
    if (S.anchor != null) { a = S.anchor + 0.5; frac = (a - start) / S.cnt; if (dY < 0) frac += (0.5 - frac) * 0.3; }
    else { frac = Math.max(0, Math.min(1, fx == null ? 0.85 : fx)); a = start + frac * S.cnt; }
    const nc = Math.max(3, Math.min(n + 4, S.cnt * Math.exp(dY * (S.anchor != null && dY < 0 ? 0.0028 : 0.0018))));
    let ns = a - frac * nc; ns = Math.max(-nc * 0.3, Math.min(n - nc * 0.6, ns));
    S.cnt = nc; S.end = ns + nc;
    opt.hint(); draw();
    void pw;
  }

  cv.addEventListener('wheel', e => { e.preventDefault(); const b = cv.getBoundingClientRect(); zoom(e.deltaY, (e.clientX - b.left) / (S.W - PR)); }, { passive: false });
  cv.addEventListener('pointerdown', e => {
    S.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (S.pts.size === 2) { const [p, q] = [...S.pts.values()]; S.pinch = Math.hypot(p.x - q.x, p.y - q.y); S.drag = null; return; }
    S.drag = { x: e.clientX, m: 0 }; cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (S.pts.has(e.pointerId)) S.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (S.pinch && S.pts.size === 2) {
      const [p, q] = [...S.pts.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
      zoom((S.pinch - d) * 2.2, ((p.x + q.x) / 2 - cv.getBoundingClientRect().left) / (S.W - PR)); S.pinch = d; return;
    }
    if (S.drag) {
      const dx = e.clientX - S.drag.x; S.drag.m += Math.abs(dx); S.drag.x = e.clientX;
      if (S.drag.m > 4) { const n = S.c.length; S.end = Math.max(S.cnt * 0.4, Math.min(n + S.cnt * 0.3, S.end - (dx / (S.W - PR)) * S.cnt)); cv.style.cursor = 'grabbing'; draw(); }
      return;
    }
    const i = idxAt(e); cv.style.cursor = i != null ? 'pointer' : 'crosshair';
    if (i !== S.hover) { S.hover = i; draw(); }
  });
  const up = e => {
    S.pts.delete(e.pointerId);
    if (S.pinch) { if (S.pts.size < 2) S.pinch = null; return; }
    const d = S.drag; S.drag = null; cv.style.cursor = 'crosshair';
    if (!d || d.m > 4) return;
    const i = idxAt(e);
    S.anchor = i == null || i === S.anchor ? null : i; S.acc = 0;
    opt.onAnchor(S.anchor); draw();
  };
  cv.addEventListener('pointerup', up);
  // a double click opens a candle at once
  cv.addEventListener('dblclick', e => {
    const i = idxAt(e); if (i == null) return;
    S.anchor = i; S.acc = 0; opt.onAnchor(i); draw();
    if (!opt.openable(i)) { opt.notOpenable(S.anchor); return; }
    opt.onOpen(i, S.rect);
  });
  cv.addEventListener('pointercancel', e => { S.pts.delete(e.pointerId); S.pinch = null; S.drag = null; });
  cv.addEventListener('pointerleave', () => { if (S.hover != null) { S.hover = null; draw(); } });
  new ResizeObserver(() => draw()).observe(cv);

  return {
    state: S,
    draw,
    zoom: dir => zoom(dir * 220, 0.85),
    set(candles, tfMs, tfKey) {
      S.c = candles; S.tf = tfMs; S.tfKey = tfKey; S.anchor = null; S.acc = 0; S.hover = null;
      S.cnt = Math.min(candles.length, innerWidth < 720 ? 36 : 72); S.end = candles.length + 1.5;
      draw();
    },
    setFollow(set) { S.follow = set || new Set(); draw(); },
    setTA(r) { S.ta = r || null; draw(); },
    anchorAt(i) {
      // back from Cinema: close in around the candle that was open
      S.anchor = i; S.acc = 0; S.cnt = 5; S.end = i + 0.5 + S.cnt / 2; draw();
    },
    /* open the anchored candle without scrolling in */
    open() {
      if (S.anchor == null) return false;
      if (!opt.openable(S.anchor)) { opt.notOpenable(S.anchor); return false; }
      draw(); opt.onOpen(S.anchor, S.rect); return true;
    },
    get anchor() { return S.anchor; },
    get rect() { return S.rect; },
    get reduced() { return REDUCED; },
  };
}
