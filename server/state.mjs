/* What the server keeps across a restart: the day's credit count and the last
   candle city. Small JSON files in DATA_DIR, written whole and renamed into
   place, so a crash mid-write never leaves half a file. Best effort: a
   missing or read-only DATA_DIR only means a restart starts from zero, as it
   did before. Nothing here is user data. */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function makeState(dir, log = () => {}) {
  const file = name => join(dir, name);
  const failing = new Set();   // a folder that cannot be written is said once, not every minute
  let n = 0;                   // each save writes its own temporary file: two at once never mix
  return {
    async load(name) {
      try { return JSON.parse(await readFile(file(name), 'utf8')); } catch { return null; }
    },
    async save(name, value) {
      const tmp = file(`${name}.${process.pid}.${++n}.tmp`);
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(tmp, JSON.stringify(value));
        await rename(tmp, file(name));
        failing.delete(name);
      } catch (e) {
        await rm(tmp, { force: true }).catch(() => {});
        if (!failing.has(name)) log(`state: ${name} not saved (${e?.code || e?.name})`);
        failing.add(name);
      }
    },
  };
}
