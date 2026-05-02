# CryptoLedger — Full-Stack Crypto Portfolio & Income Tracker

## Overview
A comprehensive crypto portfolio tracker with multi-exchange support, multilingual UI, three themes, CSV import, daily PnL tracking, open positions view, behavioral insights, and privacy mode.

## Architecture

### Monorepo Structure (pnpm workspaces)
```
artifacts/
  crypto-tracker/      # React + Vite frontend (port 18662)
  api-server/          # Express backend (port 8080)
lib/
  api-spec/            # OpenAPI 3.0 spec (openapi.yaml)
  api-zod/             # Generated Zod validation schemas
  api-client-react/    # Generated React Query hooks (Orval)
  db/                  # Drizzle ORM + PostgreSQL
```

### Frontend (artifacts/crypto-tracker)
- **Framework**: React 18 + Vite + TypeScript
- **Routing**: Wouter
- **State**: TanStack Query (React Query)
- **Styling**: Tailwind CSS v4 + CSS custom properties
- **Charts**: Recharts
- **Forms**: React Hook Form
- **UI**: Radix UI component library (shadcn/ui style)

### Backend (artifacts/api-server)
- **Framework**: Express + TypeScript
- **Validation**: Zod (via generated schemas in lib/api-zod)
- **Database**: PostgreSQL via Drizzle ORM
- **External APIs**: Binance, Bybit, OKX public endpoints (no auth required)

## Pages
| Route | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Portfolio stats, PnL bar chart, live price ticker, insights preview |
| `/trades` | Trade Ledger | Filterable table, add/delete trades modal |
| `/positions` | Open Positions | Spot/Futures/Options cards with unrealized PnL |
| `/analytics` | Analytics | Daily PnL bars, cumulative line, fees breakdown, trade activity |
| `/insights` | Insights | Algorithmic behavioral insights |
| `/import` | Import | CSV drag-drop upload or paste |
| `/api-status` | API Status | Real-time exchange health check (Binance/Bybit/OKX) |
| `/settings` | Settings | Language, theme, currency, privacy, alerts |

## Features
- **Multi-exchange**: Binance, Bybit, OKX, Manual
- **Instrument types**: Spot, Futures, Options (Greeks: Coming Soon)
- **Multilingual**: English, Spanish, Arabic (with RTL layout for Arabic)
- **Themes**: Dark (default navy/amber/teal), Light, High Contrast
- **Privacy mode**: Blurs balance numbers (toggle in sidebar or settings)
- **CSV import**: Drag-drop or paste CSV with column mapping
- **Daily PnL**: 7-day / 30-day breakdown with fees and funding costs
- **Insights**: Win rate, best exchange, behavioral trends (algorithmic)
- **Options positions**: Marked "Coming Soon" for Greeks/liquidation data

## Database Schema (PostgreSQL)
### `trades` table
- id, timestamp, exchange, instrumentType, asset, symbol, direction
- positionSize, entryPrice, exitPrice (nullable), fees, fundingRate
- realizedPnl (nullable), isOpen, remarks, expiry, strikePrice, optionType

### `settings` table
- userId, language, theme, currency, privacyMode
- alertUnrealizedPnlThreshold, alertFundingCostThreshold

## API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/health | Health check |
| GET | /api/portfolio/summary | Stats (balance, PnL, win rate) |
| GET | /api/portfolio/pnl | Daily PnL history (days=7\|30) |
| GET | /api/trades | Trade list with filtering/pagination |
| POST | /api/trades | Create trade |
| DELETE | /api/trades/:id | Delete trade |
| POST | /api/trades/import | CSV import |
| GET | /api/positions | Open positions |
| GET | /api/insights | Behavioral insights |
| GET | /api/exchange/prices | Live prices (Binance public API) |
| GET | /api/exchange/status | Exchange API health |
| GET | /api/settings | User settings |
| PUT | /api/settings | Update settings |

## Generated Code
- **DO NOT edit** `lib/api-zod/src/generated/api.ts` directly (re-generated from OpenAPI spec)
- **Exception**: The `days` param coercion fix in `GetPortfolioPnlQueryParams` must be preserved after any re-generation
- **DO NOT edit** `lib/api-client-react/src/generated/api.ts` directly

## Key Files
- `artifacts/crypto-tracker/src/App.tsx` — routing, providers
- `artifacts/crypto-tracker/src/lib/settings-context.tsx` — theme/lang/privacy global state
- `artifacts/crypto-tracker/src/lib/i18n.ts` — EN/ES/AR translations
- `artifacts/crypto-tracker/src/lib/format.ts` — currency/PnL formatters
- `artifacts/crypto-tracker/src/components/Layout.tsx` — sidebar + mobile drawer
- `artifacts/api-server/src/routes/portfolio.ts` — PnL and summary logic
- `lib/api-spec/openapi.yaml` — source of truth for API contract

## Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (Replit-managed)
- Frontend auto-detects `BASE_URL` from Vite for proper path-based routing

## Seeded Data
17 sample trades across Binance/Bybit/OKX with spot/futures/options instruments.
