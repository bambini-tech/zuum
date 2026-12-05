/* What a visitor keeps between visits, in their own browser only:
   the watchlist, recent scans, the followed wallet, the stack style. */
const KEY = 'zuum:v1';
const keep = t => ({ mint: t.mint, symbol: String(t.symbol || '').slice(0, 24), name: String(t.name || '').slice(0, 64), logo: t.logo || null });

let S = { watch: [], recent: [], follow: null, stack: 'plates', tf: '15m' };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
if (!Array.isArray(S.watch)) S.watch = [];
if (!Array.isArray(S.recent)) S.recent = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full or private */ } };

export const store = {
  get watch() { return S.watch; },
  get recent() { return S.recent; },
  get follow() { return S.follow; },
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
  setFollow(a) { S.follow = a || null; save(); },
  setStack(s) { S.stack = s === 'columns' ? 'columns' : 'plates'; save(); },
  setTf(tf) { S.tf = tf; save(); },
};
