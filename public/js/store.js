/* What a visitor keeps between visits, in their own browser only:
   the watchlist, recent scans, the wallets followed, the stack style. */
const KEY = 'zuum:v1';
const keep = t => ({ mint: t.mint, symbol: String(t.symbol || '').slice(0, 24), name: String(t.name || '').slice(0, 64), logo: t.logo || null });

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const keepWallet = (a, i = {}, was = {}) => ({
  a, label: i.label != null ? String(i.label).replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, 40) || null : was.label ?? null,
  value: Number.isFinite(i.value) ? i.value : was.value ?? null, at: was.at || Date.now(),
});

let S = { watch: [], recent: [], wallets: [], stack: 'plates', tf: '15m' };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
if (!Array.isArray(S.watch)) S.watch = [];
if (!Array.isArray(S.recent)) S.recent = [];
if (!Array.isArray(S.wallets)) S.wallets = [];
S.wallets = S.wallets.filter(w => w && ADDR.test(w.a));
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
  watching: mint => S.watch.some(t => t.mint === mint),
  toggleWatch(t) {
    S.watch = this.watching(t.mint) ? S.watch.filter(x => x.mint !== t.mint) : [keep(t), ...S.watch].slice(0, 40);
    save(); return this.watching(t.mint);
  },
  unwatch(mint) { S.watch = S.watch.filter(x => x.mint !== mint); save(); },
  seen(t) { S.recent = [keep(t), ...S.recent.filter(x => x.mint !== t.mint)].slice(0, 12); save(); },
  clearRecent() { S.recent = []; save(); },
  followed: a => S.wallets.some(w => w.a === a),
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
};
