import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candlePath, wantedCandle, cardWhen } from '../public/lib/link.js';

const MINT = '5XQ6HgtadaEsFjAU7JRrSrFb3SpGUHeKDq17NxpdS6xG';

test('a candle link round-trips', () => {
  const p = candlePath(MINT, '4h', 1796396400000);
  assert.equal(p, `/t/${MINT}?tf=4h&at=1796396400000`);
  assert.deepEqual(wantedCandle(p.slice(p.indexOf('?'))), { tf: '4h', at: 1796396400000 });
});

test('wantedCandle takes only a known timeframe and a whole time', () => {
  assert.deepEqual(wantedCandle(''), { tf: null, at: null });
  assert.deepEqual(wantedCandle('?tf=5m&at=abc'), { tf: null, at: null });
  assert.deepEqual(wantedCandle('?at=1e15'), { tf: null, at: null });
  assert.deepEqual(wantedCandle('?at=-1796396400000'), { tf: null, at: null });
  assert.deepEqual(wantedCandle('?tf=1d&e2e'), { tf: '1d', at: null });
});

test('cardWhen is in UTC', () => {
  assert.equal(cardWhen(Date.UTC(2026, 11, 4, 15), '1h'), 'Dec 4 · 15:00 UTC');
  assert.equal(cardWhen(Date.UTC(2026, 11, 4), '1d'), 'Dec 4 UTC');
});
