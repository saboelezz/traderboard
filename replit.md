# Workspace — Two Products

## Product 1: CryptoLedger (Crypto Portfolio Tracker)
Preview path: `/` (port 18662)

A comprehensive crypto portfolio tracker with multi-exchange support, multilingual UI, three themes, CSV import, daily PnL tracking, open positions view, behavioral insights, and privacy mode.

## Product 2: Trader Behavior Analytics (TBA)
Preview path: `/trader-behavior/` (port 21568)

A calendar-first behavior intelligence SaaS for active crypto traders. Surfaces psychological trading patterns, tags trades with behavioral labels, provides AI coaching insights, and tracks source health.

---

## Architecture

### Monorepo Structure (pnpm workspaces)
```
artifacts/
  crypto-tracker/      # CryptoLedger React + Vite frontend (port 18662)
  trader-behavior/     # TBA React + Vite frontend (port 21568)
  api-server/          # Express backend shared by both apps (port 8080)
lib/
  db/                  # Drizzle ORM + PostgreSQL
```

### Shared Backend (artifacts/api-server)
- **Framework**: Express + TypeScript
- **Validation**: Zod
- **Database**: PostgreSQL via Drizzle ORM
- Routes at `artifacts/api-server/src/routes/`

---

## CryptoLedger Pages
| Route | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Portfolio stats, PnL bar chart, live price ticker |
| `/trades` | Trade Ledger | Filterable table, add/delete trades modal |
| `/positions` | Open Trades | Each open trade as a card (or in a list) with what is out of the ordinary about it, and what holding on has brought this trader before |
| `/payments` | Money In & Out | Binance Pay, P2P, crypto transfers, bank and card: from where, to whom, when; a chart, a statement and every entry by month |
| `/analytics` | Analytics | Daily PnL, cumulative line, fees breakdown |
| `/insights` | Insights | Algorithmic behavioral insights |
| `/import` | Import | CSV drag-drop upload or paste |
| `/api-status` | API Status | Exchange health check (Binance/Bybit/OKX) |
| `/risk` | Risk | Risk metrics and position sizing |
| `/backtest` | Rule Test | What the trader's own trades would have made under rules they choose |
| `/plans` | Plans | Subscription plans. Plans, Feedback and About open from the account menu at the top, not the side menu |
| `/diagnostics` | Diagnostics | System diagnostics |
| `/settings` | Settings | Language, theme, currency, privacy |

## Trader Behavior Analytics Pages
| Route (under /trader-behavior/) | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Three tabs: Overview (periods and results), Interactive (click to explore), Chart (build and save your own). The old `?tab=pnl` and `?tab=trends` open `/income` and `/trends` |
| `/day/:date` | Day View | Trade evidence tagging, journal (mood/sleep/plan), day summary |
| `/trades` | Trades | What the filtered trades add up to first, then the list day by day (or one sorted list); beside it what made the result (coin, side, time held, leverage, weekday), the best and toughest trade, and the tags. Filters stay in the address |
| `/behavior` | Behavior | Habits score, what helps and what to improve, each habit with its evidence beside it, then a closer look: each habit in money, when you trade, after wins and losses, mood/sleep/plan, skill or luck (`?look=habits` opens one of them) |
| `/calendar` | Calendar | Month, year and all years. One picker (`components/BoxPicker.tsx`, also in Settings) sets the number in each box: from trading, or from money in and out (`components/CashDays.tsx`, the same numbers as `/cash-flow`). `?of=pnl` or `?of=cash` asks for a group. The colour belongs to the number shown: green made or came in, red lost, paid or went out, blue for what is neither (trades, win rate, volume, entries, balance), stronger = more (`lib/calendar-days.ts`) |
| `/assets` | Assets | (`components/Assets.tsx`: what the accounts are worth day by day and every reason it changed; `GET /api/tba/balance`, worked out in `api-python/traderboard/holdings.py`, where start + in − out + futures + prices + costs + not explained = end) |
| `/strategies` | Strategies | `components/Strategies.tsx`: finished trades grouped any way |
| `/strategy` | (old address) | Opens Assets or Strategies, one page until 2026-12-25 |
| `/heatmaps` | (old address) | Opens the P&L Calendar's year view |
| `/risk` | Risk | "How well are you protected?": a check-up of seven points, deepest fall, what a day can look like, wins against losses, losing streaks, open now, results by trade size and by leverage; ratios folded under "For experts" |
| `/statements` | Statements | Opens the statement that was open last, `/income` or `/cash-flow`. Both are one table without headings or sections (`components/StatementTable.tsx`): closed ways to split a line stand side by side under it, its bars open in a row of their own, and the change from the period before stands small under the main lines. What is shown is chosen under Options on the page or in Settings → Calendar and statements (`lib/results-options.ts`, kept on the device) |
| `/income` | Statements, Profit & Loss | All closed trades, trading days and open trades first, then P&L up to the cumulative result, then the customer's own expenses and what is left (`components/ExpenseRows.tsx`). Net P&L also opens by behavior. Each line opens into its details, coins, markets, sides, times held and exchanges, smaller, right under it, and down to its single trades (`lib/pnl-details.ts`). The table is `components/StatementTable.tsx`, shared with Cash Flow |
| `/expenses` | Statements, Expenses | What the customer pays to run their trading: typed in a small sheet or read from an Excel or CSV file in the browser (`lib/sheet.ts`, `lib/expenses.ts`), once or repeating. Both statements take it off after the trading result; Net P&L everywhere stays the result of trades. Amounts are typed and saved in dollars |
| `/cash-flow` | Statements, Cash Flow | Balance at the start, money in and out, trading and coin prices, balance at the end, by account, coin, kind and person; every column adds up. Same dates as `/income`. A period without a known balance at its start shows money in and out only |
| `/pnl-breakdown` | (old address) | As `/income` |
| `/trends` | Trends | Getting better? Result, habits, behavior score and size after a loss by week, month, quarter or year; "Show only" menus choose the trades; one line for each reason behind the result; coins over time |
| `/reports` | Reports | Seven ready reports and "Build your own". A click filters everything, rows open and sort, numbers show their trades. Saved reports. PDF, Excel, Word, picture, web page, CSV, print, e-mail, copy, link. Files are made in the browser: `lib/report.ts` (sums), `lib/report-files.ts` and `lib/report-paint.ts` (one `Doc` description, every format), `components/SaveReport.tsx`. With "Hide the amounts" trade sizes are hidden too, or they would give the amounts away |
| `/news` | News | One style for every story: country flag, coin logo, headline, one or two sentences, and a link to the source's own page. About 35 public bodies and major outlets; the tab "Can move the market" (`?topic=big`) sorts by subject |
| `/fundamentals` | Market Fundamentals | How big the market is, where the money sits and moves, how the customer trades in it, their coins beside Bitcoin, fear and greed, big US dates. Describes what happened, never a signal |
| `/import` | Import | File upload or paste with a preview before saving; read-only connection for Binance, Bybit, OKX, Bitget and KuCoin |
| `/health` | Source Health | Second tab of My Data: what we have, what is missing, how exact it is |
| `/settings` | Settings | Theme, language (EN/AR/TR, and ES/ZH/RU/KO), currencies, privacy |

## TBA Layout & i18n
- **AppLayout**: Collapsible sidebar (`components/layout/Sidebar.tsx`), Dashboard alone at the top, then grouped by what the customer came to do: Results, Trades, Improve, Money, Market; My Data (Import and Source Health), Research (Habits and Library) and Settings at the foot. Folded groups are remembered. A page's title is its menu name with the same icon. Pages of results start with the last 90 days (`START` in `lib/use-dates.ts`); Trades and Money In & Out start with everything, Behavior with 12 months because habits need many trades. Sign out is in the account panel at the top right, data accuracy on Source Health. The old "top bar" layout was removed.
- **Lite and Advanced** (`lib/view.ts`, `components/layout/ViewSwitch.tsx`): two views of the whole site. Everyone chooses once on a screen of its own before the first page (`ChooseView`), visitors of the example too; after that only Settings changes it (the example's Settings has just this). Kept in `settings.view` (migration 0013) and in the browser; an account without a saved choice is asked. Lite has 8 menu entries and its own pages in `src/lite/` (dashboard, profit & loss, trades, behavior, assets, news): one big number, one simple chart, plain words, one habit to work on, no trading terms. `inView` in `App.tsx` picks the page; pages only Advanced has still open from a link, with a note (`fullOnly`). Both views read the same addresses and must show the same numbers, also in comparisons. Never take anything out of Advanced to make Lite simpler. Advanced uses the full screen width.
- **Columns of the trade list** (`columns` in `pages/Trades.tsx`): the customer chooses them, kept in `tb_trades_columns`; until then a wide screen shows more.
- **The written name** (`components/Logo.tsx`): Philosopher (SIL Open Font License), drawn as outlines, "Trader" bold and "Board" regular, ending in a small gold square ("THE NAME" in `src/index.css`; add `logo-paper` on a light page) beside the rook on its board. The square is the light: it follows the mouse or the finger and runs by itself every minute; the letters and the rook rise as it passes, and their shadows fall away from it. 
- **Sharing banners** (`scripts/banners.py`): draws one banner for each line in `trader-behavior/src/lib/lines.ts` into `public/share/<id>.jpg`; run it after changing a line. The landing page shows them (`components/LineBanners.tsx`), and `/?line=<id>` opens on that line and shows that banner where the link is shared (`api-server/src/lib/site.ts`); other links show `opponent`.
- **i18n**: eight languages are shown: English, Arabic, Turkish, Spanish, Brazilian Portuguese, French, Chinese and Korean (`LANGS` in `src/lib/languages.ts`). Russian is hidden since 2026-12-30, with its texts kept. A text a language lacks shows in English. See "Languages" below.
- **KPI Preset system**: 5 presets (Today's Focus, Recent History, Mid-Term, Long View, Full Snapshot) — saves to localStorage; clicking a card reveals Trades by Pair drill-down panel
- **Color scheme**: Midnight navy (#0F1C37), ivory (#F1EDE3) and a quiet gold, in two themes set once in `src/index.css`. The logo and the chessboard squares keep their own lighter navy, so they stand out on it.

---

## Database Schema (PostgreSQL)
### `trades` table
- id, userId, timestamp, closedAt (nullable), exchange (binance|bybit|okx|manual), instrumentType (spot|futures|options)
- asset, symbol, direction (buy|sell|open_long|open_short|close_long|close_short)
- positionSize, entryPrice, exitPrice (nullable), fees, fundingRate
- leverage (real, default 1), marginUsed (real, nullable)
- realizedPnl (nullable, before fees), isOpen, remarks, expiry, strikePrice, optionType
- sourceKey (nullable, unique per user): identifies an imported trade, so importing twice adds nothing

### `trade_fills` table
- Single buys and sells from exchange files and the API, unique per user by `fill_key`. Trades are rebuilt from these.

### `settings` table
- userId, language, theme, currency, privacyMode
- alertUnrealizedPnlThreshold, alertFundingCostThreshold

### `trade_tags` table (TBA)
- id, tradeId (FK → trades.id CASCADE), tag, createdAt

### `day_notes` table (TBA)
- id, userId, date (text YYYY-MM-DD, unique per user), notes, emotionalState, planFollowed
- sleepQuality, marketContext, createdAt, updatedAt

---

## API Endpoints

### CryptoLedger
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/health | Health check |
| GET | /api/trades | Trade list with advanced filtering/pagination (direction, leverage/PnL range, dates, tags, duration) |
| GET | /api/trades/analytics | Every trade the filters leave with its few facts (day, coin, side, leverage, time held, result, tags), for the Trades page's totals |
| GET | /api/trades/narrative | Totals of the trades in view (same filters) |
| POST | /api/trades | Add a trade by hand |
| PUT | /api/trades/:id | Change a trade added by hand (409 for imported trades) |
| DELETE | /api/trades/:id | Delete a trade added by hand (409 for imported trades) |
| POST | /api/trades/import | Import a trade file; `dryRun: true` returns the preview only |
| GET | /api/settings | User settings |
| PUT | /api/settings | Update settings |

### Trader Behavior Analytics
| Method | Path | Description |
|--------|------|-------------|
| GET/PUT | /api/alerts, /api/alerts/settings | Phone alert times and status |
| POST/DELETE | /api/alerts/devices | This browser's push address |
| POST | /api/alerts/test | Test alert to the trader's devices |
| POST | /api/alerts/run | Sends due alerts; needs header x-alerts-secret, no login |
| GET/POST | /api/check-in | Today's mood and sleep, how such days went, today's patterns. `GET ?mood=&sleep=` answers as if that had been said and keeps nothing: visitors of the example account try it out |
| GET | /api/review | Review of any period (from=YYYY-MM-DD&to=YYYY-MM-DD, at most 366 days): totals, the period before, what worked and where to improve, habits, mood/sleep/plan, weekdays, day by day |
| GET | /api/market | The market now: size, share and 24h/7d/30d change of its parts, fear and greed for a year, the customer's own coins, big US dates (`api-python/traderboard/market.py`; kept 5 minutes) |
| GET | /api/market/you | The customer's finished trades by what Bitcoin did in the week before, with or against it, and by the mood that day (from, to) |
| GET | /api/board | Dashboard tiles (today, yesterday, last 7 days, this month, last month): result, fees, what each habit cost (each trade counted once, so the lines add up to the result), coins, and the period before |
| GET | /api/tba/calendar | Calendar aggregation by month (month=YYYY-MM) |
| GET | /api/tba/day/:date | Day drill-down with trades and journal |
| GET | /api/tba/behavior | Behavior analytics report (period=week|month|quarter|all) |
| POST | /api/tba/trades/:id/tags | Add behavior tag to trade |
| DELETE | /api/tba/trades/:id/tags/:tag | Remove tag from trade |
| GET | /api/tba/journal/:date | Get day journal |
| PUT | /api/tba/journal/:date | Upsert day journal |
| GET | /api/tba/risk | Sharpe, Sortino, VaR and spread, counted per day with a closed trade, from 20 such days (`api-python/traderboard/risk.py`) |
| GET, PUT | /api/reports/saved | The customer's saved reports, the whole list at once, 30 at most (`api-python/traderboard/reports.py`, column `settings.saved_reports`, migration 0012) |
| GET | /api/cash-flow | The cash flow statement by week, month, quarter or year (`api-python/traderboard/cash_flow.py`); what the entries were for comes from `/api/payments` |
| GET, POST, PUT, DELETE | /api/expenses | The customer's expenses, 500 at most; `?from=&to=` adds each payment in those days. POST takes many at once, all or none (`api-python/traderboard/expenses.py`, table `expenses`, migration 0014) |
| GET | /api/tba/news | News merged from the public feeds in `lib/news.ts` and the outlets' headlines in `lib/world-news.ts`; `NEWS_OFF=id,id` leaves sources out (`world` leaves out the outlets), `NEWS_ALLOWED=id,id` adds outlets that gave written permission; no AI service involved |

---

## Behavior Analysis
Method, studies and limits: `docs/BEHAVIOR_METHOD.md`. Engine: `artifacts/api-python/traderboard/evidence.py`, tests in `artifacts/api-python/tests/test_behavior.py`.
`trades.closed_at` is required for most measures. For exchange files it is the last fill of the trade.

---

## Importing trades
- `lib/trade-file.ts` reads the file, `lib/round-trips.ts` pairs buys with sells, `lib/trade-store.ts` saves. `lib/exchange-fills.ts` reads Binance and Bybit. Tests sit next to them.
- Nothing is guessed: unreadable rows are listed, unknown columns and dates such as 05/11/2026 are put to the customer.
- Only dollar-priced pairs. Coin-margined contracts are refused. Fees paid in another coin (BNB) are reported, not counted.
- Page text is in `trader-behavior/src/lib/import-text.ts`. The API returns codes, never sentences.

## Getting-started guide
- `trader-behavior/src/components/Guide.tsx`, text in `lib/guide-text.ts`, data from `GET/POST /api/guide` (`artifacts/api-python/traderboard/guide.py`).
- Steps tick themselves off from the customer's own data. Only "first review opened" (`report_seen_at`) and "guide hidden" are stored, in `settings`. After an import the main button opens the first review, which works from one finished trade; the behaviour report needs 20 wins, 20 losses and 10 days and comes after it.
- `LatestTrades.tsx` stands on a page whose dates hold no finished trade: it names the latest one and moves the page there (`around` and `cardsUpTo` in `lib/dates.ts`).

- New accounts also choose their language and currency there (`LanguageButtons`, `CurrencyButtons`).

## Import page
- Two ways, connecting first (`/import?way=api` or `?way=file` opens one; otherwise as it was left, `tb_import_way`). `KeySteps.tsx` holds the steps, links and exact button names for making a read-only key on each exchange: check them against the exchanges' help pages now and then.

## Gaps in the data
- The bell, Source Health and the notes on Reports and Money In & Out name the same gaps in the same words (`gapsOf`, `gapList` in `lib/coverage.ts`; `about_gaps` in `notifications.py`). The customer's own files are never a gap.

## The page of one coin
- `/coin/BTC` (`trader-behavior/src/pages/CoinPage.tsx`, sums and tests in `lib/coin-view.ts`): the answer in a sentence, the result over time, the habits beside those on the other coins, the trades. A coin's name opens it (`coinPage` in `lib/coins.ts`); a trade's name still opens the trade. It isn't in the menu.
- It uses the same list of trades as the other pages, with spot and futures together. Nothing is compared with fewer than 10 trades on a side, and one way is called better only when the difference is at least 2.5 standard errors and the average and the win rate agree.

## Open Trades and Money In & Out
- Open Trades (`pages/Positions.tsx`, `api-python/traderboard/positions.py`): the result so far is the market's price now (`read_market`) against the entry price, after the fees paid until now. Sizes use today's rate of the customer's currency, past results the rate of the day they closed.
- A coin bought on spot can leave without a sale: as collateral for futures, sent on, or swapped. `kept_parts` compares each open spot trade with the exchange's last reading (`balance_days`); what is not there any more is listed apart ("Left your account") and counts neither here nor under "Open now" on Risk. When the exchange can't tell (no reading, coin without an amount, wallet that names no coins, bought after the reading), the trade stays open.
- "How long you keep a trade" puts the finished trades into seven columns by time open (`STEPS` in `positions.py`, the same names in `Positions.tsx`). `turning` looks for the point up to which the trades made money together and past which they lost it; without one the page says which time was best. An open trade is "worth a look" when it is open longer than 9 in 10 winners, or 1.5 times the usual size or loss. The page describes; it never says to close anything.
- Money In & Out (`pages/Payments.tsx`, `payments.py`): one choice in a list or the chart filters the rest, but not the list it was made in. Names are joined without regard to capitals and spaces. The statement takes weeks, months, quarters or years as columns, by the length of the dates; everything on the page is added up in the browser from the entries.

## Habits and their amounts
- Behavior's "Each habit in money" (`HabitResults`), and the habit lines of Review and Trends taken from it, count a trade under every habit it shows; everywhere else it counts once, under the first (`main_habit`), so parts add up. `HabitsOnce` and `EveryTrade` in `Interactive.tsx`, and `overlap` on Review, say so where the two differ.

## What fees are made of
- `fee_parts.py` finds each trade's fees again from its buys and sells (`trade_fills`), by kind (taker, maker, maker rebate, other, liquidation clearance); they always add up to the stored `fees`. Maker or taker comes from the rate the order paid (`kind_of`; the site has the same rule in `lib/trade-parts.ts`). Spot charges both the same, so its fees are "other". Null when only the whole fee is known (a file with one row per trade, a trade typed by hand). The funding fee goes from trader to trader, so it is shown apart. `REFERRAL_KICKBACK` in Binance's ledger is what an inviter earns, not a fee paid back; it is on Strategy & Assets as "Referral commission".
- `Fees` (`components/FeeParts.tsx`) is the amount that opens; the statement's fees row, the source panel and Reports use the same parts through `lib/source.ts` (`FEE_KINDS`).

## How amounts are written
- 40 currencies in `lib/currencies.ts`: Gulf and Arab, World, Coins and gold. The menu at the top shows the customer's three main ones (USD, SAR, TRY until they choose others; `lib/main-currencies.ts`, kept in `tb_main_cur`) and "More currencies"; all of them are in Settings under Money. A new currency also goes into `currency.py`, `preferences.py` and `api-server/src/lib/display-currency.ts`.
- The customer chooses shortened (K, M), in full or with decimals, in Settings and in the currency menu (`NumberStyles.tsx`, `numberStyle` in `lib/currency.ts`, kept in `tb_numbers`). Chart scales stay short (`scaleAmt`); small cells use `cellAmt`, which shortens rather than cuts. Coins and gold keep their own decimals.
- `NoTradesNotice` explains empty pages. Add a new page built from trades to `TRADE_PAGES`.

Built files are served from `/files` (`build.assetsDir` in `vite.config.ts`), because `/assets` is a page.

## One home for each fact
- Every fact is shown in full on one page. Other pages say it in one line (`components/Lines.tsx`) that opens that page for the same dates; Reports stays complete on purpose.
- Homes: habits in money, mood/sleep/plan → Behavior (`?look=habits`, `?look=mood`); time held, side, weekday, toughest trades → Trades (`?made=held|side|weekday|coin|leverage` sets the side column); average win against average loss → Risk; days with their habits and notes → Profit & Loss calendar (`DayList`, month and year); change over time → Trends; coins, habits and time side by side → dashboard's Interactive tab.
- Review ends with `ReviewLines`; Trends with "What made this result" (hidden while "Show only" is in use, because the other pages know nothing of that choice). Both take habits and notes from `useBehaviorLines`, so the amounts equal Behavior's.
- My Data: where trades come from and how to add more → Import (`TradeSources`, `/import?way=api|file` opens a form); whether they are right and complete → Source Health at `/health` (`AccuracyHead`, checks, `CoverageReport` one exchange at a time). Import says the verdict in one side panel (`IsItComplete`). Both read `lib/data-health.ts`.
- Research: Habits is a list and one habit at a time (`/research?habit=<id>`), the trader's own result first (same figures and dates as Behavior), then the studies. `MEASURED`, `CLOSEST` and `SHELF` in `pages/Research.tsx` tie a habit to its measure and to its subject in the library (`/library?topic=<id>`); library entries link back.
- The dashboard's list starts with 8 trades and the total of all, with "Show all" and a link to Trades (`FEW` in `BoardResults.tsx`); the compact view keeps its own scrolling list.

## Review page
- `trader-behavior/src/pages/Review.tsx`, text in `lib/review-text.ts`, data from `GET /api/review` (`artifacts/api-python/traderboard/review.py`, tests in `tests/test_behavior.py`).
- Dashboard money tiles: `trader-behavior/src/components/MoneyBoard.tsx`, text in `lib/board-text.ts` (habit names shared with the Review page), data from `GET /api/board` (`artifacts/api-python/traderboard/board.py`, logic in `money.py` with tests).
- Order of the page: result, what worked / where to improve / one thing for next time, day by day, why, habits, you and your days, all days. The dates are in the address (`/review?from=&to=`).
- Describes one period; it does not claim a habit. Method and sources: `docs/BEHAVIOR_METHOD.md`, "Period review". No market charts or trading signals (product decision).

## Where market data and news come from
Every number of the market has at least three sources; when one stops answering, the next takes over by itself.
- Coin sizes and prices (`market.py`): CoinMarketCap when there is a key for it (`COINMARKETCAP_KEY`, or a text file named in `COINMARKETCAP_KEY_FILE`), else CoinGecko; then CoinLore, then Alternative.me. Read only while somebody looks; the page asks every 20 seconds. When a stand-in gives the prices, the coins stay those of the last full list (`refreshed`).
- Past prices (`prices.py`; `api-server/src/lib/more-prices.ts` for what is still in Node): Binance, Bybit, Bitstamp, Coinbase. Money such as EUR, TRY and BRL: the same exchanges, then Frankfurter (its v2 address, which also has the Gulf and other Arab currencies), then the European Central Bank. SAR, AED, QAR, BHD, OMR and JOD are tied to the dollar at a fixed rate. A place that doesn't answer is passed over for a minute.
- Fear and greed: Alternative.me, with CoinyBubble beside it, and how many of the 100 biggest coins rose.
- Dates (`macro_dates.py`): the typed list, corrected twice a day by the calendars of the Federal Reserve and the Bureau of Economic Analysis.
- News (`lib/news.ts`): `open` sources may be summarised with credit; `link` sources and outlets give only a headline, and the site says in its own words what it is about (`trader-behavior/src/lib/news-about.ts`, never the outlet's text); the rest are off until they agree in writing. Each is asked at most every 2 minutes (10 for slow ones), the page asks every minute. `lib/news-subjects.ts` decides from the headline whether a story can move the market.
- Major outlets (`lib/world-news.ts`): headline, link and time from the GDELT Project's public files, new every quarter of an hour; GDELT must be named with a link. No article text or picture is kept. Reuters, AP, Bloomberg, the FT and the Wall Street Journal aren't in those files, so the site only links to their own pages (`SEE_ALSO` in `components/NewsBits.tsx`). Addresses of price, chart and converter pages are not stories and are left out.
- Flags are drawn for this project (`trader-behavior/public/flags`), because Windows shows flag signs as letters. A story without a coin of its own shows Bitcoin when it can move the whole market.
- Left out because their terms forbid it: CoinPaprika, DefiLlama, OKX's market data, the Swiss National Bank, the Bank of Russia. The US Bureau of Labor Statistics refuses programs that don't name a contact person.

- One coin's price and size for its own page: `/api/market/coin?symbol=`, from the same sources (`components/MarketBits.tsx`).
- CoinMarketCap: its free plan (December 2026) allows commercial use on one site, 15,000 credits a month, with the linked words "Data provided by CoinMarketCap.com" shown prominently (`credit` in `components/MarketBits.tsx`). One reading costs one credit, so `pace_of` reads every 20 seconds while there are credits to spare, else every 60 or 200 seconds, which lasts the longest month. The credits left are asked every 5 minutes, which is free. The line of the last seven days comes from its daily lists (3 credits a day). A key it refuses counts as none.
- With a CoinMarketCap key, CoinGecko comes second: with its paid plan (`COINGECKO_KEY`), or with `COINGECKO_FREE=on` on a site that doesn't charge its customers. Otherwise it is left out, because a paid site may not use the free service.
- TradingView has no data service and forbids copying its numbers or using them commercially without an agreement (tradingview.com/policies, read December 2026), so nothing is taken from it.

## Market Fundamentals page
- `trader-behavior/src/pages/Fundamentals.tsx`, small sums in `lib/market-parts.ts`, data from `market.py` (tests in `tests/test_market.py`).
- Sizes: the 250 biggest coins, without funds, gold and shares on a blockchain (`NOT_A_COIN`), so every part adds up to the whole. They differ a little from TradingView's TOTAL, which counts other coins.
- The source must be named with a link on the page, and nothing older than a day may be shown. `COINGECKO_KEY` switches to CoinGecko's paid address.
- A sentence about the customer's trades needs at least 5 trades on each side.

## Phone alerts
- Three alerts, each with a time and days, in the trader's time zone: pre-trade check-in (opens `/check-in`, which leads to the box with the two questions at the top of the dashboard), morning pattern warning (weakest weekday or costliest habit of the last 30 days; nothing is sent when nothing stands out), import reminder (skipped if trades were added in the last day).
- Server (in Python, `artifacts/api-python/traderboard`): `push.py` (Web Push, tested against RFC 8291), `alert_text.py` (words), `alert_sender.py` (timing and sending), `alerts.py` and `check_in.py` (addresses). Tables `alert_settings`, `push_devices`, `alert_log` (one row per alert per day, claimed before sending, so nothing goes out twice).
- Sending: a timer runs every minute while the server is awake. Autoscale hosting sleeps, so something must call `POST /api/alerts/run` with header `x-alerts-secret: $ALERTS_RUN_SECRET` every few minutes, or the hosting must be always on. An alert still goes out up to 60 minutes after its time.
- Site: `public/sw.js` (shows alerts, opens the page when tapped; caches nothing), `public/manifest.webmanifest` and `public/icons/` (installable), `lib/push.ts`, `components/AlertSettings.tsx` on Settings, `components/CheckIn.tsx` (the box on the dashboard: open until answered, then one line that opens again; kept small if the customer folds it), text in `lib/alerts-text.ts`.
- iPhone and iPad only allow alerts once the site is added to the Home Screen (iOS 16.4 or later).
- Device addresses are accepted only from the known push services (Google, Mozilla, Apple, Microsoft), so the server never posts anywhere else.

## Trades added by hand
- Form: `trader-behavior/src/components/TradeForm.tsx`, text in `lib/trade-form-text.ts`. Opens from the Trades page, or from any link to `/trades?add=1`.
- Rules: `artifacts/api-python/traderboard/typed_trades.py`, tests in `artifacts/api-python/tests/test_trades.py`. Saved like an imported trade: "buy"/"sell", amount in coins, result before fees, so every page counts it the same way.
- A hand-added trade has no `source_key`. Only those can be changed or deleted; imported trades are rebuilt from the file on each import.
- Spot is long only. Options are not offered.

## Numbers
- One rule everywhere (`lib/trade-result.ts`): only closed trades count, and a trade wins when it makes money after fees.
- Days, months and hours follow the customer's time zone. The site stores it in the `tb_tz` cookie; use `lib/user-time.ts`, never UTC dates. A trade belongs to the day it was opened.
- Economic dates in `artifacts/api-python/traderboard/macro_dates.py` are copied from the agencies' calendars. Add 2028 when it is published (BLS and Federal Reserve, usually in the second half of 2027).

---

## Accounts
- Every route except `/api/healthz` sits behind `requireUser` (`artifacts/api-server/src/middlewares/requireUser.ts`), which rejects requests without a valid Clerk login.
- `trades`, `trade_fills`, `day_notes` and `settings` have a `user_id`. Any new query on them must filter by `currentUser(res)`. Tags belong to their trade, so check the trade's owner first.
- Before publishing, run `pnpm --filter @workspace/db push` on the production database.
- Rows saved before accounts were separated have no owner, and nobody can see them. To give them to one person, use their Clerk user ID:
  ```sql
  UPDATE trades SET user_id = 'user_...' WHERE user_id IS NULL;
  UPDATE day_notes SET user_id = 'user_...' WHERE user_id IS NULL;
  ```

## By invitation
- Table `access`, one row per person who signed up. `auth.py` (`signed_in`) and `requireUser.ts` answer only people with `let_in_at`; `signed_up` is for the addresses of `invites.py`, which people who wait may use. `DELETE /api/account` works for them too.
- `invites.py`: codes, the owner's list, letting in. Using a code takes one lock for all, so the last invite or place is never given twice. Names and emails are read from Clerk when the list is shown, never stored.
- Site: `Door.tsx` stands before the signed-in pages; `/invite/CODE` keeps the code in the browser until its reader has signed up; `InviteFriends.tsx`, `WaitingList.tsx`.

## MetaTrader reports
- `metatrader-report.ts` reads trades, deposits, withdrawals and the balance of each day from a saved report, and what each open trade stood at. It keeps no balance when the entries don't add up to MetaTrader's own total. `keepDays()` in `routes/import.ts` writes `balance_days` (`open` = price and result of the open trades, on the last day only).
- Worth minus balance is what open trades stand at (`balance.py`, `positions.py`). A report that begins with the first deposit starts at 0 in the cash flow (`cash_flow.py`).
- The forex example is made from a report too (`example-forex.ts`), so it shows what a customer's own report gives.

## MetaTrader, live
- MetaTrader has no key that can only read, so nothing here connects to it. `public/metatrader/TraderBoard.mq5` runs in the customer's own MetaTrader and sends to `routes/metatrader.ts`; `lib/metatrader-feed.ts` turns it into trades and money moves. The add-on must never get a function that trades.
- The feed and an uploaded report make the same trades (`mtKey`), so using both adds nothing twice. `trade-store.ts` settles open, half closed and closed parts of one position together.
- Open results and the balance are MetaTrader's own, kept in the link's history as `mt:<login>` and shown for 150 seconds after the last message.

## Languages
- Languages shown (the user's word, 2026-12-31): English, Arabic, Turkish, Spanish, Brazilian Portuguese (`pt`), French, Chinese, Korean. New text gets all of them in the same change. Russian is hidden and does not need new text. To show it again: fill what it lacks, add it to `LANGS` in `src/lib/languages.ts`, and name it in `WhatYouGet.tsx` and `PlanCards.tsx`.
- A first visit (`firstOf` in `src/lib/languages.ts`): the browser's own language when that is not English, else the main language of the country, else English. The country is that of the device's clock; no other service is asked. The language menu and the Settings buttons have a list of countries, and show the languages of the chosen country first. A saved choice always wins.
- French and Portuguese live only in `src/lib/phrases/{fr,pt}.ts`, keyed by the English text: also the page dictionaries (`*-text.ts`), the menu and the ⓘ explanations, through `inWords()` in `say.ts`. So a new English text anywhere needs a line in both files. The exceptions are the privacy policy and terms (`legal-text.ts`) and two words in `i18n.tsx`. French says "tu" (legal texts "vous") and writes a no-break space before `: ; ! ? %`; Portuguese says "você".
- New text: `say("English sentence", { vars })` from `src/lib/say.ts`, with its line in every file of `src/lib/phrases/`. Longer page texts are in `src/lib/*-text.ts`, the shared ones in `i18n.tsx` with `i18n-tr.ts`, the ⓘ explanations in `src/lib/glossary-text/`.
- Easy to forget, because no `say("…")` shows them: names in lists (`strategies.ts`), sentences the server sends (`review.py`, `plan.py`), one-line summaries of studies (`library-found.ts`), the names in the example accounts, and the phone's plan reminders (`PLAN` in `alert_text.py`; `test_plan.py` checks every rule in every language).
- One English word with two meanings needs two English texts: "Options" is the financial product, the button is "View options"; "Average entry" is a price, "Average per entry" is money.
- A sentence that names the mouse or a key has a second wording for touch screens in `TOUCH` (`say.ts`).
- Words in a row: `listed()` from `say.ts`, which uses the comma of the language (، 、).
- A customer with only MetaTrader trades: `worded()` in `say.ts` says CFD for futures in every language, "pair" for coin in English and "parite" in Turkish with the right ending. Arabic keeps عملة, which already means a currency as well as a coin.
- Turkish: speaks to the customer as "sen" (legal pages "siz"), no suffix on a blank, no plural after a number. Trade işlem, open açık, finished kapanan, win rate kazanma oranı, P&L K/Z, fees ücretler, habit alışkanlık, exchange borsa, statements Mali Tablolar, cash flow Nakit Akışı, expenses Giderler, my strategy Stratejim, day trading Gün içi işlem, Long and Short unchanged. Percentages go through `percent()` in `say.ts`: %86 in Turkish, 86% elsewhere.
- English on screen is American (behavior, color, favor), like the menu. Clock times are 18:38 in every language: dates go through `when()`, which also drops the Russian "г.".
- A sentence written by the server sends its amounts as `{"amount": n}`; `sayIt()` writes them in the customer's own number style.
- Russian sentences put a month as "октябрь 2026 — value", never after "в" or "с", which would need another ending.
- Counted words: `[n|one|two|few|many]`, where `#` is the number (Arabic 4 forms, Russian 3, Spanish, French and Portuguese 2). Example: `[n|صفقة واحدة|صفقتان|# صفقات|# صفقة]`. Or avoid counting: "Trades: {n}".
- Blanks filled by page elements (coloured amounts, links): `<Fill text parts>` from `src/components/Fill.tsx`.
- The language menu, the Settings buttons and saving the choice are in `src/components/Languages.tsx`. The choice is sent to `PUT /api/settings`, because phone alerts are written on the server (`alert_text.py`).
- Dates: `when()` from `say.ts`, never `toLocaleDateString`. In Arabic it writes the month's name.
- Check long languages too: Turkish, Spanish, French, Portuguese and Russian words are the first to be cut off on cards, buttons and lists.
- Arabic has a light Gulf voice: headings, questions, buttons and empty pages speak as people do in the Gulf (وش، ليش، وين، شوف، المرة الجاية), explanations are plain simple Arabic, legal and research texts stay formal.
- Arabic words used everywhere: exchange المنصة, win rate نسبة النجاح, fees الرسوم, net P&L صافي الربح, P&L statement قائمة الأرباح والخسائر, statements القوائم المالية, cash flow التدفق النقدي, expenses المصاريف, my strategy استراتيجيتي, trading plan خطة, day trading التداول اليومي, swing trading تداول السوينق, finished trades الصفقات المغلقة, long and short لونق وشورت, signals توصيات, plan (to pay for) باقة, phone الجوال, click اضغط, liquidated مصفّاة, habit عادة, filter فلتر and الفلاتر (تصفية is only for liquidation), all time منذ البداية, deepest drop أعمق تراجع, Sharpe ratio نسبة شارب, chance مصادفة, how many times {n}× before the noun (3× حجمك المعتاد, never "3 ضعف" or "3× من").
- Arabic was proofread line by line on 2026-12-28. Usual slips to avoid in new text: احتاج إلى (never without إلى), أي إن, سواء … أم, زاد على, مفتوحة منذ, في المتوسط, مقارنةً بـ, بعد الخسارة مباشرةً, الأيام الـ30 السابقة; no كـ for "as" (نسخ بصيغة نص), no بشكل + adjective, « » for quotes, a verb with a passive reading gets its vowels (تُحسب، أُغلقت).

## Arabic (right-to-left)
- Use logical classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`), never left/right ones.
- Add `rtl:-scale-x-100` to back and forward arrows. Never add `flex-row-reverse` for Arabic: the page direction already flips rows.
- Shared rules are in `src/index.css` under "RIGHT-TO-LEFT". When a number and its sign or unit are split across elements, wrap them in `dir="ltr"`.
- Font: IBM Plex Sans Arabic, from the site itself (`src/fonts.css`, set in `src/index.css`). Chinese and Korean use the device's own font.
- Amounts from `lib/currency.ts` fence themselves in Arabic, so "$ 36K" keeps its order anywhere.
- Text that starts with a Latin name or a number ("Binance · فوري") goes through `say()`, `fill()` or `directed()`, or the browser lays the whole line out left to right.
- Never put `ms-` or `me-` on an element with `dir="ltr"`: the gap lands on the wrong side. Use a space, or put it on the parent.
- P&L details are by coin, never by market: a coin's spot and futures symbols are put together (`src/lib/coins.ts`, `coin_line` in `statement.py`).
- Pages come back as they were left: choices with `src/lib/use-kept.ts`, the calendar's place with `src/lib/calendar-place.ts`, the scroll height with `src/lib/use-scroll.ts`.
- A hover box only tells what is not on the page already. No box on an empty day, or on a figure whose whole story is visible.
- Charts keep time running left to right in Arabic (`dir="ltr"` on the drawing); tables and calendars run right to left.

---

## Key Files
- `artifacts/api-server/src/routes/` — the routes that have not moved to `artifacts/api-python` yet (its README lists what has)
- `artifacts/trader-behavior/src/App.tsx` — TBA routing + providers
- `artifacts/trader-behavior/src/index.css` — dark charcoal theme, blue primary
- `artifacts/trader-behavior/src/lib/i18n.tsx` — EN/ES/AR/ZH/RU translations for TBA
- `artifacts/trader-behavior/src/components/TimeRangePicker.tsx` — Reusable time range picker with presets + custom calendar
- `artifacts/trader-behavior/src/components/layout/Sidebar.tsx` — accordion nav, RTL support
- `artifacts/crypto-tracker/src/lib/i18n.ts` — EN/ES/AR translations for CryptoLedger

## Deploying outside Replit
- `LAUNCH.md` has the steps. `Dockerfile` builds one program: the API also serves the built site (`lib/site.ts`, `SITE_DIR`) and applies `lib/db/drizzle/` on start (`lib/migrate.ts`, `MIGRATIONS_DIR`). `render.yaml` creates it with its database on Render.
- The browser gets the sign-in key from the server at page load (`window.__TB_CONFIG__`, `src/lib/runtime-config.ts`), so one build runs anywhere.
- Changing a table: `pnpm --filter @workspace/db generate`, and commit the new file in `lib/db/drizzle/`.
- Privacy and terms: `src/pages/Legal.tsx` (Arabic and English). Account deletion: `DELETE /api/account` (`routes/account.ts`); add any new per-customer table there.

## Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (Replit-managed)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (mailto: or https:), `ALERTS_RUN_SECRET` — phone alerts; make them with `pnpm --filter @workspace/api-server alert-keys`. Without them alerts are simply off. Never change the VAPID keys once in use: every phone would have to turn alerts on again.
- Frontend auto-detects `BASE_URL` from Vite for path-based routing

## Seeded Data
- 129 sample trades across Binance/Bybit/OKX over 45 days (mid-March to early May 2026)

- Hover boxes (2026-12-24): every chart, figure, link and title uses one box after 250 ms. `components/FollowTip.tsx` (`hover`, `tipOf`, `CURSOR`), contents in `components/Tips.tsx`, links/titles/ⓘ in `components/Hints.tsx`. New charts: `<Tooltip content={tipOf<Row>(r => <TipBox … />)} />`, never a box of their own.
- Anything new with a number needs a box too: `<Sourced>` for a figure of trades, `<TopTrade>` for one trade, `VersusTip` for two periods or groups, `BarRows` for what a total is made of, `hover(() => <TipBox … />)` on a row or card. A row or card that opens something as a whole: `{...press(() => go(path))}` from `lib/press.ts`.
