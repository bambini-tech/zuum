import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, span } from '../public/lib/time.js';

const NOW = Date.UTC(2026, 11, 8, 12), s = n => NOW - n * 1000, m = n => s(n * 60), h = n => m(n * 60), d = n => h(n * 24);

test('ago: whole units, switching where people switch', () => {
  assert.equal(ago(s(20), NOW), 'just now');
  assert.equal(ago(s(59), NOW), 'just now');
  assert.equal(ago(s(60), NOW), '1m ago');
  assert.equal(ago(m(15), NOW), '15m ago');
  assert.equal(ago(m(59.9), NOW), '59m ago');
  assert.equal(ago(m(60), NOW), '1h ago');
  assert.equal(ago(m(68), NOW), '1h ago');
  assert.equal(ago(m(84), NOW), '1h ago');
  assert.equal(ago(m(125), NOW), '2h ago');
  assert.equal(ago(h(23.9), NOW), '23h ago');
  assert.equal(ago(h(24), NOW), '1d ago');
  assert.equal(ago(h(47), NOW), '1d ago');
  assert.equal(ago(d(29), NOW), '29d ago');
  assert.equal(ago(d(30), NOW), '1mo ago');
  assert.equal(ago(d(400), NOW), '1y ago');
  assert.equal(ago(NOW + 5000, NOW), 'just now');   // a clock a little ahead
  assert.equal(ago(undefined, NOW), '–');   // no time known says so
  assert.equal(ago(null, NOW), '–');
  assert.equal(ago(NaN, NOW), '–');
});

test('span: an age on a card, in the same units', () => {
  assert.equal(span(s(10), NOW), '1m');
  assert.equal(span(m(84), NOW), '1h');
  assert.equal(span(h(36), NOW), '1d');
  assert.equal(span(d(263.7), NOW), '263d');
  assert.equal(span(undefined, NOW), '–');
  assert.equal(span(null, NOW), '–');
  assert.equal(span(d(365 * 1.46), NOW), '1.4y');
});
