/* Small DOM helpers. Token names and symbols come from whoever launched the
   token, so every one of them goes through esc() or textContent. */
export { usd, short } from '../lib/inside.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
export const DPR = () => Math.min(2, window.devicePixelRatio || 1);

/* prices: enough significant digits for a $0.00001234 token, no more */
export function price(v) {
  if (v == null || !Number.isFinite(v)) return '–';
  if (v >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (v >= 1) return v.toFixed(v >= 100 ? 2 : 3);
  if (v === 0) return '0';
  const z = Math.max(0, -Math.floor(Math.log10(v)) - 1);
  if (z >= 4) return '0.0' + subDigits(z) + Math.round(v * 10 ** (z + 4)).toString().replace(/0+$/, '');
  return v.toFixed(Math.min(10, z + 4));
}
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const subDigits = n => String(n).split('').map(d => SUB[d]).join('');

export const pct = v => (v == null || !Number.isFinite(v) ? '–' : (v >= 0 ? '+' : '') + v.toFixed(Math.abs(v) >= 100 ? 0 : 1) + '%');
export const signed = (v, f) => (v == null || !Number.isFinite(v) ? '–' : (v >= 0 ? '+' : '-') + f(Math.abs(v)));
export const cls = v => (v == null || !Number.isFinite(v) ? '' : v >= 0 ? 'up' : 'dn');

/* A token's age from its launch time: "45m", "6h", "12d", "1.4y". */
export function age(iso) {
  const t = Date.parse(iso || ''); if (!Number.isFinite(t)) return '–';
  const h = Math.max(0, (Date.now() - t) / 3_600_000);
  if (h < 1) return Math.max(1, Math.round(h * 60)) + 'm';
  if (h < 48) return Math.round(h) + 'h';
  if (h < 24 * 365) return Math.round(h / 24) + 'd';
  return (h / 24 / 365).toFixed(1) + 'y';
}
export function ago(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 90) return Math.round(s) + 's ago';
  if (s < 5400) return Math.round(s / 60) + 'm ago';
  if (s < 172800) return Math.round(s / 3600) + 'h ago';
  return Math.round(s / 86400) + 'd ago';
}

/* a token's logo: through our own /api/logo, or its first letter */
export function logoHTML(t, size = '') {
  const letter = esc((t.symbol || '?').replace(/^\$/, '').slice(0, 1).toUpperCase());
  const img = t.logo ? `<img alt="" loading="lazy" decoding="async" src="/api/logo?u=${encodeURIComponent(t.logo)}">` : '';
  return `<span class="logo${size ? ' logo--' + size : ''}" aria-hidden="true">${letter}${img}</span>`;
}
// a logo that fails to load leaves its letter behind
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.logo')) e.target.remove(); }, true);

let toastT = 0;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  // over the candle view, it sits above the subtitle rather than on it
  el.classList.toggle('toast--hi', !!document.querySelector('#cview:not([hidden])'));
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3600);
}

/* a canvas sized to its box, at the screen's density */
export function fit(cv) {
  const W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return null;
  const d = DPR();
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
  const g = cv.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  return { g, W, H };
}

export const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
