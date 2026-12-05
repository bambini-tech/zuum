/* Nicknames for wallets: a name the visitor gives an address, kept in their
   own browser only (store.js). The small dialog that asks for one. */
import { $, esc, short } from './dom.js';

const box = $('#nick');
let done = null;

function close(v) {
  if (box.hidden) return;
  box.hidden = true; box.replaceChildren();
  const d = done; done = null; d?.(v);
}

/* Ask for a nickname. Resolves to the new name, '' to clear it, or
   undefined when the visitor skips or closes. */
export function askNick(a, { current = '', title = 'Nickname this wallet', skip = 'Cancel' } = {}) {
  close(undefined);
  box.innerHTML = `<form class="nk__card" novalidate><div class="nk__h"><b>${esc(title)}</b><button type="button" class="chip chip--x" data-k="x" aria-label="Close">✕</button></div>`
    + `<p class="nk__a mono" title="${esc(a)}">${esc(short(a))}</p>`
    + `<input class="nk__in" name="n" maxlength="24" autocomplete="off" spellcheck="false" placeholder="e.g. Smart money, Dev wallet, Whale #2" aria-label="Nickname">`
    + `<p class="note">Only you see it: it is kept in this browser.</p>`
    + `<div class="nk__b"><button type="submit" class="btn">Save</button><button type="button" class="btn btn--ghost" data-k="skip">${esc(skip)}</button>`
    + (current ? '<button type="button" class="btn btn--ghost" data-k="clear">Remove</button>' : '') + '</div></form>';
  const input = box.querySelector('input');
  input.value = current;
  box.hidden = false;
  requestAnimationFrame(() => { input.focus(); input.select(); });
  return new Promise(r => { done = r; });
}

box.addEventListener('submit', e => { e.preventDefault(); close(box.querySelector('input').value.trim()); });
box.addEventListener('click', e => {
  if (e.target === box) return close(undefined);
  const b = e.target.closest('[data-k]'); if (!b) return;
  close(b.dataset.k === 'clear' ? '' : undefined);
});
// Escape closes it wherever the focus is; nothing behind it sees the key
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopImmediatePropagation(); e.preventDefault(); close(undefined); } }, true);
