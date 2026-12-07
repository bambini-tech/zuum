/* The repository's release rules: the version in package.json has its
 * section in CHANGELOG.md, which the release workflow publishes as the
 * release notes, and only that workflow may write.
 *
 *   node --test test/
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

test('the version has its release notes', async () => {
  const { notesFor } = await import('../scripts/release-notes.mjs');
  const v = JSON.parse(read('package.json')).version;
  assert.match(v, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('package-lock.json')).version, v, 'package-lock.json and package.json disagree');
  assert.ok(notesFor(v, read('CHANGELOG.md')), `CHANGELOG.md has no "## [${v}] - YYYY-MM-DD" section`);
  assert.equal(notesFor('9.9.9', '## [9.9.9] - 2026-01-01\n\n### Fixed\n- a\n\n## [9.9.8] - 2025-12-31\n- b\n'), '### Fixed\n- a');
  assert.equal(notesFor('9.9.9', '## [9.9.9] - 2026-01-01\n\n## [9.9.8] - 2025-12-31\n- b\n'), null, 'an empty section is no notes');
});

test('the changelog is newest on top, one section per version', () => {
  const heads = [...read('CHANGELOG.md').matchAll(/^## \[(\d+)\.(\d+)\.(\d+)\] - (\d{4}-\d{2}-\d{2})\s*$/gm)];
  assert.ok(heads.length > 0);
  const key = (h) => +h[1] * 1e6 + +h[2] * 1e3 + +h[3];
  for (let i = 1; i < heads.length; i++) {
    assert.ok(key(heads[i - 1]) > key(heads[i]), `${heads[i - 1][0]} must come before ${heads[i][0]}`);
    assert.ok(heads[i - 1][4] >= heads[i][4], `${heads[i - 1][0]} is dated before ${heads[i][0]}`);
  }
  // every other "## " line is a malformed version heading
  const bad = read('CHANGELOG.md').split('\n').filter(l => /^## /.test(l) && !/^## \[\d+\.\d+\.\d+\] - \d{4}-\d{2}-\d{2}\s*$/.test(l));
  assert.deepEqual(bad, []);
});

test('only the release workflow can write, and only tags and releases', () => {
  assert.match(read('.github/workflows/ci.yml'), /^permissions:\n {2}contents: read$/m);
  assert.doesNotMatch(read('.github/workflows/ci.yml'), /: write/);
  const rel = read('.github/workflows/release.yml');
  assert.match(rel, /^permissions:\n {2}contents: write$/m);
  assert.match(rel, /branches: \[main\]/);
  assert.match(rel, /--title "ZUUM \$V"/);
});
