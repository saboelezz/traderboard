"""Where a period's result came from: fees, the trader's habits, coins and other splits.

Every finished trade is counted once: a trade showing several habits goes to the first in HABIT_ORDER. So the
habit lines and "other trades" always add up to the period's result. Nothing here is a guess about what would
have happened: each line is the actual result of the trades in it.
"""
from bisect import bisect_left, bisect_right
from typing import Any, Callable, Iterable

from .clock import Clock
from .habits import HABIT_ORDER, HISTORY_DAYS, find_habits, main_habit
from .periods import add_days
from .trades import Trade



class Days:
    """Trades, oldest first, found by the day they were opened."""

    def __init__(self, trades: list[Trade]) -> None:
        self.trades, self.days = trades, [t["day"] for t in trades]

    def between(self, first: str, last: str) -> list[Trade]:
        return self.trades[bisect_left(self.days, first):bisect_right(self.days, last)]

    def before(self, day: str) -> list[Trade]:
        return self.between(add_days(day, -HISTORY_DAYS), add_days(day, -1))


def add(trades: Iterable[Trade], field: str) -> float:
    return sum(t[field] for t in trades)


def line(finished: list[Trade], habit_of: dict[int, str]) -> dict[str, Any]:
    """One row of a split: a coin, an exchange, a side."""
    wins, flagged = sum(t["net"] > 0 for t in finished), [t for t in finished if t["id"] in habit_of]
    return {"trades": len(finished), "wins": wins, "winRate": wins / len(finished), "gross": add(finished, "realized_pnl"),
            "fees": add(finished, "fees"), "net": add(finished, "net"), "habitNet": add(flagged, "net"), "habitTrades": len(flagged)}


def split(finished: list[Trade], key_of: Callable[[Trade], Any]) -> dict[Any, list[Trade]]:
    parts: dict[Any, list[Trade]] = {}
    for t in finished:
        parts.setdefault(key_of(t), []).append(t)
    return parts


def totals(trades: list[Trade]) -> dict[str, Any]:
    finished = [t for t in trades if t["net"] is not None]
    wins = sum(t["net"] > 0 for t in finished)
    return {"trades": len(trades), "finished": len(finished), "open": len(trades) - len(finished), "wins": wins, "losses": len(finished) - wins,
            "gross": add(finished, "realized_pnl") if finished else None, "fees": add(finished, "fees"), "net": add(finished, "net"),
            "winRate": wins / len(finished) if finished else None, "tradingDays": len({t["day"] for t in trades})}


def money_board(everything: list[Trade], history: list[Trade], clock: Clock, keep: Callable[[Trade], bool] | None = None,
                groups: bool = False) -> dict[str, Any]:
    """`keep` narrows what is counted, not what the habits are found in: a rushed trade on one coin after a loss
    on another is still rushed when only the first coin is shown."""
    found = find_habits(everything, history, clock)
    habit_of = {t["id"]: h for t in everything if t["net"] is not None and (h := main_habit(found[t["id"]]))}
    period = [t for t in everything if keep(t)] if keep else everything
    finished = [t for t in period if t["net"] is not None]
    by_habit = split(finished, lambda t: habit_of.get(t["id"]))
    habits = [{"id": h, "trades": len(ts := by_habit.get(h, [])), "net": add(ts, "net"), "fees": add(ts, "fees")} for h in HABIT_ORDER]
    others = by_habit.get(None, [])

    def rows(key_of: Callable[[Trade], str]) -> list[dict[str, Any]]:
        return sorted(({"key": key, **line(ts, habit_of)} for key, ts in split(finished, key_of).items()), key=lambda r: -r["net"])

    board = {
        "totals": totals(period), "habits": habits, "habitsNet": sum(h["net"] for h in habits), "habitTrades": sum(h["trades"] for h in habits),
        "other": {"trades": len(others), "net": add(others, "net")},
        "coins": sorted(({"symbol": symbol, "market": market, **line(ts, habit_of)}
                         for (market, symbol), ts in split(finished, lambda t: (t["instrument_type"], t["symbol"])).items()), key=lambda r: -r["net"]),
    }
    if groups:
        board["groups"] = {
            "market": rows(lambda t: t["instrument_type"].lower()), "exchange": rows(lambda t: t["exchange"].lower() or "other"),
            "side": rows(lambda t: t["side"]), "day": sorted(rows(lambda t: t["day"]), key=lambda r: r["key"]),
        }
    return board
