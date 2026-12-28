# TraderBoard's server in Python

FastAPI, with the same PostgreSQL database as before. It stands in front of the older Node server
(`artifacts/api-server`): addresses that have moved are answered here, everything else is passed on unchanged.
The site never notices which one answered.

## Moved

The trades, calendar, Strategies, Assets, Behaviour, Review, Risk, Trends, Reports, Open Trades, Money In & Out, Settings, Check-in, Rule Test and My Strategy pages, phone alerts, notifications, single trades, and everything the dashboard asks for except live balances (`/api/tba/live`, still in the older server because it reads the
exchanges) and Trends (`/api/trends-monthly`).

| Address | File |
|---|---|
| `GET /api/board`, `/api/board/trades`, `/api/board/answers`, `/api/changes` | `board.py`, rules in `money.py` and `habits.py` |
| `GET /api/pnl-breakdown`, `/api/pnl-breakdown/coins` | `statement.py`, periods in `periods.py` |
| `GET /api/tba/calendar-year` | `calendar_year.py` |
| `GET /api/tba/balance` | `balance.py` |
| `GET /api/trades`, `/api/trades/overview`, `/analytics`, `/narrative` | `trade_list.py` |
| `POST /api/trades`, `GET`, `PUT` and `DELETE /api/trades/{id}` (typed in by hand) | `typed_trades.py`, names in `symbols.py` |
| `GET /api/trade-story/{id}`, its `note` and `journal`, `/api/tba/trades/{id}/tags` | `trade_story.py` |
| `GET /api/trade-story/{id}/chart` | `trade_chart.py` |
| `GET /api/tba/first-year`, `/calendar`, `/day/{date}`, `/journal/{date}` | `days.py` |
| `GET /api/tba/strategy-trades`, `/asset-moves`, `/money-moves` | `strategy.py` |
| `GET /api/tba/behavior`, `/api/tba/behavior/deep` | `behavior.py`, the evidence for habits in `evidence.py` |
| `GET /api/review` | `review.py` |
| `GET /api/risk-view`, `/api/tba/risk` | `risk.py` |
| `GET /api/market`, `/api/market/you` | `market.py`, US dates in `macro_dates.py` |
| `GET /api/trends-monthly` | `trends.py` |
| `GET /api/tba/reports/summary` | `reports.py` |
| `GET /api/positions-view` | `positions.py` |
| `GET /api/payments` | `payments.py` |
| `GET /api/coverage` | `coverage.py` |
| `GET /api/accuracy` | `accuracy.py` |
| `GET` and `POST /api/guide` | `guide.py` |
| `GET` and `PUT /api/settings` | `preferences.py` |
| `/api/alerts` with its `devices`, `test` and `run` | `alerts.py`, sending in `alert_sender.py`, words in `alert_text.py`, encryption in `push.py` |
| `GET` and `POST /api/check-in` | `check_in.py` |
| `GET /api/rule-test` | `rule_test.py` |
| `GET`, `PUT` and `DELETE /api/plan`, `GET /api/plan/check`, `/api/plan/open` | `plan.py`: the strategy a customer chose and the trades past it; the strategies themselves are in the site's `lib/strategies.ts` |
| `GET` and `POST /api/notifications` | `notifications.py` |

Reading trades is in `trades.py`, who is asking in `auth.py`, currencies in `currency.py`.

## Moving the next address

1. Write it here, with tests in `tests/` for its rules.
2. Add its questions to `scripts/compare_servers.py` and run it on a real account until every value is the same.
3. Remove it from the older server.

Routes use `viewer` (the example account may look too) or `signed_in`. The older server still writes the example account's trades, payments and daily balance (`lib/example-trades.ts`).
Database tables are described and changed in `lib/db` until the older server is gone.

## Running

    pip install -r requirements.txt pytest
    python -m pytest tests
    DATABASE_URL=... OLD_SERVER=http://127.0.0.1:3001 PORT=3000 python -m traderboard

With `OLD_SERVER_CMD` it also starts and stops the older server, as in the `Dockerfile`.
