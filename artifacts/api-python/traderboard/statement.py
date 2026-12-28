"""The P&L statement: one column per week, month, quarter or year, the way an accountant lists periods side by side.

Rows: what winning trades made, losing trades lost (before fees) and the fees paid, each also by coin, and the
result; then the same result split by habit (money.py). A trade belongs to the period it was opened in.
"""
import asyncio
from typing import Any, NamedTuple

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import Clock, now_ms, request_clock, to_ms
from .currency import asked_currency
from .fee_parts import add_fee_parts, total_parts
from .habits import HABIT_ORDER
from .money import HISTORY_DAYS, Days, add, money_board, split
from .periods import add_days, asked_span
from .trades import Trade, by_name, load_trades, query_text

router = APIRouter()
Column = dict[str, Any]
LINE = ("trades", "won", "lost", "fees")


def coin_line(symbol: str, trades: list[Trade]) -> dict[str, Any]:
    """What one symbol adds to a column: `won` and `lost` before fees. The site puts the symbols of a coin together."""
    gross = [t["realized_pnl"] for t in trades]
    return {"symbol": symbol, "trades": len(trades), "won": sum(g for g in gross if g > 0), "lost": sum(g for g in gross if g < 0), "fees": add(trades, "fees")}


def column(period: Column, trades: list[Trade], history: list[Trade], clock: Clock) -> Column:
    board = money_board(trades, history, clock)
    finished = [t for t in trades if t["net"] is not None]
    winners, losers = [t for t in finished if t["realized_pnl"] > 0], [t for t in finished if t["realized_pnl"] < 0]
    wins = sum(t["net"] > 0 for t in finished)
    coins = [coin_line(symbol, ts) for symbol, ts in split(finished, lambda t: t["symbol"]).items()]
    won, lost, paid = add(winners, "realized_pnl"), add(losers, "realized_pnl"), add(finished, "fees")
    return {
        **period, "finished": len(finished), "open": len(trades) - len(finished), "wins": wins, "winRate": wins / len(finished) if finished else None,
        "winTrades": len(winners), "winGross": won, "lossTrades": len(losers), "lossGross": lost, "coins": coins, "feesTotal": paid, "feeParts": total_parts(finished), "net": won + lost - paid,
        **{k: board[k] for k in ("habits", "habitsNet", "habitTrades", "other")}, "tradingDays": len({t["day"] for t in finished}), "volume": add(finished, "notional"),
    }


def total(columns: list[Column]) -> Column:
    """All columns added into one."""
    coins: dict[str, dict[str, Any]] = {}
    for line in (line for c in columns for line in c["coins"]):
        mine = coins.setdefault(line["symbol"], {"symbol": line["symbol"], **dict.fromkeys(LINE, 0)})
        for k in LINE:
            mine[k] += line[k]
    sums = {k: sum(c[k] for c in columns) for k in ("finished", "wins", "winTrades", "winGross", "lossTrades", "lossGross", "feesTotal", "net",
                                                     "habitsNet", "habitTrades", "tradingDays", "volume")}
    return {
        "month": "total", "from": columns[0]["from"], "to": columns[-1]["to"], "partial": False, **sums,
        "open": columns[-1]["open"], "winRate": sums["wins"] / sums["finished"] if sums["finished"] else None, "coins": list(coins.values()),
        "habits": [{"id": h, **{k: sum(c["habits"][i][k] for c in columns) for k in ("trades", "net", "fees")}} for i, h in enumerate(HABIT_ORDER)],
        "other": {k: sum(c["other"][k] for c in columns) for k in ("trades", "net")},
        "feeParts": {k: sum(c["feeParts"][k] for c in columns) for k in columns[0]["feeParts"]},
    }


def statement(trades: list[Trade], periods: list[Column], clock: Clock) -> dict[str, Any]:
    """`trades` must reach back HISTORY_DAYS before the first period, so its habits are measured like the others'."""
    days = Days(trades)
    columns = [column(p, days.between(p["from"], p["to"]), days.before(p["from"]), clock) for p in periods]
    return {"months": columns, "total": total(columns)}


def coins_over_time(trades: list[Trade], periods: list[Column]) -> dict[str, Any]:
    """What each coin made or lost in each period, best first. A column adds up to that period's result on the statement."""
    days, coins = Days(trades), {}
    for i, p in enumerate(periods):
        for symbol, ts in split([t for t in days.between(p["from"], p["to"]) if t["net"] is not None], lambda t: t["symbol"]).items():
            # `net` stays None in a period with no finished trade, which is not the same as breaking even.
            cells = coins.setdefault(symbol, [{"trades": 0, "wins": 0, "net": None} for _ in periods])
            cells[i] = {"trades": len(ts), "wins": sum(t["net"] > 0 for t in ts), "net": add(ts, "net")}
    rows = []
    for symbol, cells in coins.items():
        nets = [c["net"] for c in cells if c["net"] is not None]
        rows.append({"symbol": symbol, "months": cells, "trades": sum(c["trades"] for c in cells), "wins": sum(c["wins"] for c in cells), "net": sum(nets),
                     "losingMonths": sum(n < 0 for n in nets), "activeMonths": len(nets)})
    return {"months": periods, "coins": sorted(rows, key=lambda r: (-r["net"], by_name(r["symbol"])))}


class Asked(NamedTuple):
    trades: list[Trade]
    currency: str
    clock: Clock
    periods: list[Column]
    about: dict[str, Any]


async def asked_periods(request: Request, user: str, history: int, moves: bool) -> Asked | None:
    """?by=month&count=6: the periods a page asks for, with the trades they need: `history` days before them as well,
    where habits are measured against the trades before. `count` may be "all"; `from` and `to` ask for exact dates."""
    pool, clock = request.app.state.pool, request_clock(request)
    today, (by, count, first, last) = clock.day(now_ms()), (query_text(request, k) for k in ("by", "count", "from", "to"))
    oldest = await pool.fetchval("select min(timestamp) from trades where user_id = $1", user)
    span = asked_span(by, count, first, last, today, clock.day(to_ms(oldest)) if oldest else None)
    if not span:
        return None
    trades, currency = await load_trades(pool, user, clock.start_of_day(add_days(span.columns[0]["from"], -history)), clock.end_of_day(span.last),
                                         clock, asked_currency(request), moves=moves)
    return Asked(trades, currency, clock, span.columns, {"today": today, "by": span.by, "steps": span.steps, "from": span.first, "to": span.last, "hasTrades": oldest is not None})


@router.get("/api/pnl-breakdown")
async def pnl_statement(request: Request, user: str = Depends(viewer)) -> Response:
    asked = await asked_periods(request, user, HISTORY_DAYS, moves=True)
    if not asked:
        return answer(request, {"error": "Those dates can't be used."}, 400)
    await add_fee_parts(request.app.state.pool, user, asked.trades)
    return answer(request, {**asked.about, **await asyncio.to_thread(statement, asked.trades, asked.periods, asked.clock)}, currency=asked.currency)


@router.get("/api/pnl-breakdown/coins")
async def pnl_coins(request: Request, user: str = Depends(viewer)) -> Response:
    asked = await asked_periods(request, user, 0, moves=False)
    if not asked:
        return answer(request, {"error": "Those dates can't be used."}, 400)
    return answer(request, {**asked.about, **coins_over_time(asked.trades, asked.periods)}, currency=asked.currency)
