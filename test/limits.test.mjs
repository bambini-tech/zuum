import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cache } from '../server/cache.mjs';
import { RateLimiter, DailyBudget, visitorKey } from '../server/limit.mjs';

test('cache: entries expire, the oldest go first, stale copies stay readable', () => {
  let now = 0;
  const c = new Cache(2, () => now);
  c.set('a', 1, 100); c.set('b', 2, 100); c.set('c', 3, 100);
  assert.equal(c.get('a'), undefined);
  assert.equal(c.size, 2);
  now = 150;
  assert.equal(c.get('b'), undefined);
  assert.equal(c.stale('b'), 2);
});

test('cache: callers asking at once share one call', async () => {
  const c = new Cache();
  let calls = 0;
  const fn = async () => { calls += 1; await new Promise(r => setTimeout(r, 10)); return 'v'; };
  const [x, y] = await Promise.all([c.wrap('k', 1000, fn), c.wrap('k', 1000, fn)]);
  assert.equal(x, 'v'); assert.equal(y, 'v'); assert.equal(calls, 1);
});

test('rate limiter: a window holds `limit` hits, then resets', () => {
  let now = 0;
  const r = new RateLimiter(1000, () => now);
  assert.equal(r.hit('k', 2), true);
  assert.equal(r.hit('k', 2), true);
  assert.equal(r.hit('k', 2), false);
  now = 1000;
  assert.equal(r.hit('k', 2), true);
});

test('daily budget: stops at the cap, starts again the next UTC day', () => {
  let now = Date.parse('2026-12-04T23:59:00Z');
  const b = new DailyBudget(2, () => now);
  assert.equal(b.take(), true); assert.equal(b.take(), true); assert.equal(b.take(), false);
  now = Date.parse('2026-12-05T00:01:00Z');
  assert.equal(b.take(), true);
  assert.equal(b.left, 1);
});

test('visitor keys are hashes, never the IP', () => {
  const k = visitorKey('203.0.113.9');
  assert.notEqual(k, '203.0.113.9');
  assert.equal(k, visitorKey('203.0.113.9'));
  assert.notEqual(k, visitorKey('203.0.113.10'));
});
