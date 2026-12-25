"""Futures trades open longer than nine in ten of the trader's winning ones: the point where holding on has usually
stopped paying. Spot is left out: coins are often kept on purpose. The limit comes from all winners, not the latest:
someone who starts holding on would otherwise move their own limit up. There are no live prices here, so nothing says
whether the open trade is winning now, and nothing says to close it."""
import math
from datetime import datetime, timedelta
from typing import Any

from .clock import iso, to_ms
from .coin_moves import is_long

MIN_WINNERS = 10  # fewer give no limit
HOUR = 3_600_000
# A connected account must have been read this recently, or a trade may have closed without us knowing.
FRESH = timedelta(minutes=30)


def hold_limit(winners: list[int]) -> int | None:
    """Nine in ten winning trades closed within this long. None with too few to say."""
    return sorted(winners)[math.ceil(len(winners) * 0.9) - 1] if len(winners) >= MIN_WINNERS else None


def long_open(trades: list[dict[str, Any]], now: int) -> dict[str, Any]:
    done = [(t["closed_ms"] - t["opened_ms"], t["net"]) for t in trades if t["net"] is not None and t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"]]
    limit = hold_limit([held for held, net in done if net > 0])
    if limit is None:
        return {"limitHours": None, "past": {"trades": 0, "wins": 0, "net": 0}, "open": []}
    past = [net for held, net in done if held > limit]
    still = sorted((t for t in trades if t["is_open"] and now - t["opened_ms"] > limit), key=lambda t: t["opened_ms"])
    return {
        "limitHours": limit / HOUR, "past": {"trades": len(past), "wins": sum(n > 0 for n in past), "net": sum(past)},
        "open": [{"id": t["id"], "symbol": t["symbol"], "exchange": t["exchange"], "long": is_long(t["direction"]), "openedAt": iso(t["opened_ms"]),
                  "hoursOpen": (now - t["opened_ms"]) / HOUR} for t in still],
    }


async def open_too_long(pool: Any, user: str, now: datetime) -> dict[str, Any]:
    trades = [{**r, "opened_ms": to_ms(r["timestamp"]), "closed_ms": to_ms(r["closed_at"]) if r["closed_at"] else None,
               "net": None if r["is_open"] or r["realized_pnl"] is None else r["realized_pnl"] - r["fees"]} for r in await pool.fetch(
        "select id, symbol, exchange, direction, timestamp, closed_at, is_open, realized_pnl, fees from trades where user_id = $1 and instrument_type = 'futures'", user)]
    fresh = {r["exchange"] for r in await pool.fetch(
        "select exchange from exchange_links where user_id = $1 and market = 'futures' and last_ok_at >= $2", user, now - FRESH)}
    found = long_open(trades, to_ms(now))
    # Not up to date where the exchange is not connected: the trade may have closed since.
    return {**found, "open": [{**t, "upToDate": t["exchange"] in fresh} for t in found["open"]]}
