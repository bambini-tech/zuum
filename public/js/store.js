/* What a visitor keeps between visits, in their own browser only:
   the watchlist, recent scans, the wallets followed, the stack style. */
const KEY = 'zuum:v1';
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const keep = t => ({ mint: t.mint, symbol: String(t.symbol || '').slice(0, 24), name: String(t.name || '').slice(0, 64), logo: typeof t.logo === 'string' && t.logo.length <= 512 && /^https:\/\//.test(t.logo) ? t.logo : null });
/* an entry read back from storage: kept only if it is a token, in the shape ZUUM writes */
const keepStored = t => (t && typeof t === 'object' && ADDR.test(String(t.mint || '')) ? keep(t) : null);
const keepWallet = (a, i = {}, was = {}) => ({
  a, label: i.label != null ? String(i.label).replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, 40) || null : was.label ?? null,
  value: Number.isFinite(i.value) ? i.value : was.value ?? null, at: was.at || Date.now(),
});

const plainName = v => String(v || '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24);

let S = { watch: [], recent: [], wallets: [], nicks: {}, stack: 'plates', tf: '15m' };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
/* What comes back from storage is checked entry by entry and capped, so a
   damaged or hand-edited entry is dropped rather than stopping the page. */
const listOf = (v, fn, max) => (Array.isArray(v) ? v : []).map(fn).filter(Boolean).slice(0, max);
S.watch = listOf(S.watch, keepStored, 40);
S.recent = listOf(S.recent, keepStored, 12);
S.wallets = listOf(S.wallets, w => (w && typeof w === 'object' && ADDR.test(String(w.a || '')) ? keepWallet(w.a, { label: w.label, value: w.value }, { at: Number.isFinite(w.at) ? w.at : 0 }) : null), 30);
if (!S.nicks || typeof S.nicks !== 'object' || Array.isArray(S.nicks)) S.nicks = {};
for (const k of Object.keys(S.nicks)) { const n = typeof S.nicks[k] === 'string' ? plainName(S.nicks[k]) : ''; if (!ADDR.test(k) || !n) delete S.nicks[k]; else S.nicks[k] = n; }
S.stack = S.stack === 'columns' ? 'columns' : 'plates';
if (typeof S.tf !== 'string') S.tf = '15m';
if (typeof S.list !== 'string') delete S.list;
// one followed wallet, as before 0.8: it becomes the first of the list
const old = 'follow' in S;
if (typeof S.follow === 'string' && ADDR.test(S.follow) && !S.wallets.some(w => w.a === S.follow)) S.wallets.unshift(keepWallet(S.follow));
delete S.follow;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full or private */ } };
if (old) save();

export const store = {
  get watch() { return S.watch; },
  get recent() { return S.recent; },
  get wallets() { return S.wallets; },
  get stack() { return S.stack; },
  get tf() { return S.tf; },
  get list() { return S.list; },
  watching: mint => S.watch.some(t => t.mint === mint),
  toggleWatch(t) {
    S.watch = this.watching(t.mint) ? S.watch.filter(x => x.mint !== t.mint) : [keep(t), ...S.watch].slice(0, 40);
    save(); return this.watching(t.mint);
  },
  unwatch(mint) { S.watch = S.watch.filter(x => x.mint !== mint); save(); },
  seen(t) { S.recent = [keep(t), ...S.recent.filter(x => x.mint !== t.mint)].slice(0, 12); save(); },
  clearRecent() { S.recent = []; save(); },
  followed: a => S.wallets.some(w => w.a === a),
  /* the visitor's own name for a wallet, or null */
  nick: a => S.nicks[a] || null,
  setNick(a, name) {
    if (!ADDR.test(a || '')) return null;
    const n = plainName(name);
    if (n) { delete S.nicks[a]; S.nicks[a] = n; } else delete S.nicks[a];
    const keys = Object.keys(S.nicks); if (keys.length > 300) delete S.nicks[keys[0]];
    save(); return n || null;
  },
  /* follow or stop following a wallet; `info` is what ZUUM knows of it (label, value) */
  toggleFollow(a, info) {
    if (!ADDR.test(a || '')) return false;
    S.wallets = this.followed(a) ? S.wallets.filter(w => w.a !== a) : [keepWallet(a, info), ...S.wallets].slice(0, 30);
    save(); return this.followed(a);
  },
  unfollow(a) { S.wallets = S.wallets.filter(w => w.a !== a); save(); },
  /* a followed wallet was scanned again: keep its latest value and label */
  noteWallet(a, info) {
    const k = S.wallets.findIndex(w => w.a === a); if (k < 0) return;
    S.wallets[k] = keepWallet(a, info, S.wallets[k]); save();
  },
  setStack(s) { S.stack = s === 'columns' ? 'columns' : 'plates'; save(); },
  setTf(tf) { S.tf = tf; save(); },
  setList(k) { S.list = k; save(); },
  /* the home page's middle: the candle city (default) or the bubble field */
  get home() { return S.home === 'field' ? 'field' : 'city'; },
  setHome(k) { S.home = k === 'field' ? 'field' : 'city'; save(); },
  /* the technical read: on or off, and its card open or folded (null: not chosen yet) */
  get ta() { return S.ta !== false; },
  setTa(on) { S.ta = !!on; save(); },
  get taOpen() { return typeof S.taOpen === 'boolean' ? S.taOpen : null; },
  setTaOpen(v) { S.taOpen = !!v; save(); },
  get taHz() { return S.taHz === 'long' ? 'long' : 'short'; },
  setTaHz(k) { S.taHz = k === 'long' ? 'long' : 'short'; save(); },
};
