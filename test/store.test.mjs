import { test } from 'node:test';
import assert from 'node:assert/strict';

/* What a visitor keeps in their browser comes back checked: a damaged or
   hand-edited entry is dropped or cleaned, never trusted, and never stops the page. */
const KEY = 'zuum:v1';
const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', W = '5qSrudQnfEXkg99JLHjaNxnvWMgGzitn5Bj7khL3MxwC';
let n = 0;
async function load(raw) {
  const m = new Map(raw == null ? [] : [[KEY, raw]]);
  globalThis.localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  const { store } = await import(`../public/js/store.js?load=${++n}`);   // a fresh copy each time
  return { store, saved: () => JSON.parse(m.get(KEY) || 'null') };
}

test('store: unreadable storage starts clean', async () => {
  for (const raw of ['{not json', '[]', 'null', '"x"', '42']) {
    const { store } = await load(raw);
    assert.deepEqual([store.watch, store.recent, store.wallets], [[], [], []]);
    assert.equal(store.stack, 'plates');
    assert.equal(store.tf, '15m');
  }
});

test('store: hand-edited entries are checked one by one', async () => {
  const { store } = await load(JSON.stringify({
    watch: [
      { mint: MINT, symbol: 'S'.repeat(80), name: '<img src=x onerror=alert(1)>', logo: 'javascript:alert(1)' },
      { mint: 'not-an-address', symbol: 'BAD' },
      null, 7, 'x',
      { mint: W, symbol: 'OK', name: 'Fine', logo: 'https://coin-images.coingecko.com/coins/images/1/large/a.png' },
      { mint: W, symbol: 'LONG', logo: 'https://x.example/' + 'a'.repeat(600) },
    ],
    recent: { not: 'a list' },
    wallets: [{ a: W, label: 'Whale\u0000<b>', value: 'lots', at: 'yesterday' }, { a: 'nope' }],
    nicks: { [W]: '  my\nfriend  ', bad: 'x', [MINT]: { o: 1 } },
    stack: 'evil', tf: 3, list: { x: 1 },
  }));
  assert.equal(store.watch.length, 3);
  const [a, b, c] = store.watch;
  assert.equal(a.symbol.length, 24);
  assert.equal(a.logo, null);                                  // only an https logo is kept
  assert.equal(a.name, '<img src=x onerror=alert(1)>');        // kept as text: the page escapes it
  assert.equal(b.logo, 'https://coin-images.coingecko.com/coins/images/1/large/a.png');
  assert.equal(c.logo, null);                                  // too long to be a real logo
  assert.deepEqual(store.recent, []);
  assert.equal(store.wallets.length, 1);
  assert.equal(store.wallets[0].label, 'Whaleb');
  assert.equal(store.wallets[0].value, null);
  assert.equal(store.nick(W), 'my friend');
  assert.equal(store.nick(MINT), null);
  assert.equal(store.stack, 'plates');
  assert.equal(store.tf, '15m');
  assert.equal(store.list, undefined);
});

test('store: lists are capped, and the old single follow moves into the wallets', async () => {
  const many = Array.from({ length: 60 }, () => ({ mint: MINT, symbol: 'X' }));
  const { store, saved } = await load(JSON.stringify({ watch: many, recent: many, follow: W }));
  assert.equal(store.watch.length, 40);
  assert.equal(store.recent.length, 12);
  assert.deepEqual(store.wallets.map(w => w.a), [W]);
  assert.equal('follow' in saved(), false);                   // written back in the new shape
});

test('store: a write that fails (full or private storage) is not an error', async () => {
  const { store } = await load(null);
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(store.toggleWatch({ mint: MINT, symbol: 'B', name: 'Bonk' }), true);
  assert.equal(store.watching(MINT), true);
});
