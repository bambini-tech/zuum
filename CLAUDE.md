# ZUUM: working rules

ZUUM by DigitalDon: zoom into any Solana candle and see who moved it. Built
for Long Tail (CoinGecko API x Superteam, Analytics, Data & Media track).

## Product decisions (keep them)

- **Data only.** No wallet connection, no signing, no trading. A wallet is
  read through CoinGecko's wallet data, never connected.
- **The core:** home field → token card → Scan → chart in a glass window →
  anchor a candle → scroll in → the candle in 3D (Cinema), its wallets
  stacked as plates, its neighbours beside it, ‹ › to step. No replay: a
  candle opens complete.
- **Look:** DiDo's glass and water, in daylight. Ink on paper; colour only
  for buys/sells and PnL (soft mint and coral), the token's own colour in
  the water, and partner marks. Premium, clean, minimal.
- **Visibly DigitalDon:** the mark, "by DigitalDon", the footer.

## Security (do not loosen)

- The CoinGecko key lives in the server's environment only. It never reaches
  the page, a response, a log line or a commit. `scripts/scan-secrets.mjs`
  runs in CI and as the pre-commit hook (`git config core.hooksPath .githooks`).
- The server calls only the paths in `server/upstream.mjs` `ROUTES`. A new
  endpoint means a new route there, validated input, a cache time, and a test.
- Per-visitor limits and the daily credit cap stay on.
- The page loads nothing from outside: CSP `script-src 'self'`,
  `style-src 'self'`, `connect-src 'self'`. Token logos come through
  `/api/logo` from CoinGecko's image hosts only. No inline scripts or styles.
- Token names and symbols are chosen by whoever launches a token: always
  `textContent` or escaped, never raw HTML.
- No runtime dependencies. Adding one is a decision, not a convenience.

## Working

- `npm start` runs it; without `COINGECKO_API_KEY` it serves demo data.
- `npm test` before every push; CI's `checks` must be green to merge.
- `main` is protected: branches and pull requests only.
- `npm run probe` checks the live API's limits with the real key.

## Pull requests

- Every pull request gets a full description, in this order: what changed
  and why; the release (old -> new version); the changes in detail; how it
  was verified; what needs the owner.
- Descriptions are technical only. Never quote the owner's chat messages:
  no blockquotes, no quoted requests, no `(owner, date: "...")`. State the
  problem or the decision in plain words with its date instead, e.g.
  "Decided 2026-12-07: ..." or "Problem (2026-12-05): ...".
- The same holds for code comments and docs: a decision is stated plainly
  with its date, never as a quote.

## Versions and releases

- The version lives in `package.json` (and its lockfile) only. Every version
  bump gets its section in `CHANGELOG.md` in the same pull request: newest on
  top, `## [X.Y.Z] - YYYY-MM-DD` with `### Added/Changed/Fixed`, in plain
  words a user notices. `test/repo.test.mjs` fails without it.
- Merging a new version to `main` makes CI tag `vX.Y.Z` and publish the
  release "ZUUM X.Y.Z" with that section as its notes
  (`.github/workflows/release.yml`, `scripts/release-notes.mjs`). Never tag
  or release by hand.
- Only the release workflow writes (`contents: write`, tags and releases
  only); `ci.yml` stays read-only.
