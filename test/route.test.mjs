import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoute, samePlace, MAX_STEPS } from '../public/lib/route.js';

const P = (url, kind = 'token') => ({ kind, url, label: url });

test('push, back, forward: the route follows the history', () => {
  const r = createRoute();
  const a = r.push(P('/', 'home')), b = r.push(P('/t/A')), c = r.push(P('/t/A?tf=1h&at=1', 'candle'));
  assert.equal(r.at, 2); assert.equal(r.prev().url, '/t/A');
  assert.equal(r.moveTo(a.z).url, '/'); assert.equal(r.at, 0);
  assert.equal(r.next().z, b.z);
  // a new place from the past drops the steps after it
  r.push(P('/w/W', 'wallet'));
  assert.deepEqual(r.steps.map(s => s.url), ['/', '/w/W']);
  assert.equal(r.find(c.z), -1);
  assert.equal(r.moveTo(c.z), null);
});

test('replace keeps the step and its history id', () => {
  const r = createRoute();
  r.push(P('/t/A'));
  const c = r.push(P('/t/A?tf=1h&at=1', 'candle'));
  const d = r.replace(P('/t/A?tf=1h&at=2', 'candle'));
  assert.equal(d.z, c.z); assert.equal(r.steps.length, 2); assert.equal(r.here.url, '/t/A?tf=1h&at=2');
  // an empty route takes its first step
  const e = createRoute(); e.replace(P('/', 'home')); assert.equal(e.steps.length, 1); assert.equal(e.at, 0);
});

test('ids stay unique and the route stays bounded', () => {
  const r = createRoute();
  for (let k = 0; k < MAX_STEPS + 15; k++) r.push(P('/t/' + k));
  assert.equal(r.steps.length, MAX_STEPS); assert.equal(r.at, MAX_STEPS - 1);
  assert.equal(new Set(r.steps.map(s => s.z)).size, MAX_STEPS);
  assert.equal(r.here.url, '/t/' + (MAX_STEPS + 14));
});

test('the folded window: two before, the one after, the rest counted', () => {
  const r = createRoute();
  const z = ['/', '/t/A', '/t/A?c', '/w/W', '/t/B', '/t/B?c'].map(u => r.push(P(u)).z);
  assert.deepEqual(r.window(), { from: 3, to: 5, left: 3, right: 0 });
  r.moveTo(z[2]);
  assert.deepEqual(r.window(), { from: 0, to: 3, left: 0, right: 2 });
  r.restart(); assert.deepEqual(r.window(), { from: 0, to: -1, left: 0, right: 0 });
});

test('places are the same by address', () => {
  assert.ok(samePlace(P('/t/A'), P('/t/A')));
  assert.ok(!samePlace(P('/t/A'), P('/t/A?tf=1h&at=1')));
  assert.ok(!samePlace(null, P('/')));
});
