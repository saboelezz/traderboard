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
  api-spec/            # OpenAPI 3.0 spec (openapi.yaml) — source of truth
  api-zod/             # Generated Zod validation schemas (DO NOT EDIT)
  api-client-react/    # Generated React Query hooks via Orval (DO NOT EDIT)
  db/                  # Drizzle ORM + PostgreSQL
```

### Shared Backend (artifacts/api-server)
- **Framework**: Express + TypeScript
- **Validation**: Zod (via generated schemas in lib/api-zod)
- **Database**: PostgreSQL via Drizzle ORM
- Routes at `artifacts/api-server/src/routes/`

---

## CryptoLedger Pages
| Route | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Portfolio stats, PnL bar chart, live price ticker |
| `/trades` | Trade Ledger | Filterable table, add/delete trades modal |
| `/positions` | Open Positions | Spot/Futures/Options cards with unrealized PnL |
| `/analytics` | Analytics | Daily PnL, cumulative line, fees breakdown |
| `/insights` | Insights | Algorithmic behavioral insights |
| `/import` | Import | CSV drag-drop upload or paste |
| `/api-status` | API Status | Exchange health check (Binance/Bybit/OKX) |
| `/risk` | Risk | Risk metrics and position sizing |
| `/backtest` | Backtest | Strategy backtesting |
| `/plans` | Plans | Subscription plans |
| `/diagnostics` | Diagnostics | System diagnostics |
| `/settings` | Settings | Language, theme, currency, privacy |

## Trader Behavior Analytics Pages
| Route (under /trader-behavior/) | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Preset KPI tiles (5 views A–E), month calendar, behavior trends |
| `/day/:date` | Day View | Trade evidence tagging, journal (mood/sleep/plan), day summary |
| `/trades` | Trades Ledger | Advanced filters (asset, exchange, direction, type, leverage/PnL range, dates, tags), duration column, narrative feed, pivot charts |
| `/behavior` | Behavior Analytics | Evidence-based score and measures, tag impact, 24h activity, hold time |
| `/calendar` | Calendar | Month/year calendar views |
| `/strategy` | Strategy & Assets | Placeholder — breakdown by asset, strategy, exchange |
| `/heatmaps` | Heatmaps | Yearly/monthly/weekly heat grids |
| `/risk` | Risk | Sharpe/Sortino/VaR metrics, drawdown in dollars, concentration pie, asset exposure |
| `/pnl-breakdown` | PnL Breakdown | Placeholder |
| `/trends` | Trends | Rolling P&L (7d/30d/90d), win rate trend, avg size trend, day-of-week performance |
| `/reports` | Reports | Date-range summary, daily P&L chart, asset breakdown, CSV export, print |
| `/news` | News | CryptoCompare news feed with categories and time-ago |
| `/fundamentals` | Fundamentals | Market cap, BTC/ETH prices, gas tracker, upcoming US releases |
| `/import` | Import | File upload or paste with a preview before saving; read-only API import for Binance/Bybit |
| `/source-health` | Source Health | Data source connection status |
| `/settings` | Settings | Theme, language (EN/ES/AR/ZH/RU), currency, privacy |

## TBA Layout & i18n
- **AppLayout**: Collapsible sidebar (accordion groups: Analytics, Trading, Data, Other) + clean top banner (logo + TodayStatChip + toggle only)
- **i18n**: 5 languages (en, es, ar, zh, ru) with RTL support for Arabic; translations cover nav, dashboard, behavior, trades, settings, import, sourceHealth, dayview sections
- **KPI Preset system**: 5 presets (Today's Focus, Recent History, Mid-Term, Long View, Full Snapshot) — saves to localStorage; clicking a card reveals Trades by Pair drill-down panel
- **Color scheme**: Blue primary (#1D4ED8), single-hue KPI tile scale (blue-900 → blue-500)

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
| GET | /api/portfolio/summary | Stats (balance, PnL, win rate) |
| GET | /api/portfolio/pnl | Daily PnL history |
| GET | /api/trades | Trade list with advanced filtering/pagination (direction, leverage/PnL range, dates, tags, duration) |
| GET | /api/trades/analytics | Unpaginated trade analytics for pivot charts (same filters) |
| GET | /api/trades/narrative | Narrative summary of trading activity (same filters) |
| POST | /api/trades | Add a trade by hand |
| PUT | /api/trades/:id | Change a trade added by hand (409 for imported trades) |
| DELETE | /api/trades/:id | Delete a trade added by hand (409 for imported trades) |
| POST | /api/trades/import | Import a trade file; `dryRun: true` returns the preview only |
| GET | /api/positions | Open positions |
| GET | /api/insights | Behavioral insights |
| GET | /api/exchange/prices | Live prices (Binance public API) |
| GET | /api/exchange/status | Exchange API health |
| GET | /api/settings | User settings |
| PUT | /api/settings | Update settings |

### Trader Behavior Analytics
| Method | Path | Description |
|--------|------|-------------|
| GET/PUT | /api/alerts, /api/alerts/settings | Phone alert times and status |
| POST/DELETE | /api/alerts/devices | This browser's push address |
| POST | /api/alerts/test | Test alert to the trader's devices |
| POST | /api/alerts/run | Sends due alerts; needs header x-alerts-secret, no login |
| GET/POST | /api/check-in | Today's mood and sleep, how such days went, today's patterns |
| GET | /api/review | Review of any period (from=YYYY-MM-DD&to=YYYY-MM-DD, at most 366 days): totals, the period before, five behaviours, mood/sleep/plan, weekdays, day by day |
| GET | /api/tba/calendar | Calendar aggregation by month (month=YYYY-MM) |
| GET | /api/tba/day/:date | Day drill-down with trades and journal |
| GET | /api/tba/behavior | Behavior analytics report (period=week|month|quarter|all) |
| POST | /api/tba/trades/:id/tags | Add behavior tag to trade |
| DELETE | /api/tba/trades/:id/tags/:tag | Remove tag from trade |
| GET | /api/tba/journal/:date | Get day journal |
| PUT | /api/tba/journal/:date | Upsert day journal |
| GET | /api/tba/source/health | Source health status |
| GET | /api/tba/capital-efficiency | Capital efficiency analytics (period=week\|month\|quarter\|year\|all) |
| GET | /api/tba/income-statement | Income statement with leverageAnalysis (period=month\|quarter\|year\|all) |
| GET | /api/tba/risk | Risk metrics: Sharpe, Sortino, VaR, drawdown, concentration (period=week\|month\|quarter\|year\|all) |
| GET | /api/tba/trends | Rolling P&L, win rate trend, avg size trend, day-of-week performance |
| GET | /api/tba/reports/summary | Date-range report with CSV export (from=YYYY-MM-DD&to=YYYY-MM-DD) |
| GET | /api/tba/fear-greed | Single-source Fear & Greed Index (Alternative.me) |
| GET | /api/tba/fear-greed-multi | Multi-source Fear & Greed (Alternative.me + CoinGlass + Social Sentiment), composite scoring, timeframe param |
| GET | /api/tba/news | CryptoCompare news feed (proxied, graceful fallback) |
| GET | /api/tba/fundamentals | CoinGecko global data, BTC/ETH prices, Etherscan gas tracker |

---

## Behavior Analysis
Method, studies and limits: `docs/BEHAVIOR_METHOD.md`. Engine: `artifacts/api-server/src/lib/behavior-evidence.ts` (tests: `pnpm --filter @workspace/api-server test`).
`trades.closed_at` is required for most measures. For exchange files it is the last fill of the trade.

---

## Importing trades
- `lib/trade-file.ts` reads the file, `lib/round-trips.ts` pairs buys with sells, `lib/trade-store.ts` saves. `lib/exchange-fills.ts` reads Binance and Bybit. Tests sit next to them.
- Nothing is guessed: unreadable rows are listed, unknown columns and dates such as 05/11/2026 are put to the customer.
- Only dollar-priced pairs. Coin-margined contracts are refused. Fees paid in another coin (BNB) are reported, not counted.
- Page text is in `trader-behavior/src/lib/import-text.ts` (5 languages). The API returns codes, never sentences.

## Getting-started guide
- `trader-behavior/src/components/Guide.tsx`, text in `lib/guide-text.ts` (5 languages), data from `GET/POST /api/guide`.
- Steps tick themselves off from the customer's own data. Only "report opened" and "guide hidden" are stored, in `settings`.
- `NoTradesNotice` explains empty pages. Add a new page built from trades to `TRADE_PAGES`.

## Review page
- `trader-behavior/src/pages/Review.tsx`, text in `lib/review-text.ts` (5 languages), data from `GET /api/review` (`routes/review.ts`, logic in `lib/period-review.ts` with tests).
- Week, month, quarter or chosen dates; weeks start on Sunday. The period is in the address (`/review?kind=week&from=&to=`).
- Describes one period; it does not claim a habit. Method and sources: `docs/BEHAVIOR_METHOD.md`, "Period review". No market charts or trading signals (product decision).

## Phone alerts
- Three alerts, each with a time and days, in the trader's time zone: pre-trade check-in (opens `/check-in`), morning pattern warning (weakest weekday or costliest habit of the last 30 days; nothing is sent when nothing stands out), import reminder (skipped if trades were added in the last day).
- Server: `lib/web-push.ts` (Web Push with Node crypto, tested against RFC 8291), `lib/alert-messages.ts` (timing, facts, words in 5 languages), `lib/alert-runner.ts` (sending), `routes/alerts.ts`. Tables `alert_settings`, `push_devices`, `alert_log` (one row per alert per day, claimed before sending, so nothing goes out twice).
- Sending: a timer runs every minute while the server is awake. Autoscale hosting sleeps, so something must call `POST /api/alerts/run` with header `x-alerts-secret: $ALERTS_RUN_SECRET` every few minutes, or the hosting must be always on. An alert still goes out up to 60 minutes after its time.
- Site: `public/sw.js` (shows alerts, opens the page when tapped; caches nothing), `public/manifest.webmanifest` and `public/icons/` (installable), `lib/push.ts`, `components/AlertSettings.tsx` on Settings, `pages/CheckIn.tsx`, text in `lib/alerts-text.ts`.
- iPhone and iPad only allow alerts once the site is added to the Home Screen (iOS 16.4 or later).
- Device addresses are accepted only from the known push services (Google, Mozilla, Apple, Microsoft), so the server never posts anywhere else.

## Trades added by hand
- Form: `trader-behavior/src/components/TradeForm.tsx`, text in `lib/trade-form-text.ts` (5 languages). Opens from the Trades page, or from any link to `/trades?add=1`.
- Rules: `api-server/src/lib/manual-trade.ts` (tests next to it). Saved like an imported trade: "buy"/"sell", amount in coins, result before fees, so every page counts it the same way.
- A hand-added trade has no `source_key`. Only those can be changed or deleted; imported trades are rebuilt from the file on each import.
- Spot is long only. Options are not offered.

## Numbers
- One rule everywhere (`lib/trade-result.ts`): only closed trades count, and a trade wins when it makes money after fees.
- Days, months and hours follow the customer's time zone. The site stores it in the `tb_tz` cookie; use `lib/user-time.ts`, never UTC dates. A trade belongs to the day it was opened.
- Economic dates in `lib/macro-events.ts` are copied from the agencies' calendars. Add 2028 when it is published (BLS and Federal Reserve, usually in the second half of 2027).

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

## Arabic (right-to-left)
- Use logical classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`), never left/right ones.
- Add `rtl:-scale-x-100` to back and forward arrows. Never add `flex-row-reverse` for Arabic: the page direction already flips rows.
- Shared rules are in `src/index.css` under "RIGHT-TO-LEFT". When a number and its sign or unit are split across elements, wrap them in `dir="ltr"`.

---

## Generated Code (DO NOT EDIT DIRECTLY)
- `lib/api-zod/src/generated/api.ts` — regenerated from `lib/api-spec/openapi.yaml`
- `lib/api-client-react/src/generated/api.ts` — regenerated from openapi.yaml
- To regenerate: `pnpm run --filter @workspace/api-spec codegen`

## Key Files
- `lib/api-spec/openapi.yaml` — source of truth for the API contract
- `artifacts/api-server/src/routes/tba.ts` — all TBA backend routes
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
