/* The trade recorder. For a few chosen tokens (RECORD_TOKENS) it reads the
   newest trades every few minutes and keeps every one it has not seen, so
   their candles stay complete at any age, past CoinGecko's 24-hour window.

   Files: DATA_DIR/trades/<mint>.jsonl, one trade a line, append only. On
   start each file is trimmed to the last KEEP_DAYS and loaded into memory,
   capped at MAX_PER_TOKEN trades per token. A read that comes back full of
   unseen trades means the interval was too long: the next one comes sooner. */
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tradesFrom, B58 } from './parse.mjs';

const KEEP_DAYS = 7;
const MAX_PER_TOKEN = 20_000;

export class Recorder {
  constructor({ get, dataDir, tokens, every, log = () => {}, now = () => Date.now() }) {
    this.get = get;
    this.dir = join(dataDir, 'trades');
    this.tokens = tokens.filter(m => B58.test(m));
    this.every = every * 1000;
    this.log = log;
    this.now = now;
    this.held = new Map();   // mint -> trades, newest first
    this.ids = new Map();    // mint -> Set of ids held
    this.timers = [];
  }

  file(mint) { return join(this.dir, `${mint}.jsonl`); }

  load() {
    mkdirSync(this.dir, { recursive: true });
    const cutoff = this.now() - KEEP_DAYS * 86_400_000;
    for (const mint of this.tokens) {
      let rows = [];
      if (existsSync(this.file(mint))) {
        for (const line of readFileSync(this.file(mint), 'utf8').split('\n')) {
          if (!line) continue;
          try { const t = JSON.parse(line); if (t && t.t >= cutoff && t.id) rows.push(t); } catch { /* a torn last line */ }
        }
      }
      rows.sort((a, b) => b.t - a.t);
      rows = rows.slice(0, MAX_PER_TOKEN);
      writeFileSync(this.file(mint), rows.slice().reverse().map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
      this.held.set(mint, rows);
      this.ids.set(mint, new Set(rows.map(r => r.id)));
    }
  }

  /** Trades held for `mint`, newest first ([] for a token not recorded). */
  read(mint) { return this.held.get(mint) || []; }

  async poll(mint) {
    const rows = tradesFrom(await this.get(`/onchain/networks/solana/tokens/${mint}/trades`), mint);
    const ids = this.ids.get(mint), fresh = rows.filter(r => !ids.has(r.id));
    if (fresh.length) {
      appendFileSync(this.file(mint), fresh.slice().reverse().map(r => JSON.stringify(r)).join('\n') + '\n');
      for (const r of fresh) ids.add(r.id);
      const all = fresh.concat(this.held.get(mint)).sort((a, b) => b.t - a.t).slice(0, MAX_PER_TOKEN);
      this.held.set(mint, all);
      if (ids.size > MAX_PER_TOKEN * 1.5) this.ids.set(mint, new Set(all.map(r => r.id)));
    }
    return { read: rows.length, fresh: fresh.length };
  }

  start() {
    if (!this.tokens.length) return;
    this.load();
    this.tokens.forEach((mint, k) => {
      let wait = this.every;
      const tick = async () => {
        try {
          const r = await this.poll(mint);
          // a full read with nothing seen before: trades were missed, so come back sooner
          wait = r.read >= 290 && r.fresh === r.read ? Math.max(60_000, wait / 2) : Math.min(this.every, wait * 1.25);
        } catch (e) {
          this.log(`recorder ${mint.slice(0, 6)}: ${e.code || e.status || e.message}`);
          wait = this.every;
        }
        this.timers[k] = setTimeout(tick, wait).unref();
      };
      this.timers[k] = setTimeout(tick, 2000 + k * 3000).unref();
    });
    this.log(`recorder: ${this.tokens.length} token(s), every ${this.every / 1000}s`);
  }

  stop() { this.timers.forEach(t => clearTimeout(t)); }
}
