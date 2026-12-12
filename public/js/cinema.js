/* Cinema: the candle in 3D, full screen on the water. Its wallets stacked
   as plates (or columns): the side that moved the candle on top, biggest
   first. Its finding as a subtitle, a ring for how much of its volume is
   drawn, the two candles on each side at their real price level, ‹ › to
   step. No replay: a candle opens complete. */
import { esc, usd, short, pct, price, REDUCED, fit, toast, DPR } from './dom.js';
import { finding } from '../lib/inside.js';
import { bothSides, twinOf, within, summary, pattern } from '../lib/history.js';
import { makeLoader } from './loader.js';
import { INK, UP, DN, BUY, SELL, PJ, rot, camOf, drawBlock, glassBox, shadow, pill, inPoly, boxV, FACES, faceVis, rpoly } from './g3d.js';

const NB = 2, GAP = 3.1;
const HH = 1.6;

/* wallets stacked perpendicular to the candle's axis */
function stackGeo(res, style) {
  const hw = 1, hh = HH, hd = 1, up = res.up, F = up ? res.buys : res.sells, O = up ? res.sells : res.buys, fv = up ? res.bv : res.sv, ov = up ? res.sv : res.bv;
  const fr = fv + ov ? Math.max(0.3, Math.min(0.75, fv / (fv + ov))) : 0.5, split = hh - fr * 2 * hh;
  const mx = Math.max(F[0] ? F[0].usd : 1, O[0] ? O[0].usd : 1), out = [];
  const cap = (arr, n) => {
    if (arr.length <= n) return arr;
    const rest = arr.slice(n - 1);
    return arr.slice(0, n - 1).concat([{ a: 'others', others: true, count: rest.length, buy: arr[0].buy, usd: rest.reduce((s, b) => s + b.usd, 0), n: rest.reduce((s, b) => s + b.n, 0), labels: [] }]);
  };
  if (style === 'columns') {
    const K = 4, cell = (2 * hw) / K, order = [...Array(K * K).keys()].sort((a, b) => (a % K) + Math.floor(a / K) - ((b % K) + Math.floor(b / K)) || a - b);
    const lay = (arr, dir, room) => cap(arr, K * K).forEach((b, j) => {
      const sl = order[j], h = Math.max(0.07, room * 0.92 * Math.sqrt(Math.min(1, b.usd / mx)));
      out.push({ b, x: -hw + cell * (sl % K) + cell / 2, y: split + dir * (h / 2 + 0.03), z: -hd + cell * Math.floor(sl / K) + cell / 2, sx: cell * 0.34, sy: h / 2, sz: cell * 0.34, r: 6 });
    });
    lay(F, 1, hh - split - 0.05); lay(O, -1, split + hh - 0.05);
  } else {
    const lay = (arr, top, bot, fromTop) => {
      const A = cap(arr, 10); if (!A.length) return;
      const step = (top - bot) / A.length, th = Math.min(0.22, step * 0.7);
      A.forEach((b, j) => {
        const s = b.others ? 0.4 : 0.24 + 0.7 * Math.sqrt(Math.min(1, b.usd / mx));
        out.push({ b, x: 0, y: fromTop ? top - step * (j + 0.5) : bot + step * (j + 0.5), z: 0, sx: hw * s, sy: th / 2, sz: hd * s, r: 12 });
      });
    };
    lay(F, hh - 0.04, split + 0.03, true); lay(O, split - 0.03, -hh + 0.04, false);
  }
  const body = Math.max(Math.abs(res.c - res.o), res.o * 0.002);
  return { blocks: out, split, up, hw, hh, hd, wt: Math.min(1.1, ((res.h - Math.max(res.o, res.c)) / body) * 2 * hh), wb: Math.min(1.1, ((Math.min(res.o, res.c) - res.l) / body) * 2 * hh) };
}

function wick(g, C, x, a, b, up, al, w) {
  const p = PJ(x, a, 0, C), q = PJ(x, b, 0, C);
  g.globalAlpha = al; g.strokeStyle = up ? UP : DN; g.lineWidth = Math.max(1.5, (w * C.f) / 700); g.lineCap = 'round';
  g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); g.globalAlpha = 1;
}

/* the open candle: glass, wicks, the split between the sides, the pieces */
function scene(g, C, G, v, ox, labels) {
  shadow(g, C, ox, -G.hh - G.wb - 0.12);
  glassBox(g, C, G.hw, G.hh, G.hd, false, ox);
  if (G.wt > 0.02) wick(g, C, ox, G.hh, G.hh + G.wt, G.up, 1, 4);
  if (G.wb > 0.02) wick(g, C, ox, -G.hh, -G.hh - G.wb, G.up, 1, 4);
  const sp = [[-G.hw, G.split, -G.hd], [G.hw, G.split, -G.hd], [G.hw, G.split, G.hd], [-G.hw, G.split, G.hd]].map(q => PJ(q[0] + ox, q[1], q[2], C));
  rpoly(g, sp, (8 * C.f) / 700); g.fillStyle = 'rgba(255,255,255,.3)'; g.fill(); g.setLineDash([4, 5]); g.strokeStyle = 'rgba(10,10,10,.22)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
  const hits = [];
  G.blocks.map(o => ({ o, d: rot(o.x + ox, o.y, o.z, C)[2] })).sort((a, b) => b.d - a.d).forEach(({ o }) => {
    const q = { ...o, x: o.x + ox };
    const sel = v.sel === o.b || (v.sel && v.twin === o.b) || (!v.sel && v.isFollowed(o.b.a));
    for (const pts of drawBlock(g, C, q, v.hov === o.b, sel)) hits.push({ b: o.b, pts });
  });
  glassBox(g, C, G.hw, G.hh, G.hd, true, ox);
  // one wallet on both sides of the candle: its two pieces joined by a line
  const ps = v.sel && v.twin && G.blocks.find(o => o.b === v.sel), pt = ps && G.blocks.find(o => o.b === v.twin);
  if (ps && pt) {
    const p = PJ(ps.x + ox, ps.y, ps.z, C), q = PJ(pt.x + ox, pt.y, pt.z, C);
    g.strokeStyle = INK; g.globalAlpha = 0.55; g.lineWidth = 1.4; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    for (const r of [p, q]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(r[0], r[1], 3.6, 0, 6.283); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke(); }
    pill(g, (p[0] + q[0]) / 2 + 10, (p[1] + q[1]) / 2, 'same wallet', 'l', true);
  }
  if (labels) {
    const a = PJ(ox - G.hw, (G.hh + G.split) / 2, -G.hd, C), b = PJ(ox - G.hw, (G.split - G.hh) / 2, -G.hd, C);
    pill(g, a[0] - 14, a[1], G.up ? 'BUYS' : 'SELLS', 'r');
    pill(g, b[0] - 14, b[1], G.up ? 'SELLS' : 'BUYS', 'r');
    const placed = [];
    G.blocks.filter(o => !o.b.others).sort((a, b) => b.b.usd - a.b.usd).slice(0, labels).forEach(o => {
      const p = PJ(o.x + ox + o.sx, o.y, o.z - o.sz, C);
      let y = p[1];
      for (let k = 0; k < 8 && placed.some(q => Math.abs(q - y) < 26); k++) y += 26;
      placed.push(y);
      g.strokeStyle = 'rgba(10,10,10,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + 16, y); g.stroke();
      pill(g, p[0] + 16, y, v.nameOf(o.b.a) + '  ' + usd(o.b.usd));
    });
  }
  return hits;
}

/* a neighbour: a lighter candle at its real level on the open candle's scale */
function nbox(g, C, ox, yc, h2, wt, wb, up, al, hv, d, label) {
  const w = 0.7, V = boxV(ox, yc, 0, w, h2, w), Q = V.map(q => PJ(...q, C)), col = up ? BUY : SELL, hits = [];
  if (wt > 0.02) wick(g, C, ox, yc + h2, yc + h2 + wt, up, al, 3);
  if (wb > 0.02) wick(g, C, ox, yc - h2, yc - h2 - wb, up, al, 3);
  for (const front of [false, true]) for (const f of FACES) {
    if (faceVis(V, f, C) !== front) continue;
    const pts = f[0].map(j => Q[j]);
    rpoly(g, pts, Math.min((10 * C.f) / 700, 8)); g.globalAlpha = al;
    g.fillStyle = `rgba(${col.join(',')},${front ? (hv ? 0.6 : 0.4) : 0.22})`; g.fill();
    g.strokeStyle = front ? 'rgba(255,255,255,.95)' : 'rgba(10,10,10,.08)'; g.lineWidth = front ? 1.4 : 1; g.stroke();
    if (front && hv) { g.strokeStyle = 'rgba(10,10,10,.45)'; g.lineWidth = 1.3; g.stroke(); }
    g.globalAlpha = 1;
    if (front) hits.push({ b: { nb: d }, pts });
  }
  if (al > 0.25) { const lb = PJ(ox, yc - h2 - wb - 0.36, 0, C); g.globalAlpha = Math.min(1, al * 1.3); pill(g, lb[0], lb[1], label, 'c'); g.globalAlpha = 1; }
  return hits;
}

const ringSVG = p => `<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="ring__bg" cx="18" cy="18" r="15.9"/><circle class="ring__fg" cx="18" cy="18" r="15.9" stroke-dasharray="${Math.max(0.5, p)} 100" transform="rotate(-90 18 18)"/></svg>`;

export function makeCinema(host, opt) {
  host.innerHTML = '<canvas aria-label="The candle in 3D. Each piece is a wallet: click one to see who it is. Arrow keys step to the next candle."></canvas><div class="cv__ov"></div>';
  const cv = host.querySelector('canvas'), ov = host.querySelector('.cv__ov');
  // the mark fills in the glass candle while its trades are read
  const L = makeLoader(host, { size: 'sm', veil: false });
  let ldI = -1;
  const v = { on: false, i: 0, res: null, G: null, twin: null, hist: null, histAuto: true, u: 1, dy: 0, dp: 0, anim: null, sel: null, hov: null, hovNb: null, hits: [], W: 0, H: 0, slide: 0, drag: null, start: null };
  const phone = () => v.W < 640;
  v.isFollowed = a => !!opt.followed(a);
  v.nameOf = a => opt.nameOf?.(a) || short(a);

  function cam(u) {
    const C = camOf(u, v.dy, v.dp);
    C.f = Math.min(1.22 * v.H, 1.5 * v.W) * (phone() ? 1.6 : 1.62);
    C.cx = v.W * (phone() ? 0.46 : 0.5); C.cy = v.H * (phone() ? 0.39 : 0.43);
    return C;
  }

  function when(res) {
    const d = new Date(res.t0), tf = opt.tf();
    const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const day = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return tf === '1d' ? day : `${day} · ${hm}`;
  }
  function build() {
    const res = v.res; if (!res) { ov.innerHTML = ''; return; }
    const n = opt.count(), stack = opt.stack();
    const wait = !!res.loading, bad = !wait && !!res.failed;
    const sideTxt = wait ? 'reading every trade…' : bad ? 'did not load' : res.state === 'all' ? 'every trade held' : res.state === 'big' ? `newest trades + all over ${usd(res.bigTradeUsd)}` : 'no trades on record';
    if (wait) { L.show('Reading every trade', { restart: ldI !== v.i, to: 94, rate: 0.022, note: 'A busy candle is read in pages of 300 trades.', after: 4500 }); ldI = v.i; }
    else if (L.on) L.done();
    let h = `<div class="cv__tools"><button class="chip" data-v="back">← Chart</button>`
      + `<div class="seg" role="group" aria-label="Stack style"><button class="chip" data-v="plates" aria-pressed="${stack === 'plates'}">Plates</button><button class="chip" data-v="columns" aria-pressed="${stack === 'columns'}">Columns</button></div>`
      + `<button class="chip chip--ic" data-v="out" aria-label="Zoom out">−</button><button class="chip chip--ic" data-v="in" aria-label="Zoom in">+</button><button class="chip cv__share" data-v="share" aria-label="Share this candle" ${wait || bad ? 'disabled' : ''}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8v8.4M4.9 4.9 8 1.8l3.1 3.1M3.2 8.6v4.9h9.6V8.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Share</span></button></div>`
      + `<div class="cv__ring${wait ? ' cv__ring--wait' : ''}" title="Traded volume ZUUM can show for this candle, against its volume on CoinGecko">${ringSVG(wait ? 22 : bad ? 0 : res.cov)}<span><b>${wait || bad ? '—' : res.cov + '%'}</b> <span class="ring__of">of its volume</span><br><span class="ring__more">${esc(sideTxt)}</span></span></div>`
      + `<button class="varr varr--l" data-v="prev" aria-label="Earlier candle" ${v.i <= 0 ? 'disabled' : ''}>‹</button>`
      + `<button class="varr varr--r" data-v="next" aria-label="Later candle" ${v.i >= n - 1 ? 'disabled' : ''}>›</button>`;
    const tot = res.bv + res.sv, both = bothSides(res);
    const count = wait ? '<span class="cv__live">reading trades</span>' : bad ? 'not loaded' : `${res.n} trade${res.n === 1 ? '' : 's'}`;
    h += `<div class="cv__hud${wait ? ' cv__hud--wait' : ''}"><p class="cv__when"><b>${esc(opt.sym())}</b> · ${esc(opt.tf().toUpperCase())} candle · ${esc(when(res))} · <span class="${res.up ? 'up' : 'dn'}">${pct(res.ch * 100)}</span> · ${count}</p>`
      + (wait ? `<p class="cv__sub cv__sub--wait">Reading every trade in this candle</p><div class="cv__track" aria-hidden="true"><i></i></div>`
        : bad ? `<p class="cv__sub">This candle did not load.</p><p class="cv__why">${esc(res.failed)}</p><button class="chip cv__retry" data-v="retry">Try again</button>`
        : `<p class="cv__sub">${esc(finding(res))}</p>`)
      + (tot && !wait ? `<div class="cv__bar"><span class="up">${usd(res.bv)} · ${res.buys.length} bought</span><div class="pbar"><i class="b"></i><i class="s"></i></div><span class="dn">${res.sells.length} sold · ${usd(res.sv)}</span></div>` : '')
      + (both.length && !wait && !bad ? `<button class="chip cv__both" data-v="both" title="Select them one by one">⇄ ${both.length} wallet${both.length > 1 ? 's' : ''} <span class="cv__bl">bought and sold in this candle</span><span class="cv__bs">on both sides</span></button>` : '')
      + `<p class="cv__own">Trades and address names from CoinGecko. The finding and the other labels are ZUUM's own reading.</p></div>`;
    if (v.sel) h += popHTML(v.sel);
    if (v.hist) h += histHTML();
    const ol = ov.querySelector('.hist__b'), keep = ol && v.hist && ol.dataset.k === v.hist.a + v.hist.f ? ol.scrollTop : 0;
    ov.innerHTML = h;
    const nl = ov.querySelector('.hist__b'); if (nl) { nl.dataset.k = v.hist.a + v.hist.f; nl.scrollTop = keep; }
    host.classList.toggle('cv--hist', !!v.hist);
    if (v.hist) strip();
    const bar = ov.querySelector('.pbar .b'); if (bar) bar.style.width = (res.bv / (tot || 1)) * 100 + '%';
  }

  function popHTML(b) {
    const res = v.res, sym = esc(opt.sym());
    if (b.others) return `<div class="pop" role="dialog" aria-label="Smaller wallets"><div class="pop__h"><span class="addr">${Number(b.count) || 0} smaller wallets</span><button class="chip chip--x" data-v="unsel" aria-label="Close">✕</button></div><dl class="kv"><dt>${b.buy ? 'Bought' : 'Sold'} together</dt><dd>${usd(b.usd)}</dd><dt>Trades</dt><dd>${Number(b.n) || 0}</dd></dl><p class="note">Grouped so the stack stays readable. Every one of them is in the candle's volume.</p></div>`;
    const side = b.buy ? res.bv : res.sv, tr = opt.trader(b.a), following = opt.followed(b.a), tw = twinOf(res, b);
    const span = b.first === b.last ? new Date(b.first).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : `${new Date(b.first).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })} – ${new Date(b.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`;
    return `<div class="pop" role="dialog" aria-label="Wallet"><div class="pop__h"><span class="pop__n"><span class="addr" title="${esc(b.a)}">${esc(v.nameOf(b.a))}</span><button class="chip chip--ic" data-v="nick" aria-label="Nickname this wallet" title="Nickname"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8M3 10.2 10.9 2.3a1 1 0 0 1 1.4 0l1.4 1.4a1 1 0 0 1 0 1.4L5.8 13 2.5 13.5 3 10.2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button></span><span><button class="chip" data-v="copy">Copy</button> <button class="chip chip--x" data-v="unsel" aria-label="Close">✕</button></span></div>`
      + `<div class="tags">${b.labels.length ? b.labels.map(l => `<span class="tag${l.key ? ' tag--k' : ''}">${esc(l.t)}</span>`).join('') : '<span class="tag">Wallet</span>'}</div>`
      + `<dl class="kv"><dt>${b.buy ? 'Bought' : 'Sold'} in this candle</dt><dd class="${b.buy ? 'up' : 'dn'}">${usd(b.usd)}</dd><dt>Share of the ${b.buy ? 'buying' : 'selling'}</dt><dd>${Math.round((b.usd / (side || 1)) * 100)}%</dd><dt>Trades</dt><dd>${Number(b.n) || 0} · ${esc(span)}</dd>`
      + (tw ? `<dt>Also ${tw.buy ? 'bought' : 'sold'} in this candle</dt><dd class="${tw.buy ? 'up' : 'dn'}">${usd(tw.usd)} · ${Number(tw.n) || 0}×</dd><dt>Sold minus bought</dt><dd>${(net => (net >= 0 ? '+' : '-') + usd(Math.abs(net)))((b.buy ? tw.usd : b.usd) - (b.buy ? b.usd : tw.usd))}</dd>` : '')
      // an unknown PnL reads as unknown, never as a gain of $0.00
      + (tr ? `<dt>Realised PnL in ${sym}</dt>${Number.isFinite(tr.realized) ? `<dd class="${tr.realized >= 0 ? 'up' : 'dn'}">${tr.realized >= 0 ? '+' : '-'}${usd(Math.abs(tr.realized))}</dd>` : '<dd>–</dd>'}` : '')
      + `<dt>Candles traded on this chart</dt><dd>${esc(reach(b.a))}</dd></dl>`
      + `<div class="pop__b"><button class="btn btn--ghost pop__hb" data-v="hist" aria-expanded="${!!v.hist}">${v.hist ? 'Hide its history' : `Its trades in ${sym}`}</button><button class="btn" data-v="scan">Scan wallet</button><button class="btn btn--ghost" data-v="follow" aria-pressed="${following}">${following ? '★ Following' : '☆ Follow'}</button></div></div>`;
  }

  /* The wallet's history beside the candle: its trades in this token, in
     this candle, on this chart or as far back as CoinGecko gives them. */
  function histHTML() {
    const H = v.hist, sym = esc(opt.sym()), res = v.res, [c0, c1] = opt.range();
    const seg = [['candle', 'This candle'], ['chart', 'Whole chart'], ['all', 'All']].map(([k, t]) => `<button class="chip" data-hf="${k}" aria-pressed="${H.f === k}">${t}</button>`).join('');
    let body = '';
    if (H.st === 'wait') body = `<p class="hist__msg"><span class="cv__live">Reading its trades</span></p>`;
    else if (H.st === 'fail') body = `<p class="hist__msg">${esc(H.err)}</p><button class="chip hist__retry" data-v="hretry">Try again</button>`;
    else {
      const day = t => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }), since = Number.isFinite(H.d.since) ? day(H.d.since) : '';
      // how far back the trades reach: the asked window, or the oldest held when the read stopped at its cap
      const back = H.d.complete ? (H.d.since || 0) : (H.d.trades?.length ? H.d.trades[H.d.trades.length - 1].t : Infinity);
      const all = H.d.trades || [], list = H.f === 'candle' ? within(all, res.t0, res.t1) : H.f === 'chart' ? within(all, c0, c1) : all, s = summary(list);
      const at = t => { const d = new Date(t); return (H.f === 'candle' ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ') + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); };
      const net = s.net, rows = list.slice(0, 200).map(x => {
        const here = x.t >= res.t0 && x.t < res.t1, on = H.f !== 'candle' && x.t >= c0 && x.t < c1 && !here;
        return `<li><button class="hrow${here ? ' hrow--here' : ''}" data-ht="${Number(x.t)}" ${on ? `title="Open the candle of this trade"` : 'tabindex="-1" aria-disabled="true"'}><span class="hrow__s ${x.buy ? 'up' : 'dn'}">${x.buy ? '▲ buy' : '▼ sell'}</span><span class="hrow__t">${esc(at(x.t))}</span><span class="hrow__u">${usd(x.usd)}</span><span class="hrow__p">${x.price != null ? esc(price(x.price)) : '–'}</span></button></li>`;
      }).join('');
      body = `<div class="hist__b"><canvas class="hist__strip" aria-hidden="true"></canvas>`
        + `<p class="hist__p">${esc(pattern(list))}</p>`
        + (list.length ? `<dl class="kv hist__kv"><dt>Bought</dt><dd class="up">${usd(s.bought)} · ${s.buys}×</dd><dt>Sold</dt><dd class="dn">${usd(s.sold)} · ${s.sells}×</dd>`
          + (s.avgBuy != null ? `<dt>Average buy price</dt><dd>${esc(price(s.avgBuy))}</dd>` : '') + (s.avgSell != null ? `<dt>Average sell price</dt><dd>${esc(price(s.avgSell))}</dd>` : '')
          + (s.buys && s.sells ? `<dt>Sold minus bought</dt><dd>${net >= 0 ? '+' : '-'}${usd(Math.abs(net))}</dd>` : '') + `</dl>` : '')
        + (list.length ? `<ol class="hist__l">${rows}</ol>` : '') + '</div>'
        + `<p class="hist__own">${list.length > 200 ? `The newest 200 of ${list.length} shown. ` : ''}${H.d.complete ? `Every trade of this wallet in ${sym}${since ? ` since ${esc(since)}` : ''}` : `Its newest ${all.length} trades in ${sym}${all.length ? `, back to ${esc(day(all[all.length - 1].t))}` : ''}`}, from CoinGecko.${H.f === 'chart' && back > c0 ? ' The chart reaches further back than that.' : ''}${H.f !== 'candle' ? ' Click a trade to open its candle.' : ''}</p>`;
    }
    return `<aside class="hist" aria-label="This wallet's trades in ${sym}"><div class="pop__h"><span class="hist__t">Trades in <b>${sym}</b></span><button class="chip chip--x" data-v="hclose" aria-label="Close the history">✕</button></div>`
      + `<p class="hist__who"><span class="addr" title="${esc(H.a)}">${esc(v.nameOf(H.a))}</span></p>`
      + `<div class="seg hist__f" role="group" aria-label="Which trades">${seg}</div>${body}</aside>`;
  }
  /* the chart in miniature with the wallet's trades on it: buys and sells
     at their price and time, the open candle as a band */
  function strip() {
    const el = ov.querySelector('.hist__strip'), H = v.hist; if (!el || !H?.d) return;
    const F = fit(el); if (!F) return;
    const { g, W, H: h } = F, n = opt.count(), [c0, c1] = opt.range(), tf = opt.tfMs();
    if (!n || c1 <= c0) return;
    const X = t => 6 + ((t - c0) / (c1 - c0)) * (W - 12);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const c = opt.candle(i); lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
    const Y = p => 8 + (1 - (Math.min(hi, Math.max(lo, p)) - lo) / (hi - lo || 1)) * (h - 16);
    const r = v.res; g.fillStyle = 'rgba(10,10,10,.08)'; g.fillRect(X(r.t0) - 1, 0, Math.max(3, X(r.t1) - X(r.t0)), h);
    g.strokeStyle = 'rgba(10,10,10,.42)'; g.lineWidth = 1.2; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i < n; i++) { const c = opt.candle(i), x = X(c[0] + tf / 2), y = Y(c[4]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    const mx = Math.max(1, ...H.d.trades.map(x => x.usd || 0));
    for (const x of within(H.d.trades, c0, c1).reverse()) {
      const ci = opt.candleAt(x.t), c = ci >= 0 ? opt.candle(ci) : null;
      g.fillStyle = x.buy ? UP : DN; g.strokeStyle = '#fff'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(X(x.t), Y(x.price > 0 ? x.price : c ? c[4] : lo), 2.4 + 3 * Math.sqrt((x.usd || 0) / mx), 0, 6.283); g.fill(); g.stroke();
    }
  }
  /* the candles a wallet traded on this chart: from its own history once read */
  function reach(a) {
    const T = v.hist?.a === a && v.hist.d ? v.hist.d.trades : null, n = opt.reach(a);
    return T ? Math.max(n, new Set(T.map(x => opt.candleAt(x.t)).filter(i => i >= 0)).size) : n;
  }
  function openHist(a) {
    if (v.hist?.a === a && v.hist.st !== 'fail') return;
    const want = { a, f: v.hist?.f || 'chart', st: 'wait', d: null, err: null };
    v.hist = want;
    opt.history(a).then(d => { if (v.hist === want) { want.st = 'ok'; want.d = d; build(); } },
      e => { if (v.hist === want) { want.st = 'fail'; want.err = e?.message || 'Its trades did not load.'; build(); } });
  }
  /* the open wallet stays selected as the candle changes, if it traded there */
  function reselect() {
    const a = v.hist?.a, side = v.sel?.buy;
    v.sel = a && v.res?.blocks ? (v.res.blocks.find(b => b.a === a && b.buy === side) || v.res.blocks.find(b => b.a === a) || null) : null;
    v.twin = twinOf(v.res, v.sel);
  }

  /* the row: the open candle between its neighbours */
  function row(g, C, fade, labels) {
    const res = v.res, n = opt.count(), den = Math.max(Math.abs(res.c - res.o), (res.h - res.l) * 0.25, res.o * 0.002), mid0 = (res.o + res.c) / 2, items = [];
    for (let d = -NB; d <= NB; d++) { const i = v.i + d; if (i < 0 || i >= n) continue; const ox = (d + v.slide) * GAP; items.push({ d, i, ox, z: rot(ox, 0, 0, C)[2] }); }
    // the open candle's scale, unless the neighbours would leave the frame: then all five share a smaller one
    let ext = 0;
    for (const o of items) { const c = opt.candle(o.i); if (c) ext = Math.max(ext, Math.abs(c[2] - mid0), Math.abs(c[3] - mid0)); }
    const k = Math.min((2 * HH) / den, ext ? 2.9 / ext : Infinity);
    let hits = [];
    items.sort((a, b) => b.z - a.z).forEach(o => {
      if (o.d === 0) { hits = hits.concat(scene(g, C, v.G, v, o.ox, labels)); return; }
      const c = opt.candle(o.i); if (!c) return;
      const [, co, ch, cl, cc] = c;
      const yc = Math.max(-2.6, Math.min(2.6, ((co + cc) / 2 - mid0) * k)), h2 = Math.max(0.05, Math.min(1.6, (Math.abs(cc - co) / 2) * k));
      const wt = Math.min(1, (ch - Math.max(co, cc)) * k), wb = Math.min(1, (Math.min(co, cc) - cl) * k);
      const label = (o.d > 0 ? '+' : '') + o.d + '  ' + pct(((cc - co) / co) * 100);
      hits = hits.concat(nbox(g, C, o.ox, yc, h2, wt, wb, cc >= co, fade * (Math.abs(o.d) === 1 ? 0.62 : 0.34), v.hovNb === o.d, o.d, label));
    });
    return hits;
  }

  v.frame = () => {
    if (!v.on) return;
    const F = fit(cv); if (!F) return;
    const { g, W, H } = F; v.W = W; v.H = H; g.clearRect(0, 0, W, H);
    let u = v.u, flat = 0, fade = 1;
    const A = v.anim, now = performance.now() / 1000;
    if (A) {
      const k = Math.min(1, (now - A.t0) / A.d), eo = x => 1 - (1 - x) ** 3;
      if (A.k === 'open') { if (v.start && k < 0.36) { flat = 1 - k / 0.36; u = 0; } else { const k2 = v.start ? (k - 0.36) / 0.64 : k; u = eo(k2); fade = k2; } }
      else if (k < 0.6) { u = A.u0 * (1 - k / 0.6); fade = 1 - k / 0.6; } else { u = 0; flat = (k - 0.6) / 0.4; fade = 0; }
      v.u = u;
      if (k >= 1) { v.anim = null; if (A.k === 'close') { v.on = false; opt.onExit(); return; } }
    }
    const C = cam(u), G = v.G;
    if (flat > 0 && v.start) {
      // the 2D candle on the chart grows into the glass candle
      const P0 = PJ(-G.hw, -G.hh, -G.hd, C), P1 = PJ(G.hw, G.hh, -G.hd, C), fr = [P0[0], P1[1], P1[0] - P0[0], P0[1] - P1[1]], s = v.start, R = [0, 1, 2, 3].map(i => s[i] * flat + fr[i] * (1 - flat));
      g.fillStyle = G.up ? UP : DN; g.globalAlpha = 0.3 + 0.6 * flat; g.beginPath(); g.roundRect(R[0], R[1], R[2], Math.max(2, R[3]), Math.min(14, R[2] * 0.15)); g.fill(); g.globalAlpha = 1;
      return;
    }
    v.slide = REDUCED ? 0 : v.slide * 0.86; if (Math.abs(v.slide) < 0.002) v.slide = 0;
    v.hits = row(g, C, fade, fade > 0.5 ? (phone() ? 2 : 4) : 0);
    if (v.hov && !v.hov.others && fade > 0.5) {
      const o = G.blocks.find(x => x.b === v.hov);
      if (o) { const p = PJ(o.x - o.sx, o.y, o.z - o.sz, C); pill(g, p[0] - 12, p[1], v.nameOf(o.b.a) + '  ' + usd(o.b.usd) + '  ' + o.b.n + 'x', 'r', true); }
    }
  };

  function hit(e) {
    const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    for (let k = v.hits.length - 1; k >= 0; k--) if (inPoly(v.hits[k].pts, mx, my)) return v.hits[k].b;
    return null;
  }
  const redraw = () => { if (REDUCED) v.frame(); };
  function select(b) {
    if (b && b.nb != null) { v.step(b.nb); return; }
    v.sel = b && b !== v.sel ? b : null;
    v.twin = twinOf(v.res, v.sel);
    if (v.sel && !v.sel.others) { if (v.hist ? v.hist.a !== v.sel.a : v.histAuto && v.W >= 900) openHist(v.sel.a); }
    else if (!v.sel) v.hist = null;   // the card closed: its history goes with it
    build(); redraw();
  }

  v.open = (i, start) => {
    v.i = i; v.res = opt.at(i); v.G = stackGeo(v.res, opt.stack()); v.sel = null; v.twin = null; v.hist = null; v.hov = null; v.dy = 0; v.dp = 0; v.on = true; v.slide = 0; v.start = start || null;
    v.u = REDUCED ? 1 : 0; v.anim = REDUCED ? null : { k: 'open', t0: performance.now() / 1000, d: start ? 1.15 : 0.75 };
    build(); redraw();
  };
  v.close = () => {
    if (!v.on) return;
    L.hide();
    if (REDUCED) { v.on = false; opt.onExit(); return; }
    v.anim = { k: 'close', t0: performance.now() / 1000, d: 0.7, u0: v.u };
  };
  v.step = d => {
    const i = v.i + d, n = opt.count(); if (i < 0 || i >= n) return;
    opt.prepare?.(i, d);  // its read starts first, so it shows as reading, never as empty
    const res = opt.at(i);
    if (!res) return;
    v.i = i; v.res = res; v.G = stackGeo(res, opt.stack()); reselect(); v.hov = null; v.hovNb = null; v.slide = Math.max(-1, Math.min(1, d));
    build(); opt.onStep(i); redraw();
  };
  /* the scene as it stands, without the hover, for the share card */
  v.snapshot = () => { v.hov = null; v.hovNb = null; v.frame(); return cv; };
  /* the same candle with fresher contents (its full read arrived) */
  v.refresh = () => { if (!v.on) return; const res = opt.at(v.i); if (!res) return; v.res = res; v.G = stackGeo(res, opt.stack()); reselect(); build(); redraw(); };
  v.restack = () => { if (v.res) { v.G = stackGeo(v.res, opt.stack()); build(); redraw(); } };
  v.refollow = () => { if (v.on) { build(); redraw(); } };
  /* open a wallet in this candle: selected if it traded here, its history beside */
  v.focus = a => { if (!v.on) return; v.histAuto = true; openHist(a); reselect(); build(); redraw(); };
  v.zoom = du => { if (v.anim) return; v.u = Math.max(0.04, Math.min(1.4, v.u + du)); if (v.u <= 0.05) v.close(); else redraw(); };

  cv.addEventListener('pointerdown', e => { v.drag = { x: e.clientX, y: e.clientY, m: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (v.drag) {
      const dx = e.clientX - v.drag.x, dy = e.clientY - v.drag.y;
      v.drag.m += Math.abs(dx) + Math.abs(dy); v.drag.x = e.clientX; v.drag.y = e.clientY;
      if (v.drag.m > 4) { v.dy = Math.max(-1.3, Math.min(1.3, v.dy + dx * 0.006)); v.dp = Math.max(-0.3, Math.min(0.6, v.dp + dy * 0.004)); cv.style.cursor = 'grabbing'; redraw(); }
      return;
    }
    const h = hit(e), nb = h && h.nb != null ? h.nb : null, blk = nb == null ? h : null;
    if (blk !== v.hov || nb !== v.hovNb) { v.hov = blk; v.hovNb = nb; cv.style.cursor = h ? 'pointer' : 'grab'; redraw(); }
  });
  cv.addEventListener('pointerup', e => { const d = v.drag; v.drag = null; cv.style.cursor = 'grab'; if (d && d.m <= 4) select(hit(e)); });
  cv.addEventListener('pointerleave', () => { if (v.hov || v.hovNb != null) { v.hov = null; v.hovNb = null; redraw(); } });
  cv.addEventListener('wheel', e => { if (!v.on) return; e.preventDefault(); v.zoom(-e.deltaY * 0.0012); }, { passive: false });
  ov.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.hf && v.hist) { v.hist.f = b.dataset.hf; build(); return; }
    if (b.dataset.ht) { const i = opt.candleAt(Number(b.dataset.ht)); if (v.hist?.f !== 'candle' && i >= 0 && i !== v.i) v.step(i - v.i); return; }
    const a = b.dataset.v;
    if (a === 'back') v.close();
    else if (a === 'in') v.zoom(0.3);
    else if (a === 'out') v.zoom(-0.3);
    else if (a === 'plates' || a === 'columns') { opt.setStack(a); v.restack(); }
    else if (a === 'prev' || a === 'next') v.step(a === 'prev' ? -1 : 1);
    else if (a === 'unsel') select(null);
    else if (a === 'hist' && v.sel) { if (v.hist) { v.hist = null; v.histAuto = false; } else { v.histAuto = true; openHist(v.sel.a); } build(); }
    else if (a === 'hclose') { v.hist = null; v.histAuto = false; build(); }
    else if (a === 'hretry' && v.hist) openHist(v.hist.a), build();
    else if (a === 'both') { const L = bothSides(v.res); if (L.length) { const k = L.findIndex(x => x.a === v.sel?.a), nb = L[(k + 1) % L.length].buy; if (nb !== v.sel) select(nb); } }
    else if (a === 'share') opt.onShare?.();
    else if (a === 'retry') opt.retry?.(v.i);
    else if (a === 'scan' && v.sel) opt.onScan(v.sel.a);
    else if (a === 'nick' && v.sel) opt.onNick?.(v.sel.a);
    else if (a === 'copy' && v.sel) { const addr = v.sel.a; navigator.clipboard?.writeText(addr).then(() => toast('Address copied.'), () => toast(addr)); }
    else if (a === 'follow' && v.sel) { opt.onFollow(v.sel.a, v.sel.labels?.find(l => l.key)?.t || null); v.refollow(); }
  });
  return v;
}

