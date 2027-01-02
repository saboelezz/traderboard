"""Which trades show an emotional habit. Every rule is measured against the trader's own trades and is a
behaviour studied in the literature (docs/BEHAVIOR_METHOD.md, "Period review").

- liquidated: closed by force by the exchange. A fact, not a rule of ours.
- quick_after_loss: opened soon after a loss (Thaler & Johnson 1990)
- bigger_after_loss: a larger position after a loss (same; Coval & Shumway 2005)
- held_losers: a losing trade kept much longer than the usual winner (Shefrin & Statman 1985; Odean 1998)
- late_night: opened between midnight and 6 am (Killgore et al. 2006)
- busy_days: many more trades than on the trader's usual day (Barber & Odean 2000)
- chasing, lottery: see coin_moves.py
"""
from bisect import bisect_left, bisect_right, insort
from collections import defaultdict
from functools import lru_cache
from heapq import heappop, heappush
from statistics import median
from typing import Any

from .clock import DAY_MS, Clock
from .periods import add_days

# The exchanges that say which futures trades they closed by force.
TELLS_LIQUIDATIONS = ("binance", "okx", "kucoin", "bybit", "bitget")

# A trade that shows several habits counts under the first of these: the certain fact and costliest end first,
# then the most direct sign of emotion.
HABIT_ORDER = ("liquidated", "quick_after_loss", "bigger_after_loss", "held_losers", "late_night", "busy_days", "chasing", "lottery")
QUICK_MS = 30 * 60_000
BIGGER_SIZE = 1.5
HELD_TIMES = 2
BUSY_TIMES, BUSY_MIN = 2, 3
NIGHT_HOURS = range(0, 6)
CHASE_RISE = 0.1
LOTTERY_JUMP = 0.2
# "Usual" is what the trader did in the days before a trade, once there are USUAL_MIN trades or days to go by.
HISTORY_DAYS, USUAL_MIN = 90, 5
# Size is compared with the last few trades only.
SIZE_WINDOW = 20

Trade = dict[str, Any]


def find_habits(period: list[Trade], history: list[Trade], clock: Clock) -> dict[int, set[str]]:
    """Every habit of each trade of the period, by the trade's id. `history` is the trader's earlier trades, at least
    HISTORY_DAYS of them. A trade is only measured against those of the HISTORY_DAYS before it, so it shows the same
    habits whatever dates a page asks for, and later trades never change them."""
    everything = sorted([*history, *period], key=lambda t: (t["opened_ms"], t["id"]))
    inside = {t["id"] for t in period}
    found: dict[int, set[str]] = defaultdict(set)
    since = lru_cache(maxsize=None)(lambda day: add_days(day, -HISTORY_DAYS))

    closed = sorted((t for t in everything if t["closed_ms"] is not None and t["net"] is not None), key=lambda t: (t["closed_ms"], t["id"]))
    closed_at = [t["closed_ms"] for t in closed]
    # How long the winners were held that had closed before the trade at hand, shortest first, and when each one leaves.
    held, leaving, taken = [], [], 0
    for i, t in enumerate(everything):
        opened, start = t["opened_ms"], since(t["day"])
        before = bisect_right(closed_at, opened)
        for winner in closed[taken:before]:
            if winner["net"] > 0 and (time := winner["closed_ms"] - winner["opened_ms"]) > 0:
                insort(held, time)
                heappush(leaving, (winner["day"], time))
        taken = before
        while leaving and leaving[0][0] < start:
            del held[bisect_left(held, heappop(leaving)[1])]
        if t["id"] not in inside:
            continue
        mine = found[t["id"]]
        # The last trade that closed in the day before.
        last = next((closed[k] for k in range(before - 1, bisect_left(closed_at, opened - DAY_MS) - 1, -1) if closed[k]["day"] >= start), None)
        after_loss = opened - last["closed_ms"] if last and last["net"] < 0 else None
        if after_loss is not None and after_loss <= QUICK_MS:
            mine.add("quick_after_loss")
        if after_loss is not None:
            recent = [x["notional"] for x in everything[max(0, i - SIZE_WINDOW):i] if x["notional"] > 0 and x["day"] >= start]
            if len(recent) >= USUAL_MIN and t["notional"] >= BIGGER_SIZE * median(recent):
                mine.add("bigger_after_loss")
        if t["net"] is not None and t["net"] < 0 and t["closed_ms"] is not None and len(held) >= USUAL_MIN and t["closed_ms"] - opened > HELD_TIMES * median(held):
            mine.add("held_losers")
        if t["liquidated"] and t["net"] is not None:
            mine.add("liquidated")
        if clock.hour(opened) in NIGHT_HOURS:
            mine.add("late_night")
        if t["long"] and (t.get("rise_24h") or 0) >= CHASE_RISE:
            mine.add("chasing")
        if t["long"] and (t.get("biggest_day") or 0) >= LOTTERY_JUMP:
            mine.add("lottery")

    by_day: dict[str, list[Trade]] = defaultdict(list)
    for t in everything:
        by_day[t["day"]].append(t)
    days = sorted(by_day)
    for i, day in enumerate(days):
        if by_day[day][-1]["id"] not in inside:
            continue
        usual = [len(by_day[d]) for d in days[bisect_left(days, since(day)):i]]
        if len(usual) >= USUAL_MIN and len(by_day[day]) >= max(BUSY_MIN, BUSY_TIMES * median(usual)):
            for t in by_day[day]:
                if t["id"] in inside:
                    found[t["id"]].add("busy_days")
    return found


def main_habit(habits: set[str]) -> str | None:
    return next((h for h in HABIT_ORDER if h in habits), None)
