#!/usr/bin/env node
/* Secret scan for ZUUM. No dependencies.

   GitHub's push protection knows many providers' keys but not CoinGecko's,
   and a leaked key takes the hackathon entry out. So this scan runs in CI on
   every change and, with `git config core.hooksPath .githooks`, before every
   local commit.

   node scripts/scan-secrets.mjs            every tracked file
   node scripts/scan-secrets.mjs --staged   only what is about to be committed

   A finding prints the file, the line and the kind of secret, never the
   value. A line that must contain a look-alike (a test fixture) can carry
   the marker `secret-scan:allow`. */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';

const RULES = [
  ['CoinGecko API key', /\bCG-[A-Za-z0-9]{20,}\b/],
  ['CoinGecko key in a header', /x-cg-(?:pro|demo)-api-key["']?\s*[:=,]\s*["'][A-Za-z0-9-]{10,}["']/i],
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Solana keypair (64-byte array)', /\[\s*(?:\d{1,3}\s*,\s*){63}\d{1,3}\s*\]/],
  ['Solana secret key (base58, 64 bytes)', /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{86,88}(?![1-9A-HJ-NP-Za-km-z])/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ['Railway or bearer token', /\b(?:railway|bearer)[_\s-]*(?:token)?["']?\s*[:=]\s*["'][A-Za-z0-9._-]{24,}["']/i],
  ['secret assigned in code', /\b(?:api[_-]?key|secret|password|passwd|token)\b["']?\s*[:=]\s*["'][^"'\s]{16,}["']/i],
];
// binary files only: an SVG is text and is read like any other file
const SKIP = [/^node_modules\//, /^dist\//, /^data\//, /\.(?:png|jpe?g|gif|webp|ico|woff2?|ttf|mp4|glb|gltf|wasm|lock)$/i, /^package-lock\.json$/, /^scripts\/scan-secrets\.mjs$/];
const ENV_FILE = /(^|\/)\.env(\.|$)/;

const staged = process.argv.includes('--staged');
const git = args => execFileSync('git', args, { encoding: 'utf8' });
const files = (staged ? git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']) : git(['ls-files'])).split('\n').filter(Boolean);

const found = [];
for (const f of files) {
  if (ENV_FILE.test(f) && !/env\.example$/.test(f)) { found.push([f, 0, 'an .env file is tracked']); continue; }
  if (SKIP.some(r => r.test(f))) continue;
  let text;
  try {
    text = staged ? git(['show', ':' + f]) : (existsSync(f) && statSync(f).isFile() ? readFileSync(f, 'utf8') : '');
  } catch { continue; }
  if (text.includes('\u0000')) continue;   // binary
  text.split('\n').forEach((line, i) => {
    if (line.includes('secret-scan:allow')) return;
    for (const [kind, re] of RULES) if (re.test(line)) { found.push([f, i + 1, kind]); break; }
  });
}

if (found.length) {
  console.error(`Secret scan: ${found.length} finding(s). Nothing is printed of the values.`);
  for (const [f, l, k] of found) console.error(`  ${f}${l ? ':' + l : ''}  ${k}`);
  console.error('Move the secret to .env or a Railway variable. If one was pushed, revoke it first.');
  process.exit(1);
}
console.log(`Secret scan: ${files.length} file(s), nothing found.`);
