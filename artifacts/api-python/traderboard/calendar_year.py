"""One year, day by day, for the P&L calendar and the dashboard's Trends tab."""
import re
from collections import Counter
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import request_clock
from .currency import asked_currency, places
from .money import add, split
from .rounding import cents
from .trades import Trade, load_trades, tags_of

router = APIRouter()


def day_line(day: str, trades: list[Trade], tags: list[str], decimals: int = 2) -> dict[str, Any]:
    """A day's result in the usual trading-statement lines: gains and losses before costs, then fees, then the net
    figure, plus the ratios traders read alongside it. Volume is size times entry price, whatever the leverage."""
    wins, losses = [t["net"] for t in trades if t["net"] > 0], [t["net"] for t in trades if t["net"] <= 0]
    gross = [t["realized_pnl"] for t in trades]
    return {
        "date": day, "netPnl": add(trades, "net"), "realizedPnl": sum(gross), "fees": add(trades, "fees"),
        "tradeCount": len(trades), "winCount": len(wins), "lossCount": len(losses),
        "topTags": [tag for tag, _ in Counter(tags).most_common(3)], "hasMacroEvent": False,
        "grossGains": cents(sum(g for g in gross if g > 0), decimals), "grossLosses": cents(sum(g for g in gross if g < 0), decimals),
        "longs": sum(t["long"] for t in trades), "shorts": sum(bool(re.search("short|sell", t["direction"], re.I)) for t in trades),
        "volume": cents(add(trades, "notional"), decimals),
        "largestWin": cents(max(wins), decimals) if wins else 0, "largestLoss": cents(min(losses), decimals) if losses else 0,
        "avgWin": cents(sum(wins) / len(wins), decimals) if wins else 0, "avgLoss": cents(sum(losses) / len(losses), decimals) if losses else 0,
        "winSum": cents(sum(wins), decimals), "lossSum": cents(sum(losses), decimals),
    }


@router.get("/api/tba/calendar-year")
async def calendar_year(request: Request, user: str = Depends(viewer)) -> Response:
    year = request.query_params.get("year", "")
    if not re.fullmatch(r"(19|2\d)\d\d", year, re.ASCII):
        return answer(request, {"error": "year must be YYYY"}, 400)
    pool, clock = request.app.state.pool, request_clock(request)
    trades, currency = await load_trades(pool, user, clock.start_of_day(f"{year}-01-01"), clock.end_of_day(f"{year}-12-31"), clock, asked_currency(request))
    finished = [t for t in trades if t["net"] is not None]
    tags = await tags_of(pool, finished)
    days = [day_line(day, ts, [tag for t in ts for tag in tags[t["id"]]], places(currency)) for day, ts in split(finished, lambda t: t["day"]).items()]
    wins = sum(d["winCount"] for d in days)
    return answer(request, {"year": year, "days": days, "yearSummary": {
        "totalNetPnl": sum(d["netPnl"] for d in days), "totalTrades": len(finished), "winRate": wins / len(finished) if finished else 0, "tradingDays": len(days),
    }}, currency=currency)
