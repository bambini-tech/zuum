# Security Policy

## Reporting a vulnerability

**Do not open a public issue for a security problem.**

Use GitHub's private reporting instead:
[**Report a vulnerability**](https://github.com/bambini-tech/zuum/security/advisories/new)
(Security → Advisories → Report a vulnerability). If that is unavailable,
contact the maintainer through the links on [digitaldon.net](https://digitaldon.net).

Please include what you did, what happened and what you expected. A
reproduction is worth more than a scanner's name. Expect a first answer within
a few days; ZUUM is a small project without an on-call rotation.

## What is in scope

- **The CoinGecko key.** Any way to read it, make the server leak it (a
  response, a log line, an error page), or use it from outside.
- **The server's proxy.** Reaching a CoinGecko path that is not on the
  allowlist, getting past the rate limits or a visitor's credit share, or
  making the server spend credits faster than its caps allow.
- **Injected content.** Token names, symbols and logos on Solana are chosen by
  whoever launches the token. Any way to make one run script, break the page or
  impersonate ZUUM's interface.
- **Wallets.** ZUUM never connects a wallet and never asks for a signature: a
  wallet is read by its public address, through CoinGecko's data. Anything
  that makes ZUUM ask for a connection or a signature is in scope.
- **Supply chain.** A dependency, build step or workflow that could ship code
  the maintainers did not write.

## Out of scope

- Findings from an automated scanner with no demonstrated impact.
- Rate limits being permissive by design.
- Anything that needs an already compromised GitHub, Railway or CoinGecko
  account.

## ZUUM's numbers are not a security boundary

ZUUM visualises market data. Its labels (whale, fresh wallet, top trader),
findings and ranges are its own reading of CoinGecko data, not financial
advice. Disagreeing with one is not a vulnerability. Making ZUUM show
*forged* data to someone else is.

## Operational notes

- Secrets live in Railway variables. `.env`, keys and recorded data are
  ignored by git (`.gitignore`), and CI scans every change for keys
  (`scripts/scan-secrets.mjs`).
- If a key ever leaks: revoke it in the CoinGecko dashboard first, then set
  the new one in Railway. Removing it from git history does not un-leak it.
- `main` is protected: no force pushes, no deletion, changes through pull
  requests with CI green.
