/* The chart in miniature, for the token cards on the home field: the same
   candles the chart window opens with (same timeframe, same CoinGecko read,
   the same mint and coral), its newest stretch, with volume and the last
   price. Drawn on a canvas sized by the stylesheet. */
import { fit, price } from './dom.js';
import { UP, DN } from './g3d.js';

export function drawMini(cv, candles, tf, n = 48) {
  const F = fit(cv); if (!F) return false;
  const { g, W, H } = F, c = (candles || []).slice(-n);
  g.clearRect(0, 0, W, H);
  if (c.length < 2) return false;
  const VH = Math.round(H * 0.2), PH = H - VH - 4, PR = 4;
  const lo = Math.min(...c.map(x => x[3])), hi = Math.max(...c.map(x => x[2]));
  const rg = hi - lo || hi * 0.01 || 1, y = p => 3 + ((hi - p) / rg) * (PH - 6);
  const cw = (W - PR) / c.length, bw = Math.max(1, Math.min(cw * 0.62, 9)), mv = Math.max(...c.map(x => x[5])) || 1;
  c.forEach((d, i) => {
    const X = i * cw + cw / 2, col = d[4] >= d[1] ? UP : DN, top = y(Math.max(d[1], d[4])), bh = Math.max(1, Math.abs(y(d[1]) - y(d[4])));
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1;
    g.beginPath(); g.moveTo(X, y(d[2])); g.lineTo(X, y(d[3])); g.stroke();
    g.beginPath(); g.roundRect(X - bw / 2, top, bw, bh, Math.min(2, bw / 3)); g.fill();
    g.globalAlpha = 0.2; g.fillRect(X - bw / 2, H - (d[5] / mv) * VH, bw, (d[5] / mv) * VH); g.globalAlpha = 1;
  });
  // the last price, and the timeframe it is read in
  const ly = y(c[c.length - 1][4]);
  g.setLineDash([2, 3]); g.strokeStyle = 'rgba(10,10,10,.3)'; g.beginPath(); g.moveTo(0, ly); g.lineTo(W, ly); g.stroke(); g.setLineDash([]);
  g.font = '500 8.5px ui-monospace,"SF Mono",Menlo,monospace'; g.textBaseline = 'top'; g.fillStyle = 'rgba(10,10,10,.42)';
  g.fillText(String(tf || '').toUpperCase(), 2, 1);
  g.textAlign = 'right'; g.fillText(price(hi), W - 2, 1); g.textAlign = 'left';
  return true;
}
