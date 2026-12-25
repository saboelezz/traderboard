"""The Trends page: "Am I getting better?" One row per week, month, quarter or year with the numbers that show progress
against emotional trading: the result, what trades with a habit made or lost (money.py), the behaviour score when the
period has enough trades (evidence.py), and how much bigger trades were right after a loss. A trade belongs to the
period it was opened in."""
import asyncio
from bisect import bisect_right
from statistics import median
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import Clock, to_ms
from .currency import day_ms
from .evidence import analyse
from .money import HISTORY_DAYS, Days, add, money_board
from .statement import asked_periods
from .trades import Trade

router = APIRouter()
SIZE_MIN = 5  # sizes after a loss are compared from this many trades on each side


def after_a_loss(trades: list[Trade]) -> set[int]:
    """The trades opened when the last one to close before them had lost."""
    closed = sorted((t for t in trades if t["net"] is not None and t["closed_ms"] is not None), key=lambda t: t["closed_ms"])
    ends = [t["closed_ms"] for t in closed]
    return {t["id"] for t in trades if (i := bisect_right(ends, t["opened_ms"])) and closed[i - 1]["net"] < 0}


def trends(trades: list[Trade], periods: list[dict[str, Any]], clock: Clock) -> list[dict[str, Any]]:
    """`trades` must reach back HISTORY_DAYS before the first period, so its habits are measured like the others'."""
    days, lost_before, rows = Days(trades), after_a_loss(trades), []
    for p in periods:
        period = days.between(p["from"], p["to"])
        board, done = money_board(period, days.before(p["from"]), clock), [t for t in period if t["net"] is not None]
        trading_days = len({t["day"] for t in done})
        after, other = ([t["notional"] for t in period if (t["id"] in lost_before) is lost] for lost in (True, False))
        usual = median(other) if min(len(after), len(other)) >= SIZE_MIN else 0
        ahead = (day_ms(p["from"]) - to_ms(clock.start_of_day(p["from"]))) // 60_000
        score = analyse(done, ahead)["score"] if done else None
        rows.append({
            **p, "finished": len(done), "tradingDays": trading_days, "net": add(done, "net"), "winRate": sum(t["net"] > 0 for t in done) / len(done) if done else None,
            "habitsNet": board["habitsNet"], "habitTrades": board["habitTrades"], "score": score and score["points"],
            "sizeAfterLoss": median(after) / usual if usual > 0 else None, "tradesPerDay": len(done) / trading_days if trading_days else None,
        })
    return rows


@router.get("/api/trends-monthly")
async def trends_page(request: Request, user: str = Depends(viewer)) -> Response:
    asked = await asked_periods(request, user, HISTORY_DAYS, moves=True)
    if not asked:
        return answer(request, {"error": "Those dates can't be used."}, 400)
    # Beside the server's other work, or everyone would wait for it.
    rows = await asyncio.to_thread(trends, asked.trades, asked.periods, asked.clock)
    return answer(request, {**asked.about, "months": rows}, currency=asked.currency)
