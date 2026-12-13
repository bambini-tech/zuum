# Changelog

Every version of ZUUM, newest on top. A new version on `main` is tagged
`vX.Y.Z` and published as a GitHub release with its section from this file.

## [0.18.3] - 2026-12-12

### Fixed
- A wallet's history reaches back about 90 days for real. CoinGecko
  answers a wallet's trades a week at a time, so ZUUM now reads the last
  week and then walks back window by window, stopping at 900 trades. The
  rings of followed wallets on a chart reach as far back as the chart does
  (up to about three weeks). The line under the list still says exactly
  how far back the trades go.

## [0.18.2] - 2026-12-12

### Fixed
- A wallet's history now really reaches back up to 90 days. The longer
  range in 0.18.1 was refused by CoinGecko, which takes a start date only
  together with an end date, so the history still stopped after a week.
  ZUUM now sends both, and steps down to 30 days, then to the last week,
  if a range is refused. The line under the list keeps saying how far
  back the trades go.

## [0.18.1] - 2026-12-12

### Fixed
- A wallet's history reaches further back: ZUUM now asks for its trades of
  the last 90 days, where it got only about the last week before. The
  third filter is called "All", and the line under the list says how far
  back the trades go ("since Sep 13", or "back to Dec 5" when a busy
  wallet has more than 900 trades), so it never claims more than it read.

## [0.18.0] - 2026-12-12

### Added
- A wallet's trail beside the candle: pick a wallet and its history opens
  on the left, its card on the right. Every buy and sell it made in the
  token, in this candle, on the whole chart or all time, with time, size
  and price, its trades dotted on a strip of the chart, its totals and
  average prices, and one line that says what it did ("first sell 6.7 h
  after the first buy"). Click a trade to open the candle it happened in,
  the wallet still selected.
- A wallet that bought and sold inside the same candle is joined across
  it: both its pieces are outlined and linked, and its card shows the
  other side and sold minus bought. Under the finding, "⇄ n wallets bought
  and sold in this candle" steps through them.
- Followed wallets light up their candles on every chart: ZUUM reads each
  followed wallet's own trades in the token (up to 12 wallets), so the rings
  reach as far back as the chart does. "◎ n followed wallets traded …"
  opens those candles one by one, newest first, with the wallet selected
  and its history open.

### Changed
- "Candles traded on this chart" on a wallet's card counts from the
  wallet's own trades once its history is read.

## [0.17.0] - 2026-12-10

### Added
- Every visitor has a fair share of ZUUM's daily CoinGecko credits (1,000
  an hour, 3,000 a day; what is already cached costs nothing), so no single
  visitor or script can use up the day for everyone. The share only holds
  once half the day's credits are spent, so people exploring together from
  one office or network never stop each other on an ordinary day. The
  skyline and the lists, which everyone shares, cost no visitor anything,
  and the last tenth of the day is kept for them.
- The day's credit count and the last skyline survive a restart: after a
  deploy the home page stands at once instead of waiting for a new build.

### Changed
- Pages load lighter: the page's code and every answer are compressed, and
  a returning visitor's browser gets "not changed" for files it already has.
- The Top list leaves out tokens whose price barely moves (tokenised funds,
  pegged and staked dollars, gold-backed tokens): their candles hold no story,
  and they were half of the thirty the field draws.
- Link previews have more time to read a candle, so a freshly shared candle
  link shows its own finding instead of the plain card more often.
- On narrower screens (1024 to 1280 px wide) the home page no longer
  overlaps: the skyline's source line sits above its legend, the view switch
  has the top line to itself, and the five list tabs stay on one line. The
  clock under the skyline leaves out an hour the "now" badge would cover.
- Long token names and symbols end in an ellipsis on the token card and in
  the chart window instead of running into the buttons.
- The chart window takes the keyboard focus when it opens and gives it back
  when it closes; Escape also closes the skyline's source panel, and the
  watchlist star has a name for screen readers.
- The skyline's build progress is asked for less often, and not at all
  while the tab is in the background. The hover chart waits a moment longer,
  so sweeping the pointer across the field reads fewer charts.

### Fixed
- When CoinGecko does not answer, ZUUM says so instead of showing an empty
  list of top traders or holders, and asks again soon rather than keeping a
  half answer for minutes. A token that does not exist, or an outage, is no
  longer asked for again on every request.
- Each error now says what really happened: a limit, CoinGecko not
  answering, or a problem on ZUUM's side.
- A token name with a "$" in it can no longer garble a link preview.
- Token logos are read only as images, at most 256 KB, cut off as they
  stream; a logo link with a port, a login or a fragment is refused.
- A candle, token or wallet read that was cut short (a limit reached halfway,
  or CoinGecko failing one of its reads) is kept for a minute at most and read
  again, instead of being kept for hours as if it were complete.
- When the day's credits are spent, the skyline says so instead of reporting
  that CoinGecko did not answer.
- A flood of new visitors can no longer lock out the next one.
- Back after landing on a shared link now leaves ZUUM as expected, instead of
  getting stuck on the same page.
- Switching the timeframe while a chart is still loading no longer shows
  the candles of the earlier timeframe.
- Enter in the search opens the first result even before the list appears.
- Prices and dollar amounts round correctly at the edges: $999,999 reads
  $1.00M (not $1000.0K), tiny and negative prices keep their digits, and an
  unknown time or profit shows "–" instead of a wrong number.
- A damaged or hand-edited entry in the browser's saved watchlist, wallets or
  nicknames is dropped or cleaned instead of breaking the page.
- The share card: a picture drawn for an earlier card never lands in a newer
  one, a browser that cannot draw it gets a clear note, and the link can
  still be copied. The chart's price axis never goes below zero.

## [0.16.4] - 2026-12-10

### Fixed
- A malformed web address can no longer stop ZUUM. It gets "Not found",
  and the site keeps serving everyone else. Whatever a single request runs
  into now ends that request only.

## [0.16.3] - 2026-12-09

### Fixed
- Token names with an ampersand or a quote read as they should: "W&K",
  not "W&amp;K". Some names arrive HTML-encoded from the data source; ZUUM
  now decodes them once to plain text, and the page still escapes every
  name it shows.

### Changed
- The README shows ZUUM as it runs today, with live data: three recordings
  (from the skyline into a candle, from a token's chart into a candle, from
  a wallet's plate to its scan), a new gallery, and a section on how ZUUM is
  built on the CoinGecko API, what each endpoint makes possible and how
  credits are spent.

## [0.16.2] - 2026-12-08

### Fixed
- Times read the usual way: a swap from 84 minutes ago says "1h ago",
  not "84m ago". Minutes turn into hours at 60 and hours into days at 24,
  always in whole units. Token ages on the cards follow the same rule.

## [0.16.1] - 2026-12-07

### Changed
- Diving from the candle city into a candle is one smooth camera move. The
  zoom follows the wheel softly. Past the push, the camera glides on by
  itself: the city dissolves into the water and the tower comes to the
  middle and grows. The candle window then fades in, and the tower itself
  grows into the glass candle. A tall tower no longer outgrows the city
  while you push.

## [0.16.0] - 2026-12-07

### Added
- Scroll in over a tower of the candle city: it anchors, the city zooms
  toward it, and the candle opens in 3D, the same gesture as on a chart.
  Scrolling out, or stopping halfway, lets the city spring back.
- While the home page loads, the DigitalDon mark fills in the middle and
  says what is being read right now: the pools, the hourly candles (12 of
  30 pools) and the trades of the biggest candles. The figure is the real
  progress of the build.

## [0.15.0] - 2026-12-07

### Added
- The home page opens on a candle city: the last 24 hours of Solana as a
  skyline. Every tower is one hourly candle of the 30 busiest pools on
  CoinGecko's Trending and Long tail lists; rises stand above the water,
  falls hang below it. Height is the move, width the volume.
- The day's six biggest candles are read trade by trade before you click:
  their card says who moved them, and boats on the water mark trades over
  $10K.
- Hover or click a tower for the token card, with a new first button:
  **Zuum into the candle** opens the chart straight into that candle in 3D.
- The line under the city says what it was built from; click it to see the
  CoinGecko endpoints behind each step.
- **Skyline / Field** switches the home between the city and the bubble
  field. ZUUM remembers your choice.

### Changed
- The token card's **Scan** button is now **Open chart**.

## [0.14.0] - 2026-12-07

### Added
- A route: every place you visit (the home page, a chart, a candle, a
  wallet) is one step. The route pill in the top bar shows where you are and
  where you came from; click a step and that place comes back as you left
  it. The browser's back and forward buttons walk the same steps.
- The wallet scan fills a large screen:
  - the 3D stack beside the figures;
  - a ring of where the value sits;
  - the best and worst open positions;
  - the holdings as cards with value, share and PnL, sorted by value or by
    PnL, twelve at first and all on request;
  - the latest swaps in two columns.

### Fixed
- Closing a wallet you opened from a candle takes you back to that candle,
  not to the home page. The close button says so.
- Back from a wallet scan returns to the candle it was opened from.

## [0.13.0] - 2026-12-07

### Changed
- The technical read has two horizons side by side, each with its own score,
  verdict and zones:
  - **Short term** (hours to days), read from hourly candles: an entry zone,
    an exit zone, reward against risk and the price that ends the setup.
  - **Long term** (weeks to months), read from daily candles: an entry at
    the deepest support and a target where price turned before.
- Pick a horizon and its zones are drawn on the chart, whatever timeframe it
  shows. The read no longer changes when you switch timeframes.
- The token card shows both scores in one line.
- A token too young for daily candles is read from 4-hour ones, and one too
  young for hourly candles from 15-minute ones.

## [0.12.0] - 2026-12-06

### Added
- A technical read on every chart, on by default. It gives:
  - a score from 0 to 100 with its verdict, weighed from eleven signals
    (RSI, Stoch RSI, MACD, Bollinger bands, moving averages and their
    crosses, the long and short trend, volume, buyers against sellers,
    chart patterns and RSI divergence);
  - an entry zone and an exit zone drawn on the chart, with the upside,
    reward against risk and the price that ends the setup;
  - a long-term entry and target.
  Where the recent range is too narrow to hold a trade, it says so instead
  of inventing one. A TA button turns it on or off, and the card folds away.
- The token card shows the technical read in one line.
- Pulse, at the top of the right pane, reads the picked list as a whole:
  - its 24 h volume and liquidity;
  - how many tokens are up or down on the day;
  - buys against sells;
  - its biggest move, most turnover and youngest pool.
- A small badge over the headline says the data is live from CoinGecko, or
  that it is sample data.

### Changed
- The bubbles on the home field no longer cast a shadow.
- The field's caption is now a legend that draws each mark the way the
  field does, and it stays between the side panes.
- An empty watchlist, wallet list or recent list takes little room.

### Fixed
- The 4H chart's time axis shows days instead of the same hour repeated.

## [0.11.0] - 2026-12-06

### Changed
- The home field is one organic field of every token ZUUM has read. The
  list you pick is lit as glass bubbles; the rest float faint around it, so
  picking another list lights another part of the same field.
- Height shows the day: tokens that are up float higher, those that are down
  sink. The field drifts slowly, and bubbles never overlap.
- A spotlight marks the tokens that stand out: HOT for the busiest trading
  against their liquidity, NEW for the youngest pools. The hover card says
  why a token is highlighted, and which list a faint one is on.
- Pointing at a row in the list lights its bubble, and the other way round.
- Zooming into the field shows the names and the day's change of the faint
  tokens. The field rises in on the first visit.

## [0.10.0] - 2026-12-05

### Added
- A Top list: the biggest Solana tokens by market cap, up to 100, as
  CoinGecko ranks them, with their rank on each row. Stablecoins, SOL, USDC
  and USDT are left out: their charts say nothing.
- ZUUM remembers the list you picked last.

## [0.9.0] - 2026-12-05

### Added
- A loader in the DigitalDon mark, which fills from its feet up, for every
  read: the chart, a timeframe switch, a candle, a wallet scan and the share
  picture. A quiet note says when a read takes longer than usual.
- A candle that did not load says so, with the reason and Try again.

### Fixed
- Stepping to an older candle no longer shows it as empty while its trades
  are read. The candle shows that it is reading, and the next one is read
  ahead.

### Changed
- Clearer, calmer wording while ZUUM reads and when something fails.

## [0.8.0] - 2026-12-05

### Added
- A Wallets section on the home page for the wallets you follow, with each
  wallet's label and last scanned value. Up to 30 wallets.
- Follow a wallet from its scan as well as from a candle.
- Nicknames for wallets. They replace the short address everywhere in ZUUM
  and stay in your browser only.
- Rings mark the candles of every wallet you follow, on every chart.

### Fixed
- Follow did nothing you could see: the wallet now shows on the home page.

## [0.7.0] - 2026-12-05

### Added
- Every candle opens, at any age: ZUUM reads every trade inside it, page by
  page. A very busy candle keeps its newest trades and every large one.
- 1M, 5M and 15M timeframes, next to 1H, 4H and 1D.
- The window takes on the token's own colours, read from its logo.
- Token logos in the wallet scan, on the list and on the 3D plates.
- Age and holders on the token card.
- The chart in miniature on the hover card and the token card.
- Zoom into the home field with the wheel or a pinch, and drag to move.
- CoinGecko's names for known wallets (exchanges, pools, known traders).

### Fixed
- "No wallets this far back" showed on candles that had trades.
- Mint and freeze authority showed as active when they were renounced.
- On a phone, a tap picks the candle nearest the finger.

## [0.6.2] - 2026-12-04

### Fixed
- Odd or broken answers from CoinGecko no longer break a read: they show as
  empty or as a clear error.
- A token CoinGecko does not know says "Not found" instead of opening
  without its address.
- A token's details no longer blank out the price and figures the list had
  already shown.

## [0.6.1] - 2026-12-04

### Added
- The home page says what ZUUM does: "Zoom into any Solana candle and see
  who moved it.", with three numbered steps under it.

## [0.6.0] - 2026-12-04

### Added
- Quicker ways into a candle: an Open candle button, double-click, Enter,
  and Busiest candle, which closes in on the chart's busiest candle and
  opens it.
- On touch screens the hints say pinch and tap.

## [0.5.0] - 2026-12-04

### Added
- Links to ZUUM unfurl with a picture on X, Telegram, Discord and Slack. A
  token link shows its price and change; a candle link shows the candle's
  finding, such as which wallets did most of the buying.

## [0.4.0] - 2026-12-04

### Added
- Every opened candle has its own link, which opens straight into that
  candle.
- Share a candle as a picture for a post: the 3D candle, its finding, buys
  against sells and the time in UTC. Download it, copy the link, or use the
  system share sheet.

### Fixed
- On a phone, the share button no longer sits under the coverage ring, and
  the share dialog fits the screen.
