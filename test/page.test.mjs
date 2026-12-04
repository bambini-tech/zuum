/* The page keeps the CSP's promises: no inline script, no inline style,
   nothing loaded from outside, and token text never reaches HTML raw. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../public/', import.meta.url);
const js = async () => {
  const out = [];
  for (const dir of ['js/', 'lib/']) for (const f of await readdir(new URL(dir, root))) if (f.endsWith('.js')) out.push([dir + f, await readFile(new URL(dir + f, root), 'utf8')]);
  return out;
};

test('index.html: no inline script or style, nothing from outside', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, 'inline <script>');
  assert.doesNotMatch(html, /<style/i, 'inline <style>');
  assert.doesNotMatch(html, /\sstyle=/i, 'style attribute');
  assert.doesNotMatch(html, /\son[a-z]+=/i, 'inline event handler');
  assert.doesNotMatch(html, /(src|href)="https?:\/\/(?!www\.coingecko\.com)/i, 'outside resource');
  assert.doesNotMatch(html, /@@MARK@@/);
});

test('scripts: no style attributes in templates, no eval, no outside fetches', async () => {
  for (const [name, src] of await js()) {
    assert.doesNotMatch(src, /style="/, `${name}: a style attribute would be dropped by the CSP`);
    assert.doesNotMatch(src, /\beval\(|new Function\(/, `${name}: eval`);
    assert.doesNotMatch(src, /fetch\(\s*['"`]https?:/, `${name}: fetch to outside`);
    assert.doesNotMatch(src, /\son[a-z]+="/, `${name}: inline handler`);
  }
});

test('scripts: token symbols and names are escaped in templates', async () => {
  for (const [name, src] of await js()) {
    // only lines that build HTML; toasts and titles are plain text
    for (const line of src.split('\n').filter(l => /<[a-z]/i.test(l))) {
      const raw = line.match(/\$\{\s*(t|h|it|s|w|A\.tok)\.(symbol|name)\s*\}/g);
      assert.equal(raw, null, `${name}: unescaped ${raw}`);
    }
  }
});
