<h1 align="center">ZUUM by DigitalDon</h1>

<p align="center"><b>Zoom into any Solana candle and see who moved it.</b></p>

<p align="center">
  <a href="https://zuum.digitaldon.net"><img alt="Live at zuum.digitaldon.net" src="https://img.shields.io/badge/live-zuum.digitaldon.net-000000?style=flat-square"></a>
  <a href="#how-coingecko-api-is-used"><img alt="Powered by the CoinGecko API" src="https://img.shields.io/badge/powered_by-CoinGecko_API-8DC63F?style=flat-square&logo=coingecko&logoColor=white"></a>
  <img alt="Solana on-chain data" src="https://img.shields.io/badge/Solana-on--chain_data-000000?style=flat-square&logo=solana&logoColor=white">
  <img alt="Long Tail hackathon, Analytics, Data and Media" src="https://img.shields.io/badge/Long_Tail-Analytics%2C_Data_%26_Media-000000?style=flat-square">
  <img alt="Node 22, zero runtime dependencies" src="https://img.shields.io/badge/Node_22-zero_dependencies-000000?style=flat-square&logo=nodedotjs&logoColor=white">
</p>

<p align="center">
  <a href="https://zuum.digitaldon.net"><b>Open ZUUM</b></a> ·
  <a href="#how-coingecko-api-is-used">How it uses CoinGecko</a> ·
  <a href="#see-it-work">See it work</a> ·
  <a href="#gallery">Gallery</a> ·
  <a href="#setup">Run it yourself</a>
</p>

<p align="center">
  <img src="docs/zuum-dive.webp" width="100%" alt="Recording: the live skyline of Solana candles. The pointer rests on a tower, the page scrolls in, the camera flies into the candle and the candle opens in 3D with every wallet that traded it stacked inside as plates.">
</p>
<p align="center"><sub>Recorded on zuum.digitaldon.net, 9 December 2026, with live CoinGecko data. Scroll in over a tower and the camera flies into its candle.</sub></p>

A price chart tells you **that** a candle moved. ZUUM tells you **who** moved
it. The home is a skyline of the last 24 hours of Solana, every tower one
hourly candle. Scroll in over a tower, or open any token's chart and anchor
any candle, and that candle opens in 3D with every wallet that traded it
stacked inside: the side that moved the price on top, biggest first. One
sentence says what happened ("3 wallets did 53% of the buying"). A click on a
wallet shows who it is, and one more click scans its whole Solana portfolio.

Then follow the money. Beside the candle, the wallet's **trail**: every buy
and sell it made in the token, in this candle, on this chart or as far back
as CoinGecko goes, on a strip of the chart and in one factual line ("Bought
$8.13K, sold $20.7K: first sell 6.7 h after the first buy"). A wallet that
bought and sold inside the same candle is joined across it. Follow a wallet
and every chart you open lights up the candles it traded, so a pattern
across tokens shows itself: the wallet that calls a token and sells into the
buying is there to see, in the same candle.

Every number on screen comes from the **CoinGecko API**: 19 of its endpoints,
one key, no other data source. ZUUM is read-only on purpose: no wallet
connection, no signing, no transactions.

A new DigitalDon product, built for **Long Tail**, the Solana hackathon by
CoinGecko API and Superteam (1 to 15 December 2026), in the **Analytics, Data
& Media** track. ZUUM was started on 1 December 2026 and everything in this
repository was built during the hackathon.

## How CoinGecko API is used

ZUUM is a lens on CoinGecko's on-chain API. There is no indexer, no RPC
node, no DEX program parsing and no database of trades behind it: the
skyline, the charts, every trade inside a candle, the names of the wallets
and the wallet scans are all CoinGecko answers, read on demand and shaped by
ZUUM. The live site runs on the Analyst plan.

```mermaid
flowchart LR
  B["Browser<br/>no key · loads only its own scripts"] -->|"/api/…"| S["ZUUM server<br/>route allowlist · shared cache<br/>per-visitor limits · daily credit cap"]
  S -->|"API key in a header"| CG[("CoinGecko API")]
  CG --- O["On-chain DEX data<br/>trending · new · megafilter · search<br/>OHLCV · trades/range · token info"]
  CG --- T["Who traded<br/>top_traders with address labels<br/>top_holders"]
  CG --- W["Wallets<br/>balances · pnl · trades"]
  CG --- A["Aggregator<br/>coins/markets · coins/list"]
```

### What the API makes possible

| CoinGecko gives | ZUUM turns it into |
|---|---|
| **`trades/range`** with a cursor, a time range and `trade_volume_in_usd_greater_than` | **Every trade inside one candle**, of any age. ZUUM reads a candle's own time range page by page, and for a candle too busy to read whole it keeps the newest pages plus every trade over $500. Each trade's signer becomes a plate in the 3D candle. Without this endpoint, the core of ZUUM would need its own Solana indexer. |
| **`top_traders`** with `include_address_label`, and **`top_holders`** | **Who the wallets are**: CoinGecko's name for an address (an exchange, a pool, a known trader), "Top trader #n" with its realised PnL in the token, "Holds n%". |
| **Wallet `balances`, `pnl` and `trades`** on Solana | **A whole wallet scan in three parallel calls**: holdings already priced, open and closed PnL per token, the latest swaps. No price lookups of ZUUM's own. |
| **Wallet `trades`** with its `token` filter and cursor | **A wallet's trail in one token**: every buy and sell of one wallet in the token on screen, up to 900 trades in three pages of 300, newest first. It feeds the history beside an opened candle and lights up the candles a followed wallet traded on any chart. Without it, ZUUM could only find a wallet in the trades it already held. |
| **`trending_pools`**, **`new_pools`**, **`megafilter`** with `good_gt_score`, **`coins/markets`** for `solana-ecosystem` | **Discovery with a quality bar**: Trending, New, Long tail (pools that pass CoinGecko's GT score check with liquidity, volume, age and activity floors), Top (CoinGecko's own ranking) and Gainers. |
| **OHLCV** on minute, hour and day | **The chart** in six timeframes, the miniature charts, the skyline's hourly towers and ZUUM's technical read, all from the same cached candles. |
| **Token `info`** | **Safety facts** on every card: GT score, mint and freeze authority, top-10 holder share, holders. |
| **`tokens/multi`** with `include=top_pools` | **30 tokens in one call**: logos for whole lists and wallets, and the on-chain side of the Top list. A logo's colours tint the water behind its chart. |
| **`coins/list`** with `include_platform` | **One identity for every token**: a Top coin from the aggregator opens by its Solana mint, like any on-chain token. |

### The skyline is one CoinGecko pipeline

The home is built on the server from four endpoints in a row, so one build
serves every visitor. A build at 13:01 UTC on 9 December 2026 read
**30 pools · 30 hourly charts · 7,494 trades** inside the six biggest
candles of the day, and the page says so under the city (click the line for
the endpoints behind each step).

```mermaid
flowchart LR
  P["trending_pools + megafilter<br/>the 30 busiest pools"] --> C["ohlcv/hour<br/>24 hourly candles each"]
  C --> K["each hour: 2 strongest rises<br/>and 2 strongest falls"]
  K --> R["trades/range<br/>every trade of the<br/>6 biggest candles"]
  R --> N["top_traders + top_holders<br/>names for the wallets"]
  N --> City["the skyline<br/>towers · findings · boats for trades over $10K"]
```

### Built to spend credits well

- **Shared cache, per question.** Every answer is kept for as long as it can
  stay true: a closed candle's trades six hours (they never change), lists
  five to ten minutes, a token card five minutes, hourly candles one minute,
  the mint map a day. One visitor's read serves the next.
- **No duplicate reads.** Requests in flight are shared, a stale skyline is
  served while the next one builds, and a failed read is remembered for a
  moment (a token CoinGecko does not know for ten minutes), so a miss or an
  outage is not asked for again on every request.
- **Batches over loops.** `tokens/multi` prices and draws 30 tokens in one
  call; the wallet scan's three reads run side by side.
- **Guards.** Only the routes on an allowlist can be called. Each visitor has
  a rate limit and a share of the credits (1,000 an hour, 3,000 a day; cached
  answers are free). The share binds once half the day is spent: on an
  ordinary day people behind one address (an office, a venue) never stop each
  other, and on a busy one no single visitor can spend the rest of the day. A
  daily credit cap (`DAILY_CREDIT_CAP`) stops spending before the plan does,
  and its last tenth is kept for what every visitor shares, the skyline and
  the lists. A skyline build costs about 30 to 75 credits.
- **Half answers are never kept as whole ones.** A read that was refused or
  failed halfway (a candle without its big trades, a token without its
  safety facts) is kept a minute at most and read again, never for hours.
- **Light on the wire.** Answers and files are compressed (brotli or gzip),
  and a file that has not changed is a 304.
- **The key never leaves the server.** The browser talks only to ZUUM, and
  the key is never logged, returned or committed.

### Every endpoint ZUUM calls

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
| `/onchain/networks/solana/wallets/{wallet}/trades` | The wallet's latest swaps; with `token={mint}` and the cursor, its whole trail in one token (up to 900 trades). Asked without a range, CoinGecko answers the last 7 days, so ZUUM walks back from there in 6-day `from`/`to` windows, about 90 days for a wallet's history and as far as the chart reaches for the follow rings, and says under the list how far back the answer reaches: the history beside an opened candle, and the candles of each followed wallet (at most 12) on every chart. Kept two minutes, shared by every visitor. |
| `/key` | The server's own credit check (`npm run probe`) |

**The skyline in detail** (`server/city.mjs`):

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

## See it work

The recordings are real sessions on the live site, with live
CoinGecko data, at their real speed.

### 1. From the skyline into a candle

The recording at the top. **Hover** a tower of the skyline: its card already
says who moved the candle, because the six biggest candles of the day are
read trade by trade before anyone clicks. **Scroll in** over it: the tower
anchors, the city zooms toward it, the camera flies on by itself, the city
dissolves and the tower grows into the candle in 3D. ‹ › step to its
neighbours.

*CoinGecko behind it:* `trending_pools`, `megafilter` and `ohlcv/hour` for
the city, `trades/range` for the candle, `top_traders` and `top_holders` for
the names.

### 2. Check a token, read its chart, zoom into a candle

<p align="center">
  <img src="docs/zuum-chart.webp" width="100%" alt="Recording: a tower is clicked and the token card opens with its facts and a miniature chart. Open chart opens the chart window with the technical read beside it; the pointer glides across the candles, anchors one, and scrolling in closes in on that candle until it opens in 3D.">
</p>

1. **Click a tower** (or a bubble, a row of the list, a search result): the
   token card shows price, market cap, liquidity, volume, age, holders, GT
   score, top-10 share, mint and freeze authority, the chart in miniature and
   the technical read in one line.
2. **Open chart**: the chart in a glass window, 1M to 1D, tinted by the
   token's own colours, with ZUUM's technical read beside it (short and long
   term, each with a score, a verdict and entry and exit zones).
3. **Anchor a candle and scroll in.** A click picks one candle; scrolling in
   closes in on it, and past the last step it opens. Every trade inside it is
   read from CoinGecko the moment it is anchored, however old the candle is.

*CoinGecko behind it:* `tokens/{mint}` and `info` for the card, `ohlcv` for
the chart, `tokens/{mint}/trades` for the big-trade dots, `trades/range` for
the candle.

### 3. Pick a wallet, scan it

<p align="center">
  <img src="docs/zuum-wallet.webp" width="100%" alt="Recording: inside a 3D candle, the pointer picks a wallet's plate and its card opens with what it did in this candle. Scan wallet opens the wallet scan: value, open and closed PnL, the holdings stacked in 3D, an allocation ring, holdings as cards and the latest swaps.">
</p>

1. **Click a plate**: the wallet's card says what it did in this candle, its
   share of that side, CoinGecko's name for it, its rank among the token's
   top traders and its realised PnL in the token.
2. **Scan wallet**: value, open and closed PnL, the share of closed tokens in
   profit, tokens traded and age, then the holdings stacked in 3D, an
   allocation ring, best and worst open positions, every holding as a card
   and the latest swaps. Click a holding to open its chart.
3. **Follow** keeps the wallet on the home page; rings then mark every candle
   it traded, on every chart.

*CoinGecko behind it:* wallet `balances`, `pnl` and `trades`, three calls
side by side, and `tokens/multi` for the holdings' logos.

### 4. Follow the money: a wallet's trail

The deep dive, for when one wallet's move raises a question.

1. **Click a plate**: the wallet's history opens on the left of the candle,
   its card on the right. **This candle**, **Whole chart** or **All**:
   every buy and sell of that wallet in the token, with time, size and
   price, its trades dotted on a strip of the chart (mint for buys, coral
   for sells), and the totals: bought, sold, average prices, sold minus
   bought.
2. **One line says what it did**, as facts: "Bought $8.13K, sold $20.7K:
   first sell 6.7 h after the first buy. Took out $12.5K more than it put
   in." ZUUM names what happened and when, never a motive.
3. **Click any trade** in the list: the candle it happened in opens, the
   same wallet still selected. Step through a wallet's whole story candle by
   candle.
4. **Both sides of one candle.** A wallet that bought and sold inside the
   same candle is joined across it: both its plates outlined and linked,
   "same wallet", and its card says what it did on the other side and the
   difference. Under the finding, **⇄ n wallets bought and sold in this
   candle** steps through them.
5. **Follow** a wallet (a caller, a whale, a dev) and open any chart: ZUUM
   reads each followed wallet's trades in that token and rings the candles
   they traded. **◎ n followed wallets traded …** opens those candles one by
   one, newest first, with the wallet selected and its history open. The
   more wallets you follow, the more patterns show across tokens.

*CoinGecko behind it:* wallet `trades` with its `token` filter, page by page
with the cursor (one call for most wallets), kept two minutes and shared, so
the next visitor's look is free.

## Gallery

| The skyline, a tower hovered | The token card |
|---|---|
| ![The home skyline: 24 hours of Solana candles as towers rising above and hanging below a waterline, with a tower's hover card saying a crowd of 398 wallets bought](docs/1-skyline.webp) | ![The token card over the skyline: price, miniature chart, technical read, market facts, safety facts, and the Zuum into the candle button above Open chart](docs/2-card.webp) |
| **The chart, a candle anchored** | **Inside the candle** |
| ![The chart window with the technical read beside it, its entry and exit zones drawn, and one candle anchored](docs/4-chart.webp) | ![The candle in 3D: buys and sells stacked as plates, biggest first, its neighbours at their real price level, and the finding underneath](docs/5-candle.webp) |
| **A wallet picked** | **The bubble field** |
| ![A wallet's card inside the candle: bought in this candle, share of the buying, trades, realised PnL in the token](docs/6-wallet-card.webp) | ![The Field view: tokens as glass bubbles sized by liquidity and ringed by buyers against sellers, the HOT ones in the spotlight](docs/3-field.webp) |

![A wallet scan: value and PnL figures on top, the holdings stacked in 3D with their logos, an allocation ring, holdings as cards and the latest swaps](docs/7-wallet-scan.webp)

<p align="center">
  <img src="docs/8-phone.webp" width="300" alt="ZUUM on a phone: the skyline on top, the lists below">
</p>


## Everything it does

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
   - **⇄ n wallets bought and sold in this candle** lists the wallets on
     both sides, one click each.
7. **Meet the wallet.** Its card shows:
   - CoinGecko's name for the address, when it has one (an exchange, a pool,
     a known trader);
   - ZUUM's labels: whale, top trader #n, holder %, busy, both sides;
   - what it did in this candle and its share of that side;
   - its realised PnL in the token, when CoinGecko lists it as a top trader;
   - how many candles it traded;
   - when it was on both sides of the candle: what it did on the other side
     and sold minus bought, with its two plates joined in the 3D candle.

   **Its trail** opens beside the candle, on the left (on a wide screen as
   soon as a wallet is picked): its buys and sells in the token in this
   candle, on the whole chart or as far back as the read reaches, a strip of the chart with its
   trades on it, its totals and average prices, and one line of facts.
   Click a trade to open its candle with the wallet still selected.

   **Follow** keeps the wallet under **Wallets** on the home page, next to
   the watchlist, with its label and last scanned value: one click scans it
   again. Rings mark every candle a followed wallet traded, on every chart:
   ZUUM reads each followed wallet's own trades in the token, so the rings
   reach as far back as the chart does. **◎ n followed wallets traded …** on
   the chart opens those candles one by one, the wallet selected.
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
| `VISITOR_CREDITS_HOUR`, `VISITOR_CREDITS_DAY` | One visitor's share of the credits, an hour and a day (default 1,000 and 3,000), held to once half the day's credits are spent |
| `PERSIST_STATE` | Keep the day's credit count and the last skyline in `DATA_DIR` across restarts (on by default on Railway) |
| `CACHE_MB` | Memory for cached answers (default 96) |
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
`node server/index.mjs`, health check `/health`. Set the variables above in
Railway and mount a volume at `DATA_DIR` for the recorder and the server's
state (the day's credit count and the last skyline).

## Security

- **The key stays on the server.** The browser talks only to ZUUM's server,
  which adds the key in a header for allowlisted routes only, and never logs it
  or returns it.
- **Spending is capped:** per-visitor rate limits and credit shares (an IPv6
  visitor counts as its /64; the shares bind once half the day is spent), a
  daily credit cap that survives a restart, and shared caches with in-flight
  deduplication. Every limit's memory is bounded, and a flood of new
  addresses never locks out the next visitor.
- **CoinGecko calls never follow a redirect,** so the key can only ever go to
  CoinGecko's host.
- **Strict content security policy:** the page runs only its own scripts and
  styles and talks only to its own server. Token logos come through ZUUM's
  server, from CoinGecko's image hosts only: an image type, at most 256 KB,
  cut off as it streams, and an SVG can never run as a page.
- **One request can fail, the server never does:** a malformed address is a
  404, and an error ends only its own request, said for what it is (a limit,
  CoinGecko not answering, or ZUUM).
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
docs/       the README's screenshots and recordings (live site, 9 December 2026)
```

---

A [DigitalDon](https://digitaldon.net) product · Data provided by
[CoinGecko](https://www.coingecko.com/en/api) · MIT licence
