/* The DigitalDon mark as the loading bar, as in DiDo: the mark's outline
   fills from its feet up, with the figure under it and what is being read.
   A read is one request, so there is no true progress to show: the figure
   eases towards a ceiling and never moves back. An early answer looks fast
   and a late one slow, which is the truth. Past a few seconds a quiet note
   says why it is taking longer, so a slow read never looks like a hang. */
import { REDUCED, esc } from './dom.js';

let seq = 0;
const TICK = 50;

export function makeLoader(host, { size = 'lg', veil = true } = {}) {
  const id = 'ldclip' + (++seq);
  const el = document.createElement('div');
  el.className = `ld ld--${size}${veil ? ' ld--veil' : ''}`;
  el.hidden = true;
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="ld__c"><svg class="ld__mark" viewBox="0 0 404.44 512" aria-hidden="true" focusable="false">`
    + `<defs><clipPath id="${id}"><rect x="-10" y="512" width="425" height="512"/></clipPath></defs>`
    + `<use class="ld__ghost" href="#ddm"/><use class="ld__fill" href="#ddm" clip-path="url(#${id})"/></svg>`
    + `<p class="ld__pct"><b>0</b><span>%</span></p><p class="ld__lbl"></p><p class="ld__note" hidden></p></div>`;
  host.append(el);
  const rect = el.querySelector('rect'), pct = el.querySelector('.ld__pct b'), lbl = el.querySelector('.ld__lbl'), note = el.querySelector('.ld__note');
  let shown = 0, ceil = 0, rate = 0.03, timer = 0, out = 0, at = 0, cfg = {}, filling = null;

  const paint = () => {
    const p = Math.max(0, Math.min(100, shown));
    pct.textContent = String(Math.round(p));
    rect.setAttribute('y', String(512 - 5.12 * p));
  };
  const tick = () => {
    timer = 0;
    if (!el.isConnected || !el.getClientRects().length) return; // gone or out of sight: show() starts it again
    shown += (ceil - shown) * rate; paint();
    if (cfg.note && note.hidden && Date.now() - at > (cfg.after ?? 7000)) { note.textContent = cfg.note; note.hidden = false; }
    timer = setTimeout(tick, TICK);
  };

  const L = {
    get on() { return !el.hidden && !el.classList.contains('is-out'); },
    /* Show it, or move it on to its next phase. restart: a new read, from 0. */
    show(label, o = {}) {
      clearTimeout(out); out = 0;
      // a new read while the last one's fill runs: the fill stops (its done() resolves), the mark stays up
      if (filling) { clearTimeout(timer); timer = 0; const f = filling; filling = null; f(); }
      const fresh = el.hidden || el.classList.contains('is-out') || o.restart;
      cfg = o; lbl.textContent = label;
      if (fresh) { shown = 0; note.hidden = true; at = Date.now(); paint(); }
      ceil = Math.max(fresh ? 0 : ceil, o.to ?? 92); rate = o.rate ?? 0.03;
      el.hidden = false; el.classList.remove('is-out');
      el.setAttribute('aria-label', label);
      if (!timer) timer = setTimeout(tick, TICK);
      return L;
    },
    /* The read is in: fill the mark, then fade. Resolves once it is full. */
    done() {
      if (el.hidden || el.classList.contains('is-out')) return Promise.resolve();
      clearTimeout(timer); timer = 0;
      return new Promise(res => {
        filling = res;
        const fill = () => {
          if (filling !== res) return;   // show() took over
          shown += (100 - shown) * 0.45; if (100 - shown < 0.6) shown = 100; paint();
          if (shown < 100 && !REDUCED) { timer = setTimeout(fill, 30); return; }
          timer = 0; filling = null; L.hide(); res();
        };
        fill();
      });
    },
    /* Gone, with a short fade (none when motion is reduced). */
    hide() {
      clearTimeout(timer); timer = 0;
      if (el.hidden) return;
      if (REDUCED) { el.hidden = true; return; }
      el.classList.add('is-out');
      clearTimeout(out); out = setTimeout(() => { el.hidden = true; el.classList.remove('is-out'); }, 320);
    },
  };
  return L;
}

/* A state in place of content: what happened, and what to do about it. */
export function notice(title, text = '', action = '') {
  return `<div class="msg"><svg class="msg__mark" aria-hidden="true"><use href="#ddm"/></svg><b class="msg__t">${esc(title)}</b>`
    + (text ? `<span class="msg__x">${esc(text)}</span>` : '')
    + (action ? `<button class="chip msg__a" data-retry>${esc(action)}</button>` : '') + '</div>';
}
