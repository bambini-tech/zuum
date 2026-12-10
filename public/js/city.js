/* The candle city: the home page's skyline of the last 24 hours on Solana.

   - The shore is the UTC clock: the last 24 closed hours left to right, and
     the hour still open at the right end, where the crane stands and the sun
     (now) is.
   - A tower is a 1H candle that rose: its height the move, its width the
     volume traded in the hour, its antenna the upper wick. A candle that fell
     hangs below the waterline, its wick reaching down.
   - The day's biggest candles were read trade by trade on the server: they
     carry a light on the antenna, their boats are the trades over $10K
     (mint buys, coral sells), and their top floors are their biggest wallets.
   - The rest of what ZUUM read stands faint in the background.
   Hover a tower and the city steps back around it; click for the token's card,
   which offers to zoom into that candle. */
import { $, esc, price, pct, usd, fit, REDUCED } from './dom.js';
import { INK, UP, DN } from './g3d.js';
import { logoImg } from './field.js';

const TAU = Math.PI * 2, HOUR = 3_600_000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DIVE = 260;   // how far the wheel pushes in, over a tower, before its candle opens
const FLY = 1.05;   // seconds: the camera's flight from the push into the candle
const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const MONO = 'ui-monospace,"SF Mono",Menlo,monospace', SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
// tints of the two candle colours: glass in daylight
const PAL = {
  up: { front: '#ddf0e6', side: '#c3e4d4', top: '#f4fbf7', ink: UP },
  dn: { front: '#f8dfe0', side: '#eec8c9', top: '#fdf3f3', ink: DN },
};
const hhmm = t => new Date(t).toISOString().slice(11, 16);
const rnd = s => { let x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); };

export function makeCity(cv, opt) {
  const C = { doc: null, by: new Map(), towers: [], hover: null, focus: null, anchor: null, acc: 0, push: 0, wheelAt: 0, fly: null, diveText: '', born: 0, t: 0, last: 0, W: 0, H: 0, box: null, pills: [] };
  const tip = $('#tip');

  function area() {
    const W = cv.clientWidth, H = cv.clientHeight, r = s => { const el = $(s); if (!el) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? b : null; };
    // the source bar stands on the legend: tell it how tall the legend wraps at this width, then measure
    const cap = $('#scap'); if (cap?.offsetHeight) $('#field').style.setProperty('--caph', cap.offsetHeight + 'px');
    const band = r('.band'), L = r('#listpane'), R = r('#sidepane'), intro = r('#intro'), bar = r('#hbar');
    const phone = W < 720, sheet = L || R;
    const top = (intro ? intro.bottom : band ? band.bottom : 60) + (phone ? 10 : 28);
    const bot = phone && sheet ? sheet.top - 58 : (bar ? bar.top : H - 90) - 30;
    const left = !phone && L ? L.right + 22 : 12, right = !phone && R ? R.left - 22 : W - 12;
    return { left, right, top, bot: Math.max(top + 120, bot), W, H, phone };
  }

  /* Where every tower stands: slots, heights, widths. Called on a new
     document and on a resize; drawing only reads it. */
  function layout() {
    const A = area(); C.box = A; C.W = A.W; C.H = A.H;
    const d = C.doc; if (!d) return;
    const n = 25, x0 = A.left + 6, x1 = A.right - 6, sw = (x1 - x0) / n;
    const wl = A.top + (A.bot - A.top) * 0.62, upRoom = wl - A.top - 34, dnRoom = A.bot - wl - 30;
    const ups = d.towers.filter(x => x.ch > 0), dns = d.towers.filter(x => x.ch < 0);
    const chUp = Math.max(0.04, ...ups.map(x => x.ch)), chDn = Math.max(0.04, ...dns.map(x => -x.ch));
    const vmax = Math.max(1, ...d.towers.map(x => x.v));
    // height: the move, near linear, so a big candle stands out from the crowd
    const H = (ch, room, mx) => Math.max(5, room * Math.pow(Math.min(1.15, Math.abs(ch) / mx), 0.75));
    C.geo = { x0, x1, sw, wl, n, A };
    C.towers = [];
    for (let k = 0; k < 24; k++) {
      const t0 = d.from + k * HOUR;
      for (const [side, list] of [['up', ups], ['dn', dns]]) {
        const here = list.filter(x => x.t0 === t0).sort((a, b) => b.v - a.v);
        if (!here.length) continue;
        const order = here, sub = sw / order.length;
        order.forEach((x, i) => {
          const w = clamp(sub * 0.84 * (0.5 + 0.5 * Math.sqrt(x.v / vmax)), 3, 26);
          const tx = x0 + k * sw + sub * i + (sub - w) / 2;
          const h = side === 'up' ? H(x.ch, upRoom, chUp) : H(x.ch, dnRoom, chDn);
          // the wick: how far the hour reached beyond its close, on the same scale
          const reach = side === 'up' ? (x.h - x.o) / x.o : (x.o - x.l) / x.o;
          const wick = Math.max(0, (side === 'up' ? H(reach, upRoom, chUp) : H(-reach, dnRoom, chDn)) - h);
          C.towers.push({ x: tx, w, h, wick: Math.min(wick, side === 'up' ? upRoom - h + 20 : dnRoom - h + 10), side, k, it: x, tok: C.by.get(x.mint), seed: k * 7 + i * 3 + 1 });
        });
      }
    }
    // the faint city behind: what else moved, small and pale
    C.faint = (d.faint || []).map(([t0, ch], i) => {
      const k = Math.round((t0 - d.from) / HOUR); if (k < 0 || k > 23) return null;
      return { x: x0 + k * sw + rnd(i + 3) * sw * 0.8, w: 3 + rnd(i + 7) * 6, h: 6 + Math.min(1, Math.abs(ch) / 0.08) * upRoom * 0.32 };
    }).filter(Boolean);
    // the flags: the three biggest rises and the two biggest falls
    const big = (l, k) => l.slice().sort((a, b) => Math.abs(b.it.ch) - Math.abs(a.it.ch)).slice(0, k);
    C.flags = new Set([...big(C.towers.filter(t => t.side === 'up'), A.phone ? 2 : 3), ...big(C.towers.filter(t => t.side === 'dn'), A.phone ? 1 : 2)]);
  }

  function set(doc) {
    C.doc = doc; C.by = new Map((doc.tokens || []).map(t => [t.mint, t]));
    C.hover = null; tip.hidden = true;
    layout();
    C.born = REDUCED ? 99 : 0;
  }

  /* ---------- drawing ---------- */
  function tower(g, T, a, lit, grow) {
    const P = PAL[T.side], up = T.side === 'up', { wl } = C.geo;
    const h = T.h * grow, w = T.w, d = Math.max(3, w * 0.42), dy = d * 0.55;
    const x = T.x, y0 = up ? wl - h : wl + 2, y1 = up ? wl : wl + 2 + h;
    g.globalAlpha = a;
    // antenna: the wick
    if (T.wick > 1 && grow > 0.9) {
      g.strokeStyle = P.ink; g.globalAlpha = a * 0.6; g.lineWidth = 1.2; g.beginPath();
      if (up) { g.moveTo(x + w / 2 + d / 2, y0 - dy); g.lineTo(x + w / 2 + d / 2, y0 - dy - T.wick); }
      else { g.moveTo(x + w / 2, y1); g.lineTo(x + w / 2, y1 + T.wick); }
      g.stroke(); g.globalAlpha = a;
    }
    // side face, roof, front
    g.lineWidth = 0.7; g.strokeStyle = 'rgba(10,10,10,.22)';
    g.fillStyle = P.side; g.beginPath(); g.moveTo(x + w, y0); g.lineTo(x + w + d, y0 - dy); g.lineTo(x + w + d, y1 - dy); g.lineTo(x + w, y1); g.closePath(); g.fill(); g.stroke();
    if (up) { g.fillStyle = P.top; g.beginPath(); g.moveTo(x, y0); g.lineTo(x + d, y0 - dy); g.lineTo(x + w + d, y0 - dy); g.lineTo(x + w, y0); g.closePath(); g.fill(); g.stroke(); }
    g.fillStyle = P.front; g.fillRect(x, y0, w, y1 - y0); g.strokeStyle = lit ? INK : 'rgba(10,10,10,.28)'; g.lineWidth = lit ? 1.4 : 0.7; g.strokeRect(x, y0, w, y1 - y0);
    // floors: thick at the crown (a star's crown is its biggest wallets)
    if (w >= 4 && h > 14) {
      const lead = T.it.star?.lead || [], n = Math.max(2, Math.floor(h / 7)), st = h / n;
      g.fillStyle = P.ink;
      for (let i = 0; i < n; i++) {
        const fy = up ? y0 + st * i + st * 0.25 : y1 - st * (i + 1) + st * 0.25;
        const share = lead[i]?.share;
        const fw = share != null ? Math.max(0.15, Math.min(1, share * 1.6)) : i < 2 ? 1 : 0.35 + 0.6 * rnd(T.seed + i);
        g.globalAlpha = a * (i < 2 || share != null ? 0.3 : 0.12);
        g.fillRect(x + 1.2, fy, (w - 2.4) * fw, Math.max(1, st * (i < 2 ? 0.5 : 0.32)));
      }
      g.globalAlpha = a;
    }
    // a star: its light on the antenna
    if (T.it.star && grow > 0.98) {
      const ly = up ? y0 - dy - T.wick : y1 + T.wick, lx = up ? x + w / 2 + d / 2 : x + w / 2;
      g.globalAlpha = a * (REDUCED ? 1 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(C.t * 2.4 + T.seed)));
      g.fillStyle = P.ink; g.beginPath(); g.arc(lx, ly, 2.4, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  function pill(g, x, y, sym, ch, logo) {
    g.font = `600 11px ${MONO}`; const a = String(sym || '?').slice(0, 9), b = pct(ch * 100);
    const wa = g.measureText(a).width; g.font = `500 11px ${MONO}`; const wb = g.measureText(b).width;
    const img = logoImg(logo), li = img ? 18 : 0, w = 20 + li + wa + 6 + wb, h = 24;
    const bx = clamp(x - w / 2, C.geo.A.left, C.geo.A.right - w);
    for (const o of C.pills) if (bx < o[2] && bx + w > o[0] && y - h / 2 < o[3] && y + h / 2 > o[1]) return null;
    C.pills.push([bx, y - h / 2, bx + w, y + h / 2]);
    g.fillStyle = 'rgba(255,255,255,.94)'; g.strokeStyle = 'rgba(10,10,10,.12)'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(bx, y - h / 2, w, h, h / 2); g.fill(); g.stroke();
    let tx = bx + 10;
    if (img) { g.save(); g.beginPath(); g.arc(tx + 7, y, 7, 0, TAU); g.clip(); g.drawImage(img, tx, y - 7, 14, 14); g.restore(); tx += li; }
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = `600 11px ${MONO}`; g.fillStyle = INK; g.fillText(a, tx, y + 0.5);
    g.font = `500 11px ${MONO}`; g.fillStyle = ch >= 0 ? UP : DN; g.fillText(b, tx + wa + 6, y + 0.5);
    return [bx, y - h / 2, bx + w, y + h / 2];
  }

  function draw(tm) {
    const F = fit(cv); if (!F) return;
    const { g, W, H } = F;
    if (W !== C.W || H !== C.H) layout();
    const dt = Math.min(0.05, Math.max(0, tm - (C.last || tm))); C.last = tm; C.t += dt; C.born += dt;
    g.clearRect(0, 0, W, H);
    if (!C.doc || !C.geo) return;
    const { x0, x1, sw, wl, A } = C.geo, t = C.t;
    // the dive: scrolling in over a tower anchors it and pulls the city toward it
    if (!C.fly) {
      if (C.anchor && performance.now() - C.wheelAt > 420) C.acc = Math.max(0, C.acc - dt * DIVE * 1.6);
      if (C.anchor && !C.acc && C.push < 0.01) C.anchor = null;
      // the camera follows the wheel softly, never in steps
      C.push += ((C.anchor ? Math.min(1, C.acc / DIVE) : 0) - C.push) * Math.min(1, dt * 7);
    }
    const dive = C.anchor && (C.push > 0.002 || C.fly) ? anchorAt(C.anchor) : null;
    const cam = dive ? camera(dive) : null;
    if (cam) {
      // pushing, the zoom stays inside the city; in flight the headline has gone and nothing is clipped
      g.save(); if (!C.fly) { g.beginPath(); g.rect(A.left - 12, A.top - 14, A.right - A.left + 24, A.bot - A.top + 44); g.clip(); }
      g.translate(cam.x, cam.y); g.scale(cam.z, cam.z); g.translate(-dive.x, -dive.y);
    }
    const xNow = x0 + 24 * sw + sw * ((Date.now() - C.doc.to) / HOUR);
    // the sun: now. White light, never a hue
    const sun = g.createRadialGradient(xNow, A.top + 18, 4, xNow, A.top + 18, 150);
    sun.addColorStop(0, 'rgba(255,255,255,.95)'); sun.addColorStop(0.3, 'rgba(255,255,255,.55)'); sun.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sun; g.beginPath(); g.arc(xNow, A.top + 18, 150, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.strokeStyle = 'rgba(10,10,10,.06)'; g.lineWidth = 1; g.beginPath(); g.arc(xNow, A.top + 18, 13, 0, TAU); g.fill(); g.stroke();
    // the faint city
    g.fillStyle = 'rgba(10,10,10,.045)';
    for (const f of C.faint) g.fillRect(f.x, wl - f.h, f.w, f.h);
    const lit = C.anchor || C.hover, dim = lit || C.focus;
    const alphaOf = T => (!dim ? 1 : lit ? (T === lit ? 1 : 0.32 * (1 - C.push * 0.7)) : T.it.mint === C.focus ? 1 : 0.32);
    const grow = T => (REDUCED ? 1 : clamp((C.born - 0.15 - T.k * 0.03) / 0.9, 0, 1) ** 0.6);
    // below the water first, then the water over them
    for (const T of C.towers) if (T.side === 'dn') tower(g, T, alphaOf(T), T === lit || (C.focus && T.it.mint === C.focus), grow(T));
    const wg = g.createLinearGradient(0, wl, 0, A.bot + 20);
    wg.addColorStop(0, 'rgba(206,226,237,.22)'); wg.addColorStop(1, 'rgba(226,236,241,.6)');
    g.fillStyle = wg; g.fillRect(A.left - 10, wl, A.right - A.left + 20, A.bot + 20 - wl);
    if (!REDUCED) {
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.1; g.setLineDash([16, 40]);
      for (let i = 0; i < 8; i++) { const yy = wl + 10 + i * i * 2.6; if (yy > A.bot + 10) break; g.lineDashOffset = -(t * (14 + i * 3)) - i * 23; g.globalAlpha = 0.7 - i * 0.07; g.beginPath(); g.moveTo(A.left, yy); g.lineTo(A.right, yy); g.stroke(); }
      g.setLineDash([]); g.globalAlpha = 1;
    }
    g.strokeStyle = 'rgba(10,10,10,.2)'; g.lineWidth = 1; g.beginPath(); g.moveTo(A.left - 10, wl + 0.5); g.lineTo(A.right + 10, wl + 0.5); g.stroke();
    // the towers on the shore, and their faint reflections
    for (const T of C.towers) if (T.side === 'up') {
      const a = alphaOf(T); tower(g, T, a, T === lit || (C.focus && T.it.mint === C.focus), grow(T));
      g.globalAlpha = a * 0.08; g.fillStyle = UP; g.fillRect(T.x, wl + 2, T.w, T.h * grow(T) * 0.3); g.globalAlpha = 1;
    }
    // boats: a star's trades over $10K
    for (const T of C.towers) {
      const s = T.it.star; if (!s || grow(T) < 1) continue;
      const boats = [...Array(Math.min(3, s.bigBuys)).fill(UP), ...Array(Math.min(3, s.bigSells)).fill(DN)];
      boats.forEach((col, i) => {
        const bx = T.x + T.w / 2 + (i % 2 ? 1 : -1) * (8 + i * 5) + (REDUCED ? 0 : Math.sin(t * 0.5 + T.seed + i) * 7);
        const by = wl + 12 + i * 9 + (T.side === 'dn' ? T.h * 0.2 : 0), s2 = 0.85 + i * 0.06;
        if (by > A.bot) return;
        g.globalAlpha = alphaOf(T) * 0.85; g.fillStyle = col;
        g.beginPath(); g.moveTo(bx - 7 * s2, by); g.lineTo(bx + 7 * s2, by); g.lineTo(bx + 4.5 * s2, by + 3 * s2); g.lineTo(bx - 4.5 * s2, by + 3 * s2); g.closePath(); g.fill();
        g.globalAlpha = alphaOf(T) * 0.7; g.strokeStyle = '#fff'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(bx - 24 * s2, by + 3.2 * s2); g.lineTo(bx - 8 * s2, by + 3.2 * s2); g.stroke();
      });
      g.globalAlpha = 1;
    }
    // the crane: the hour still open
    const cx = x0 + 24 * sw + sw * 0.3;
    g.strokeStyle = 'rgba(10,10,10,.5)'; g.lineWidth = 1;
    g.setLineDash([2, 2]); g.strokeRect(cx, wl - 34, 8, 34); g.setLineDash([]);
    g.beginPath(); g.moveTo(cx + 14, wl); g.lineTo(cx + 14, wl - 88); g.moveTo(cx - 22, wl - 84); g.lineTo(cx + 44, wl - 84);
    g.moveTo(cx + 14, wl - 95); g.lineTo(cx - 22, wl - 84); g.moveTo(cx + 14, wl - 95); g.lineTo(cx + 44, wl - 84);
    const hook = REDUCED ? 0 : Math.sin(t * 0.8) * 4; g.moveTo(cx + 4, wl - 84); g.lineTo(cx + 4, wl - 48 + hook); g.stroke();
    g.fillStyle = 'rgba(10,10,10,.5)'; g.fillRect(cx - 1, wl - 48 + hook, 10, 5);
    // the clock along the bottom, in UTC; an hour the NOW badge would cover keeps its tick, not its label
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const nowTxt = `NOW ${hhmm(Date.now())} UTC`; g.font = `600 9.5px ${MONO}`;
    const nw = g.measureText(nowTxt).width + 16, nx = Math.min(A.right - nw / 2, xNow);
    g.font = `500 9.5px ${MONO}`;
    const step = A.phone ? 6 : 3, lw = g.measureText('00:00').width;
    for (let k = 0; k <= 24; k++) {
      const tt = C.doc.from + k * HOUR, xx = x0 + k * sw;
      if (new Date(tt).getUTCHours() % step || k > 22) continue;
      g.fillStyle = 'rgba(10,10,10,.45)'; g.fillRect(xx - 0.5, wl + 1, 1, 5);
      if (Math.abs(xx - nx) >= (nw + lw) / 2 + 6) g.fillText(hhmm(tt), xx, A.bot + 12);
    }
    g.font = `600 9.5px ${MONO}`;
    g.fillStyle = INK; g.beginPath(); g.roundRect(nx - nw / 2, A.bot + 2, nw, 20, 10); g.fill(); g.fillStyle = '#fff'; g.fillText(nowTxt, nx, A.bot + 12.5);
    // flags over the biggest moves, and over the one under the pointer
    C.pills = [];
    const flagged = [...C.flags]; if (C.hover && !C.flags.has(C.hover)) flagged.unshift(C.hover);
    for (const T of flagged) {
      if (grow(T) < 1 || (dim && alphaOf(T) < 1)) continue;
      const up = T.side === 'up', d = Math.max(3, T.w * 0.42);
      const tipY = up ? wl - T.h - d * 0.55 - T.wick - 18 : wl + T.h + T.wick + 18;
      const b = pill(g, T.x + T.w / 2, clamp(tipY, A.top - 6, A.bot - 16), T.tok?.symbol, T.it.ch, T.tok?.logo);
      if (b) { g.strokeStyle = 'rgba(10,10,10,.25)'; g.lineWidth = 1; g.beginPath(); const ax = T.x + T.w / 2; g.moveTo(ax, up ? b[3] : b[1]); g.lineTo(ax, up ? b[3] + 6 : b[1] - 6); g.stroke(); }
    }
    if (cam) {
      g.restore();
      if (cam.e > 0) {
        // the flight: the city dissolves into the water, the tower alone stays
        g.save(); g.globalCompositeOperation = 'destination-out';
        g.fillStyle = `rgba(0,0,0,${Math.min(1, cam.e * 1.15)})`; g.fillRect(0, 0, C.W, C.H);
        g.globalCompositeOperation = 'source-over';
        g.translate(cam.x, cam.y); g.scale(cam.z, cam.z); g.translate(-dive.x, -dive.y);
        tower(g, dive.T, 1, true, 1); g.globalAlpha = 1;
        g.restore();
      }
      diveLabel(g, dive, cam);
      if (C.fly && cam.k >= 1 && !C.fly.done) { C.fly.done = true; C.fly.res(); }
    }
    if (C.hover && !C.anchor) place(C.hover);
  }
  /* the push's zoom: up to 2.6×, less for a tall tower, so it never outgrows the city */
  const zoomOf = () => {
    const T = C.anchor, A = C.geo?.A; if (!T || !A) return 1;
    return 1 + (clamp((A.bot - A.top) * 0.7 / Math.max(4, T.h), 1.15, 2.6) - 1) * C.push * C.push;
  };
  /* the camera: where the anchored tower's middle sits on screen, and the
     zoom. Pushing, it stays put and grows; flying, it glides to the middle
     of the city and keeps growing, one eased move with no seam */
  function camera(d) {
    const z0 = zoomOf();
    if (!C.fly) return { x: d.x, y: d.y, z: z0, e: 0, k: 0 };
    const F = C.fly, k = REDUCED ? 1 : Math.min(1, (performance.now() / 1000 - F.t0) / FLY), e = ease(k);
    return { x: d.x + (F.cx - d.x) * e, y: d.y + (F.cy - d.y) * e, z: F.z0 + (F.zT - F.z0) * e, e, k };
  }
  /* where an anchored tower stands: the middle of its body */
  function anchorAt(T) {
    const { wl } = C.geo;
    return { x: T.x + T.w / 2, y: T.side === 'up' ? wl - T.h / 2 : wl + T.h / 2, top: T.side === 'up' ? wl - T.h - T.wick : wl + T.h + T.wick, T };
  }
  /* the anchor's pill, as the chart has it: what to do, and how far in */
  function diveLabel(g, d, cam) {
    const fly = !!C.fly, txt = fly ? C.diveText || 'OPENING THE CANDLE' : 'ANCHORED · KEEP SCROLLING IN', a = fly ? 1 : Math.min(1, C.push * 3);
    g.save(); g.globalAlpha = a; g.font = '600 10px ' + MONO;
    const { A } = C.geo, z = cam.z, w = g.measureText(txt).width + 28, h = 26;
    let x, y;
    if (fly) {
      // flying: centred under the tower, where the eye already is
      const below = cam.y + (d.T.h / 2) * z + 22;
      x = clamp(cam.x - w / 2, A.left, A.right - w); y = clamp(below, A.top, A.bot + 10 - h);
    } else {
      // pushing: beside the tower, inside the city
      const right = cam.x + (d.T.w / 2) * z + 16; x = right + w > A.right ? cam.x - (d.T.w / 2) * z - 16 - w : right;
      y = clamp(cam.y - h / 2, A.top, A.bot - h);
    }
    g.fillStyle = 'rgba(10,10,10,.92)'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 14, y + h - 6, w - 28, 2);
    g.fillStyle = '#fff';
    if (fly) { const t = (performance.now() / 1000) % 1.4 / 1.4, bw = (w - 28) * 0.3; g.fillRect(x + 14 + (w - 28 - bw) * t, y + h - 6, bw, 2); }
    else g.fillRect(x + 14, y + h - 6, (w - 28) * Math.min(1, C.acc / DIVE), 2);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x + w / 2, y + h / 2 - 2);
    g.restore();
  }

  /* ---------- the pointer ---------- */
  function hit(e) {
    if (!C.geo) return null;
    const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top, { wl } = C.geo;
    let best = null, bd = 1e9;
    for (const T of C.towers) {
      const up = T.side === 'up', d = Math.max(3, T.w * 0.42);
      const y0 = up ? wl - T.h - d * 0.55 - T.wick : wl, y1 = up ? wl : wl + T.h + T.wick;
      if (my < y0 - 6 || my > y1 + 6) continue;
      const dx = mx < T.x ? T.x - mx : mx > T.x + T.w + d ? mx - T.x - T.w - d : 0;
      if (dx < 5 && dx < bd) { bd = dx; best = T; }
    }
    return best;
  }
  let miniT = 0;
  function show(T) {
    const t = T.tok || { symbol: '?', name: '' }, x = T.it, s = x.star;
    const when = `${hhmm(x.t0)}–${hhmm(x.t0 + HOUR)} UTC`;
    tip.innerHTML = `<b>${esc(t.symbol)}</b> <span class="mute">${esc(t.name)}</span>`
      + `<div class="pr">$${price(t.price)} <span class="${t.ch24 >= 0 ? 'up' : 'dn'}">${pct(t.ch24)} 24h</span></div>`
      + `<p class="tip__k">1H candle · ${when}</p>`
      + `<div class="tip__mv"><b class="${x.ch >= 0 ? 'up' : 'dn'}">${pct(x.ch * 100)}</b><span>${usd(x.v)} traded in the hour</span></div>`
      + (s ? `<p class="tip__why">${esc(s.finding)}</p><p class="tip__src">${(Number(s.n) || 0).toLocaleString('en-US')} trades by ${Number(s.wallets) || 0} wallets, read in full from CoinGecko</p>` : '')
      + (opt.mini ? '<canvas class="tip__mini" aria-hidden="true"></canvas>' : '')
      + `<p class="tip__on">Click for its card · scroll in to zuum into the candle</p>`;
    clearTimeout(miniT);
    const mc = tip.querySelector('.tip__mini');
    if (mc) miniT = setTimeout(() => { if (C.hover === T) opt.mini(t, mc, x.t0); }, 250);
    tip.hidden = false; place(T);
  }
  function place(T) {
    const { wl } = C.geo, tw = tip.offsetWidth || 252, th = tip.offsetHeight || 220;
    const ax = T.x + T.w + 18, y = T.side === 'up' ? wl - T.h - 40 : wl + 10;
    const bx = ax + tw > C.W - 10 ? T.x - tw - 18 : ax;
    tip.style.left = Math.max(8, bx) + 'px'; tip.style.top = clamp(y, 70, C.H - th - 50) + 'px';
  }
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const T = hit(e);
    if (T !== C.hover) { C.hover = T; opt.onHover?.(T ? T.it.mint : null); if (T) show(T); else tip.hidden = true; }
    cv.style.cursor = T ? 'pointer' : 'default';
  });
  cv.addEventListener('pointerleave', () => { C.hover = null; tip.hidden = true; opt.onHover?.(null); });
  /* scroll in over a tower: it anchors, the city zooms toward it, and past
     the push the chart opens straight into that candle. Scrolling out lets go. */
  cv.addEventListener('wheel', e => {
    if (C.fly) { e.preventDefault(); return; }   // in flight: the camera is not the wheel's any more
    const T = (performance.now() - C.wheelAt < 400 && C.anchor) || hit(e);
    if (!T || !T.tok) return;
    e.preventDefault();
    const dY = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    if (T !== C.anchor) { C.anchor = T; C.acc = 0; }
    C.wheelAt = performance.now();
    C.acc = dY < 0 ? C.acc - dY : Math.max(0, C.acc - dY * 1.6);
    tip.hidden = true;
    if (C.acc >= DIVE) {
      C.acc = 0; C.wheelAt = 0;
      opt.onZuum?.(T.tok, { tf: '1h', t0: T.it.t0, ch: T.it.ch, v: T.it.v, star: T.it.star || null });
    }
  }, { passive: false });
  cv.addEventListener('click', e => {
    const T = hit(e); if (!T || !T.tok) return;
    tip.hidden = true;
    const r = cv.getBoundingClientRect(), { wl } = C.geo;
    opt.onPick(T.tok, { x: r.left + T.x + T.w / 2, y: r.top + (T.side === 'up' ? wl - T.h / 2 : wl + T.h / 2), r: T.w }, { tf: '1h', t0: T.it.t0, ch: T.it.ch, v: T.it.v, star: T.it.star || null });
  });
  new ResizeObserver(() => layout()).observe(cv);

  return {
    set,
    frame: tm => draw(tm),
    relayout: () => layout(),
    /* where the city stands on the page: the loader sits there while it is built */
    box: () => area(),
    /* back home: the city stands as it was, not zoomed in */
    reset() { C.anchor = null; C.acc = 0; C.push = 0; C.fly = null; C.diveText = ''; },
    /* the flight into the anchored candle: resolves when the camera arrives */
    fly() {
      const T = C.anchor; if (!T || !C.geo) return Promise.resolve();
      const { A } = C.geo, areaH = A.bot - A.top, z0 = zoomOf();
      // the tower ends up about half the city's height, never smaller than it already is
      const fit = (areaH * 0.8) / Math.max(4, T.h);   // the body never leaves the city
      const zT = Math.min(fit, Math.max(z0 * 1.3, Math.min(areaH * 0.46 / Math.max(4, T.h), 170 / Math.max(3, T.w), 16)));
      C.acc = DIVE;
      return new Promise(res => { C.fly = { t0: performance.now() / 1000, z0, zT, cx: (A.left + A.right) / 2, cy: A.top + areaH * 0.46, res, done: false }; });
    },
    /* what the flight is waiting on, said under the tower */
    say(text) { C.diveText = String(text || '').toUpperCase(); },
    /* the anchored tower's body on screen, for the candle view to grow from */
    diveRect() {
      const T = C.anchor; if (!T || !C.geo) return null;
      const cam = camera(anchorAt(T)), b = cv.getBoundingClientRect(), w = T.w * cam.z, h = T.h * cam.z;
      return { x: b.left + cam.x - w / 2, y: b.top + cam.y - h / 2, w, h };
    },
    focus: mint => { C.focus = mint || null; },
    get doc() { return C.doc; },
    /* the token's biggest candle in the city, for its card */
    bestOf(mint) {
      const l = (C.doc?.towers || []).filter(x => x.mint === mint).sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch));
      return l[0] ? { tf: '1h', t0: l[0].t0, ch: l[0].ch, v: l[0].v, star: l[0].star || null } : null;
    },
    /* test hook: where a token's towers stand on screen */
    probe(mint) {
      const b = cv.getBoundingClientRect(), { wl } = C.geo || {};
      return C.towers.filter(T => !mint || T.it.mint === mint).map(T => ({ mint: T.it.mint, t0: T.it.t0, side: T.side, star: !!T.it.star, x: b.left + T.x + T.w / 2, y: b.top + (T.side === 'up' ? wl - Math.max(2, T.h / 2) : wl + Math.max(2, T.h / 2)) }));
    },
    get count() { return { towers: C.towers.length, stars: C.towers.filter(T => T.it.star).length }; },
  };
}
