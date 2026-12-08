# ZUUM by DigitalDon

**Zoom into any Solana candle and see who moved it.**

The home is a skyline of the last 24 hours of Solana: every tower one hourly
candle, built from CoinGecko's on-chain API. Hover a tower and press **Zuum
into the candle**, or find a token, open its chart, anchor any candle and
scroll in. The
candle opens in 3D with every wallet that traded it stacked inside: the side
that moved the price on top, biggest first. One sentence tells you what
happened ("3 wallets did 57% of the buying"). A click on a wallet shows who it
is, and one more click scans its whole Solana portfolio.

A new DigitalDon product, built for **Long Tail**, the Solana hackathon by
CoinGecko API and Superteam (1 to 15 December 2026), in the **Analytics, Data
& Media** track. ZUUM was started on 1 December 2026 and everything in this
repository was built during the hackathon.

Live at [zuum.digitaldon.net](https://zuum.digitaldon.net).

![The discovery field: Solana tokens as bubbles, sized by liquidity, ringed by 24 h buyers against sellers](docs/1-home.webp)

## What you can do with it

1. **The candle city.** The home opens on a skyline of the last 24 hours of
   Solana, built on ZUUM's server from CoinGecko's on-chain API and rebuilt
   every 30 minutes:
   - ZUUM takes the 30 busiest pools from CoinGecko's Trending and Long tail
     lists and reads their hourly candles. Every hour keeps its two
     strongest rises, which stand as towers, and its two strongest falls,
     which hang below the waterline. Height is the move, width the volume.
     The rest of the hours stand faint behind them.
   - The six biggest candles of the day are read **trade by trade** before
     anyone clicks: their hover card already says who moved them ("3 wallets did
     57% of the buying"), with CoinGecko's names for the wallets, and boats
     on the water mark trades over $10K.
   - Hover a tower and scroll in: it anchors and the city zooms toward
     it. Past the push the camera flies on by itself, the city dissolves,
     and the tower grows into the candle in 3D, as a candle on the chart
     does.
   - Click a tower and the token card opens, with one more button on top:
     **Zuum into the candle** opens the chart straight into that candle in
     3D. **Open chart** opens the chart as before.
   - While a build runs, the DigitalDon mark fills in the middle and says
     which step the server is on (the pools, the hourly candles, the trades
     of the biggest candles), with the real progress.
   - The line under the city says what it was built from (pools, charts,
     trades read). Click it for the CoinGecko endpoints behind each step.
   - **Skyline / Field** at the top right switches to the bubble field
     below; ZUUM remembers the choice.
2. **Discover.** The field is one organic field of every token ZUUM reads
   from CoinGecko's Trending, Top (the 100 biggest Solana tokens by market
   cap, CoinGecko's own ranking and rank numbers, stablecoins left out), New,
   Long tail (pools that pass `good_gt_score`) and Gainers lists. The list
   you pick is lit as glass bubbles; everything else floats faint around
   it, so picking another list lights another part of the same field.
   - A bubble's size is its liquidity. Its ring shows the last 24 hours of
     traders: mint for buyers, coral for sellers.
   - Height is the day: risers float up, fallers sink. The field drifts
     slowly.
   - The ones that stand out are in the spotlight, with a halo and a tag:
     **HOT** for the lit tokens whose 24 h volume turned over their
     liquidity the most, **NEW** for the youngest pools. The hover card
     says why.
   - Hover a bubble for the chart in miniature: the same candles, in the
     same timeframe, that Open chart opens with. Pointing at a row of the list
     lights its bubble.
   - Scroll or pinch to zoom into the field (the faint ones show their
     names and the day's change as you come closer), drag to move around
     it. Search by name, symbol or mint, or paste a wallet address.
   - **Pulse** reads the picked list as a whole: its 24 h volume and
     liquidity, how many tokens are up or down on the day, buys against
     sells, and its biggest move, most turnover and youngest pool.
3. **Check the token.** Its card shows the price, the chart in miniature, its short- and long-term scores in one line,
   market cap, liquidity, volume, age, holders, GT score, the share held by the top 10 holders, and whether the
   mint and freeze authorities are still active.
4. **Open chart.** The chart opens in a glass window. It works like any chart:
   scroll to zoom, drag to pan, pinch on a phone, 1M / 5M / 15M / 1H / 4H /
   1D. The window takes on the token's colours, read from its logo.
   **The technical read** (TA, on by default) sits beside the chart, on two
   horizons side by side, like DigitalDon's analyzer. Each has its own
   score from 0 to 100 and verdict, and its own zones:
   - **Short term** (hours to days), read from hourly candles: an **entry
     zone** at the nearest support and an **exit zone** at the nearest
     resistance of the last 72 hours, with the upside, reward against risk
     and the price that invalidates the setup. Where that range is under
     3 %, it says there is no short-term trade rather than invent one.
   - **Long term** (weeks to months), read from daily candles: an entry at
     the deepest support of the series and a target at the levels where
     price turned before (past the chart high when nothing is overhead).

   Pick a horizon and its zones are drawn on the chart, whatever timeframe
   it shows. Each score is weighted from eleven signals (RSI, Stoch RSI,
   MACD, Bollinger bands, EMA 20/50/200 and their crosses, the long and
   recent trend, volume pace, 24 h buyers against sellers, chart patterns,
   RSI divergence); a young token is read more from its flow, an old one
   more from its chart. A token too young for daily candles is read from
   4H ones, one too young for hourly from 15M.

   ZUUM's own engine (`public/js/ta.js`), written for ZUUM from scratch and
   tested in `test/ta.test.mjs`. It reads the same cached candles the chart
   uses. A read, not advice.
5. **Anchor a candle and scroll in.** A click picks one candle, its body and
   wicks only. Scrolling in then closes in on that candle, and past the last
   step it opens. In a hurry: double-click a candle, press Enter, tap **Open
   candle**, or **Busiest candle** to go straight to the candle with the most
   volume on the chart. Any candle opens, however old: ZUUM reads every
   trade inside it from CoinGecko when you anchor it.
6. **Look inside.** The candle stands in glass, full screen. Every wallet that
   traded it is a plate (or a column): buys and sells split, sized by USD.
   - The subtitle gives the finding.
   - The ring shows how much of the candle's volume is drawn.
   - The two candles on each side stand at their real price level. ‹ › or the
     arrow keys step through them without zooming out.
7. **Meet the wallet.** Its card shows:
   - CoinGecko's name for the address, when it has one (an exchange, a pool,
     a known trader);
   - ZUUM's labels: whale, top trader #n, holder %, busy, both sides;
   - what it did in this candle and its share of that side;
   - its realised PnL in the token, when CoinGecko lists it as a top trader;
   - how many candles it traded.

   **Follow** keeps the wallet under **Wallets** on the home page, next to
   the watchlist, with its label and last scanned value: one click scans it
   again. Rings mark every candle a followed wallet traded, on every chart.
   Follow works from a candle's wallet card and from the wallet scan.
   **Nicknames:** the pencil next to a wallet's address names it ("Smart
   money", "Dev wallet"). Following a wallet asks for one. The name stands in
   for the address everywhere: the Wallets list, the wallet scan, the
   candle's wallet card and the labels on the 3D plates. Like the watchlist,
   nicknames stay in your browser.
8. **Scan the wallet.** Above, the wallet in six figures: value, open and
   closed PnL, the share of closed tokens in profit, tokens traded and its
   age. Below, one screen of tiles:
   - **The stack**: the holdings as 3D plates with their logos, tinted by
     profit or loss.
   - **Allocation**: a ring of the seven largest holdings and the rest, with
     each one's share.
   - **Best and worst open**: the positions furthest up and furthest down.
   - **Holdings** as cards (value, share, open PnL), sorted by value or by
     PnL, twelve at first and all on request.
   - **Latest swaps.**
   Click a holding to open its chart. A wallet opened from a candle closes
   back onto that candle.
9. **Find your way back.** Every place you visit is one step of your
   **route**: the home page, a chart, a candle, a wallet. The route pill in
   the top bar shows where you are and where you came from. Click a step and
   that place comes back as you left it, the candle open, the wallet on top.
   The browser's back and forward buttons walk the same steps.
10. **Share a candle.** Every opened candle has its own link, which opens
   straight into that candle. **Share** makes a picture of it for a post: the
   3D candle, its finding, buys against sells, the DigitalDon mark and
   CoinGecko's credit. The picture is drawn in the browser; nothing is
   uploaded. Posted on X, Telegram or Discord, a candle link unfurls with the
   candle's finding as its description.

| The chart, a candle anchored | Inside the candle, a wallet picked |
|---|---|
| ![The chart window with one candle anchored](docs/2-chart.webp) | ![The candle in 3D with its wallets stacked as plates, and a wallet's card](docs/3-candle.webp) |

![A wallet scan: holdings stacked by value and tinted by PnL, KPIs, latest swaps](docs/4-wallet.webp)

*Screenshots run on ZUUM's demo data (see Setup): fictional tokens and
wallets in the live data's exact shapes.*

## How CoinGecko API is used

All market and onchain data in ZUUM comes from CoinGecko's API (Analyst plan,
onchain endpoints on the `solana` network). The browser never calls CoinGecko
and never sees the key. It talks to ZUUM's own server, which calls only the
routes on an allowlist (`server/upstream.mjs`), caches every answer, and
spends from a daily credit budget.

| Endpoint | What it drives in ZUUM |
|---|---|
| `/onchain/networks/solana/trending_pools`, `/new_pools` | The Trending and New lists and the field's bubbles, including the 24 h buyers and sellers behind each ring |
| `/onchain/pools/megafilter` (`networks=solana`, `checks=good_gt_score`, liquidity, volume, age and activity floors) | The Long tail list. Gainers ranks the Trending and Long tail tokens by 24 h change. |
| `/coins/markets` (`category=solana-ecosystem`, `order=market_cap_desc`) | The Top list: the biggest Solana tokens as CoinGecko ranks them, with their rank, price, market cap and 24 h change. Kept ten minutes. |
| `/coins/list` (`include_platform=true`) | Each Top coin's Solana mint, so it opens like any other token. Read once a day. |
| `/onchain/search/pools` | Search by name or symbol |
| `/onchain/networks/solana/tokens/multi/{mints}` | Logos for a whole list in one call: the field, search, and a scanned wallet's holdings and swaps. For Top, with `include=top_pools`, the on-chain side of the first 30 in the same call: liquidity, top pool, buyers and sellers. A logo's two main colours tint the water and the window behind its chart. |
| `/onchain/networks/solana/tokens/{mint}` (`include=top_pools`) | The token card and the window's header: price, 24 h change, liquidity, volume, market cap |
| `/onchain/networks/solana/tokens/{mint}/info` | Safety facts: GT score, mint and freeze authority, top-10 holder share |
| `/onchain/networks/solana/tokens/{mint}/ohlcv/{minute,hour,day}` | The candles: 1M, 5M, 15M (minute × 1, 5, 15), 1H, 4H and 1D, 200 each; also the hover card's and token card's chart in miniature, and the technical read (worked out in the page from these same candles) |
| `/onchain/networks/solana/tokens/{mint}/trades/range` (`from`, `to`, `cursor`, `per_page=300`) | **Everything inside one candle.** When a candle is anchored, ZUUM reads every trade between its open and its close, page after page with CoinGecko's cursor. A candle busier than that keeps its newest pages plus every trade over $500 (`trade_volume_in_usd_greater_than`). Closed candles never change, so a read is kept for six hours. |
| `/onchain/networks/solana/pools/{pool}/trades/range` | Fallback for the above, on the token's top pool |
| `/onchain/networks/solana/tokens/{mint}/trades` | The token's newest trades, and every trade over $500, read with the chart: the dots under the chart's candles, Follow, and the busiest candle |
| `/onchain/networks/solana/pools/{pool}/trades` | Fallback for the above, on the token's top pool |
| `/onchain/networks/solana/tokens/{mint}/top_traders` (`include_address_label`) | The "Top trader #n" label, CoinGecko's name for the address, and a wallet's realised PnL in the token |
| `/onchain/networks/solana/tokens/{mint}/top_holders` | The "Holds n%" label |
| `/onchain/wallets/{wallet}/balances?networks=solana` | The wallet scan's holdings, already priced |
| `/onchain/wallets/{wallet}/pnl?networks=solana` | Open and closed PnL, per token and in total |
| `/onchain/networks/solana/wallets/{wallet}/trades` | The wallet's latest swaps |
| `/key` | The server's own credit check (`npm run probe`) |

**The candle city.** The home's skyline is the same API put together on the
server (`server/city.mjs`), so one build serves every visitor:

1. `trending_pools` and `megafilter`: the pools. The 30 with the most 24 h
   volume stand in the city; stablecoins and SOL are left out.
2. `tokens/{mint}/ohlcv/hour`: their last 24 hourly candles, 30 reads. Each
   hour keeps its two strongest rises and two strongest falls (at least
   1.5 % and $2K traded).
3. `tokens/{mint}/trades/range`: every trade of the day's six biggest
   candles (four rises, two falls, one per token, at least $20K traded),
   page by page, the same read that opens a candle.
4. `top_traders` and `top_holders`: CoinGecko's names for the wallets that
   moved them.

A build costs about 30 to 75 credits (the lists and the wallet names are
often already cached by people's own scans). It is kept 30 minutes and
rebuilt only when someone opens the home page, and while it is rebuilt the
last one is served, so the worst case is about 3,600 credits a day, inside
`DAILY_CREDIT_CAP`. The page itself says what each build read and from which
endpoints.

**Coverage.** Any candle on the chart opens: its trades are read for its own
time range. The ring in every candle shows how much of its CoinGecko volume
the drawn trades account for, and whether every trade is held or, for a
candle busier than `CANDLE_PAGES` × 300 trades, the newest plus every big one.
The server can also record trades for chosen tokens (`RECORD_TOKENS`).

**ZUUM's own reading.** The finding sentence, the labels (whale, busy, both
sides, top trader, holder) and the profit share are ZUUM's computations on
CoinGecko data, not CoinGecko fields. The app says so wherever they appear.
CoinGecko is credited in the footer, on the token card, under each candle and
in the wallet scan.

## How Solana is used

ZUUM is built entirely on Solana onchain data:

- **Every token** is a Solana mint. Every chart is that mint's onchain OHLCV
  across its pools.
- **Every piece inside a candle is a Solana wallet**: the signer of real swaps
  on Solana DEXs, read from onchain trades.
- **Every wallet** can be scanned as a Solana account: its SPL holdings, its
  PnL per token, its swaps. A link opens it on Solscan.
- **Safety facts** come from the mint itself: mint authority, freeze authority,
  holder concentration.

ZUUM is **read-only on purpose**: no wallet connection, no signing, no
transactions. Anyone can look inside any candle and any wallet without
connecting anything.

## Setup

You need Node 22 or newer. ZUUM has no runtime dependencies.

```bash
git clone https://github.com/bambini-tech/zuum.git
cd zuum
cp env.example .env              # add your COINGECKO_API_KEY
npm start                        # http://localhost:3000
```

Without a key, ZUUM runs on generated **demo data**: fictional tokens and
wallets in exactly the live shapes, marked "Demo data" in the app. With a key,
`npm run probe` checks the live API once (about a dozen credits, the key is
never printed).

`env.example` lists every setting:

| Variable | What it does |
|---|---|
| `COINGECKO_API_KEY` | Your CoinGecko key (Analyst plan). Server-side only. |
| `COINGECKO_BASE` | API host (`https://pro-api.coingecko.com/api/v3`) |
| `PORT` | Port to listen on |
| `PUBLIC_ORIGIN` | ZUUM's public address, for link previews |
| `DATA_DIR` | Where recorded trades are kept (a volume in production) |
| `RECORD_TOKENS`, `RECORD_INTERVAL_S` | Mints whose trades are recorded, and how often |
| `DAILY_CREDIT_CAP`, `RATE_PER_MINUTE`, `WALLET_PER_MINUTE` | Spending guards: credits a day, requests per visitor a minute |
| `BIG_TRADE_USD` | Size floor of the big-trades read |
| `TOP_CATEGORY` | CoinGecko category the Top list ranks (default `solana-ecosystem`) |
| `CANDLE_PAGES`, `CANDLE_PER_MINUTE` | Pages of 300 trades read for one candle (default 4), and candles opened per visitor a minute |
| `TRUST_PROXY` | Behind a proxy (Railway): read the visitor's IP from it |

For development:

```bash
npm test                              # unit, server and page tests
npm run dev                           # restart on change
git config core.hooksPath .githooks   # secret scan before every commit
```

**Deploy.** ZUUM runs on Railway with `railway.json`: start command
`npm start`, health check `/health`. Set the variables above in Railway and
mount a volume at `DATA_DIR` for the recorder.

## Security

- **The key stays on the server.** The browser talks only to ZUUM's server,
  which adds the key in a header for allowlisted routes only, and never logs it
  or returns it.
- **Spending is capped:** per-visitor rate limits, a daily credit cap, and
  shared caches with in-flight deduplication.
- **Strict content security policy:** the page runs only its own scripts and
  styles and talks only to its own server. Token logos come through ZUUM's
  server, from CoinGecko's image hosts only.
- **Token text is never trusted:** names and symbols are always escaped.
- **Leak checks:** a secret scan runs in CI and before every commit, and tests
  hold the page to the policy.
- **Releases are made by CI:** a new version on `main` gets its `vX.Y.Z` tag
  and a GitHub release with that version's notes from [`CHANGELOG.md`](CHANGELOG.md).

To report a vulnerability, follow [SECURITY.md](SECURITY.md) (private
reporting).

## Layout

```
server/     node:http server: API routes, CoinGecko allowlist, cache, limits, recorder, link previews, demo data, the candle city (city.mjs)
public/     the app: index.html, css/, js/ (city, field, chart, ta, cinema, wallet, share, water), lib/ (inside.js, link.js, route.js, time.js)
test/       node --test: parsing, limits, server, the candle city, times, the candle reading, the technical read, the route, the page
scripts/    probe (live API check), scan-secrets
```

---

A [DigitalDon](https://digitaldon.net) product · Data provided by
[CoinGecko](https://www.coingecko.com/en/api) · MIT licence
