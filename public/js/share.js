/* The share card: one candle as a picture, 1200 × 675, made for a post.
   The 3D candle as it stands on screen, its finding, its numbers, the
   DigitalDon mark and CoinGecko's credit. Drawn in the browser; nothing is
   uploaded anywhere. */
import { usd, pct } from './dom.js';
import { finding } from '../lib/inside.js';
import { cardWhen } from '../lib/link.js';

const W = 1200, H = 675, INK = '#0a0a0a', UP = '#2e9b72', DN = '#cf5a5d';
const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif', MONO = 'ui-monospace,"SF Mono",Menlo,monospace';

function wrap(g, text, maxW) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

export function shareCard({ scene, res, sym, name, tf, url, demo }) {
  const when = cardWhen(res.t0, tf);
  const cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2;
  const g = cv.getContext('2d'); g.scale(2, 2);
  const css = getComputedStyle(document.documentElement), tintA = css.getPropertyValue('--tint-a').trim() || '#8cc3e1', tintB = css.getPropertyValue('--tint-b').trim() || '#f0c88c';

  // paper and the token's light
  g.fillStyle = '#f4f6f6'; g.fillRect(0, 0, W, H);
  for (const [x, y, r, c] of [[180, 80, 520, tintA], [1080, 640, 480, tintB]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(244,246,246,0)');
    g.globalAlpha = 0.28; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  }
  // the candle, cropped around its centre; its neighbours fade out at the sides
  if (scene && scene.width) {
    const bw = 660, bh = H - 96, sw = scene.width, sh = scene.height, k = Math.max(bw / sw, bh / sh) * 1.28;
    const cw = bw / k, ch = bh / k, sx = Math.max(0, sw * 0.5 - cw / 2), sy = Math.max(0, sh * 0.45 - ch / 2);
    const m = document.createElement('canvas'); m.width = bw * 2; m.height = bh * 2;
    const mg = m.getContext('2d'); mg.drawImage(scene, sx, sy, cw, ch, 0, 0, m.width, m.height);
    const fx = mg.createLinearGradient(0, 0, m.width, 0);
    fx.addColorStop(0, 'rgba(0,0,0,0)'); fx.addColorStop(0.14, '#000'); fx.addColorStop(0.88, '#000'); fx.addColorStop(1, 'rgba(0,0,0,0)');
    mg.globalCompositeOperation = 'destination-in'; mg.fillStyle = fx; mg.fillRect(0, 0, m.width, m.height);
    g.drawImage(m, 24, 24, bw, bh);
  }
  // the panel
  const px = 700, pw = W - px - 40;
  g.fillStyle = 'rgba(255,255,255,.78)'; g.beginPath(); g.roundRect(px - 16, 24, pw + 32, H - 120, 24); g.fill();
  g.strokeStyle = 'rgba(10,10,10,.08)'; g.lineWidth = 1; g.stroke();
  let y = 72;
  g.fillStyle = INK; g.font = `650 30px ${SANS}`; g.textBaseline = 'alphabetic'; g.fillText(sym, px + 8, y);
  const sw = g.measureText(sym).width;
  g.font = `400 17px ${SANS}`; g.fillStyle = 'rgba(10,10,10,.55)'; g.fillText(String(name || '').slice(0, 28), px + 18 + sw, y);
  y += 30; g.font = `500 13px ${MONO}`; g.fillStyle = 'rgba(10,10,10,.45)'; g.fillText(`${tf.toUpperCase()} CANDLE · ${when.toUpperCase()}`, px + 8, y);
  y += 46; g.font = `600 34px ${MONO}`; g.fillStyle = res.up ? UP : DN; g.fillText(pct(res.ch * 100), px + 8, y);
  g.font = `500 14px ${MONO}`; g.fillStyle = 'rgba(10,10,10,.5)'; g.fillText(`${res.n} trades · ${usd(res.bv + res.sv)}`, px + 160, y - 4);
  y += 46; g.font = `650 27px ${SANS}`; g.fillStyle = INK;
  for (const line of wrap(g, finding(res), pw - 16).slice(0, 5)) { g.fillText(line, px + 8, y); y += 35; }
  // buys against sells
  const tot = res.bv + res.sv;
  if (tot) {
    y = Math.max(y + 10, 420); const bw = pw - 16, b = (res.bv / tot) * bw;
    g.fillStyle = UP; g.beginPath(); g.roundRect(px + 8, y, Math.max(3, b - 2), 8, 4); g.fill();
    g.fillStyle = DN; g.beginPath(); g.roundRect(px + 10 + b, y, Math.max(3, bw - b - 2), 8, 4); g.fill();
    y += 30; g.font = `500 14px ${MONO}`;
    g.fillStyle = UP; g.fillText(`${usd(res.bv)} bought · ${res.buys.length}`, px + 8, y);
    g.fillStyle = DN; g.textAlign = 'right'; g.fillText(`${res.sells.length} · ${usd(res.sv)} sold`, px + 8 + bw, y); g.textAlign = 'left';
    y += 28; g.fillStyle = 'rgba(10,10,10,.45)'; g.font = `500 12.5px ${MONO}`;
    g.fillText(`${res.cov}% of its volume shown${res.state === 'all' ? ' · every trade' : ''}`, px + 8, y);
  }
  // the marks
  const fy = H - 44;
  const mark = document.querySelector('#ddm path');
  if (mark) {
    g.save(); g.translate(40, fy - 15); g.scale(24 / 512, 24 / 512); g.fillStyle = INK; g.fill(new Path2D(mark.getAttribute('d')), 'evenodd'); g.restore();
  }
  g.fillStyle = INK; g.font = `650 20px ${SANS}`; g.fillText('ZUUM', 70, fy + 5);
  g.font = `500 12px ${MONO}`; g.fillStyle = 'rgba(10,10,10,.5)'; g.fillText('BY DIGITALDON', 140, fy + 4);
  g.textAlign = 'right'; g.fillText((demo ? 'DEMO DATA · ' : '') + 'DATA PROVIDED BY COINGECKO', W - 40, fy + 4); g.textAlign = 'left';
  g.font = `400 11px ${SANS}`; g.fillStyle = 'rgba(10,10,10,.38)'; g.fillText("The finding is ZUUM's own reading of CoinGecko trades.", 40, H - 16);
  g.textAlign = 'right'; g.font = `500 12px ${MONO}`; g.fillStyle = 'rgba(10,10,10,.6)'; g.fillText(new URL(url).host, W - 40, H - 16); g.textAlign = 'left';
  return new Promise(done => cv.toBlob(b => done(b), 'image/png'));
}
