/* A small 3D for canvas 2D: rounded glass boxes under one light, seen by a
   perspective camera. No library: ZUUM has no runtime dependencies. */
export const INK = '#0a0a0a', UP = '#2e9b72', DN = '#cf5a5d';
export const BUY = [128, 198, 168], SELL = [232, 150, 152], OTH = [196, 202, 208];
export const FACES = [[[0, 1, 2, 3], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 4, 7, 3], [-1, 0, 0]], [[1, 5, 6, 2], [1, 0, 0]], [[3, 2, 6, 7], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]]];
const LIGHT = (() => { const v = [-0.45, 0.8, -0.4], m = Math.hypot(...v); return v.map(x => x / m); })();
const shade = n => Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);

export const boxV = (x, y, z, a, b, c) => [[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y + b, z - c], [x - a, y + b, z - c], [x - a, y - b, z + c], [x + a, y - b, z + c], [x + a, y + b, z + c], [x - a, y + b, z + c]];
export function rot(x, y, z, C) {
  const cy = Math.cos(C.yaw), sy = Math.sin(C.yaw), cp = Math.cos(C.pit), sp = Math.sin(C.pit), x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
  return [x1, y * cp + z1 * sp, -y * sp + z1 * cp];
}
export const PJ = (x, y, z, C) => { const r = rot(x, y, z, C), d = r[2] + C.D; return [C.cx + (C.f * r[0]) / d, C.cy - (C.f * r[1]) / d, d]; };
export function faceVis(V, f, C) {
  const cen = f[0].map(k => V[k]).reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]), cr = rot(...cen, C), n = rot(...f[1], C);
  return n[0] * cr[0] + n[1] * cr[1] + n[2] * (cr[2] + C.D) < 0;
}
/* the camera at zoom u: 0 flat-on, 1 the opened three-quarter view, 1.4 close */
export function camOf(u, dy = 0, dp = 0) {
  const a = Math.min(u, 1), b = Math.max(0, u - 1), k = Math.min(1, u * 2);
  return { yaw: -0.2 * a - 0.22 * b + dy * k, pit: 0.22 * a + 0.12 * b + dp * k, D: 15 - 7 * b };
}
/* a polygon with rounded corners, each radius clamped to its corner */
export function rpoly(g, p, r) {
  const n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m = mid(p[0], p[1]);
  g.beginPath(); g.moveTo(m[0], m[1]);
  for (let i = 1; i <= n; i++) {
    const v = p[i % n], a = p[(i - 1 + n) % n], nx = p[(i + 1) % n], q = mid(v, nx);
    const u1 = [a[0] - v[0], a[1] - v[1]], u2 = [nx[0] - v[0], nx[1] - v[1]], l1 = Math.hypot(...u1), l2 = Math.hypot(...u2);
    let rr = 0;
    if (l1 > 0.5 && l2 > 0.5) {
      const cs = Math.max(-1, Math.min(1, (u1[0] * u2[0] + u1[1] * u2[1]) / (l1 * l2))), th = Math.acos(cs);
      rr = Math.max(0, Math.min(r, Math.min(l1, l2) * 0.45 * Math.tan(th / 2)));
    }
    if (rr < 0.6) g.lineTo(v[0], v[1]); else g.arcTo(v[0], v[1], q[0], q[1], rr);
  }
  g.closePath();
}
const minEdge = pts => Math.min(...pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]); }));
const rgb = (c, k) => 'rgb(' + c.map(v => Math.min(255, Math.round(v * k))).join(',') + ')';

/* one wallet's piece: a rounded box in its side's wash */
export function drawBlock(g, C, o, hover, sel, al = 1) {
  const V = boxV(o.x, o.y, o.z, o.sx, o.sy, o.sz), Q = V.map(q => PJ(...q, C)), base = o.col || (o.b.others ? OTH : o.b.buy ? BUY : SELL), hits = [];
  for (const f of FACES) {
    if (!faceVis(V, f, C)) continue;
    const pts = f[0].map(i => Q[i]), rr = Math.min((o.r * C.f) / 700, minEdge(pts) * 0.4), br = 0.84 + 0.2 * shade(f[1]) + (hover ? 0.07 : 0), top = f[1][1] > 0;
    rpoly(g, pts, rr);
    g.globalAlpha = al * (top ? 0.95 : 0.86);
    if (top) { const gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]); gr.addColorStop(0, rgb(base, br * 1.1)); gr.addColorStop(1, rgb(base, br)); g.fillStyle = gr; }
    else g.fillStyle = rgb(base, br);
    g.fill();
    g.globalAlpha = al; g.strokeStyle = sel ? INK : 'rgba(255,255,255,.9)'; g.lineWidth = sel ? 2.2 : 1; g.stroke(); g.globalAlpha = 1;
    hits.push(pts);
  }
  return hits;
}
/* the candle's glass: back faces first, front faces after the pieces */
export function glassBox(g, C, hw, hh, hd, front, x0 = 0, al = 1) {
  const V = boxV(x0, 0, 0, hw, hh, hd), Q = V.map(q => PJ(...q, C));
  for (const f of FACES) {
    if (faceVis(V, f, C) !== front) continue;
    const pts = f[0].map(i => Q[i]);
    rpoly(g, pts, Math.min((14 * C.f) / 700, minEdge(pts) * 0.3)); g.globalAlpha = al;
    if (front) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = 'rgba(10,10,10,.13)'; g.lineWidth = 1; g.stroke(); }
    else { g.fillStyle = 'rgba(255,255,255,.42)'; g.fill(); g.strokeStyle = 'rgba(10,10,10,.09)'; g.lineWidth = 1; g.stroke(); }
    g.globalAlpha = 1;
  }
}
/* a soft shadow on the water under an object */
export function shadow(g, C, x, y, k = 1.5, a = 0.09) {
  const sh = PJ(x, y, 0, C), sr = (C.f * k) / sh[2], gr = g.createRadialGradient(sh[0], sh[1], 0, sh[0], sh[1], sr);
  gr.addColorStop(0, `rgba(10,10,10,${a.toFixed(3)})`); gr.addColorStop(1, 'rgba(10,10,10,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(sh[0], sh[1], sr, sr * 0.22, 0, 0, 6.283); g.fill();
}
/* a label in a white pill, drawn in the canvas */
export function pill(g, x, y, t, align, strong) {
  g.font = '500 11px ui-monospace,"SF Mono",Menlo,monospace'; g.textBaseline = 'middle';
  const w = g.measureText(t).width + 18, x0 = align === 'r' ? x - w : align === 'c' ? x - w / 2 : x;
  g.fillStyle = strong ? INK : 'rgba(255,255,255,.9)'; g.beginPath(); g.roundRect(x0, y - 11, w, 22, 11); g.fill();
  if (!strong) { g.strokeStyle = 'rgba(10,10,10,.08)'; g.lineWidth = 1; g.stroke(); }
  g.fillStyle = strong ? '#fff' : INK; g.fillText(t, x0 + 9, y + 0.5);
  return w;
}
/* point in polygon, for picking */
export function inPoly(p, mx, my) {
  let ins = false;
  for (let a = 0, c = p.length - 1; a < p.length; c = a++) if ((p[a][1] > my) !== (p[c][1] > my) && mx < ((p[c][0] - p[a][0]) * (my - p[a][1])) / (p[c][1] - p[a][1]) + p[a][0]) ins = !ins;
  return ins;
}
