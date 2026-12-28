"""The Rule Test page: "What if I had followed my own rules?"

It goes through the trader's real trades in the order they were opened and skips every one that breaks a chosen rule. What is left is
the result they would have had. It only removes trades: it never invents a trade, a price or an outcome. A skipped trade that won is
money the rule would have cost, and the page says so.

Rules depend on what was actually kept. A losing trade that was skipped can't start a "wait after a loss" pause or count towards
"stop after losses".
"""
import math
from bisect import bisect_left, bisect_right, insort
from collections import Counter
from datetime import timedelta
from statistics import median
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import Clock, iso, request_clock, request_range, to_ms
from .currency import asked_currency
from .habits import NIGHT_HOURS, SIZE_WINDOW, USUAL_MIN
from .money import add, split
from .rounding import whole
from .trades import Trade, load_trades

router = APIRouter()
# A trade breaking several rules is put under the first of these.
RULES = ("no_night", "max_size", "wait_after_loss", "stop_after_losses", "max_per_day")
# Trades before the period, for the usual size and a pause that started just before it.
HISTORY = timedelta(days=60)


def asked_rules(asked: Any) -> dict[str, Any]:
    """?wait=30&maxDay=5&night=1&stopAfter=3&maxSize=2. A rule left out, or 0, is off."""
    def number(name: str) -> float:
        try:
            n = float(asked.get(name) or 0)
        except ValueError:
            return 0
        return n if math.isfinite(n) else 0

    def up_to(name: str, most: int) -> int | None:
        return min(most, max(1, whole(n))) if (n := number(name)) else None

    size = number("maxSize")
    return {"waitAfterLoss": up_to("wait", 24 * 60), "maxPerDay": up_to("maxDay", 100), "noNight": asked.get("night") in ("1", "true"),
            "stopAfterLosses": up_to("stopAfter", 20), "maxSizeTimes": min(10, max(1.1, size)) if size > 0 else None}


def summary(trades: list[Trade]) -> dict[str, Any]:
    done = [t for t in trades if t["net"] is not None]
    wins, total, high, fall = sum(t["net"] > 0 for t in done), 0, 0, 0
    for t in sorted(done, key=lambda t: t["closed_ms"] or 0):
        total += t["net"]
        high = max(high, total)
        fall = min(fall, total - high)
    return {"finished": len(done), "open": len(trades) - len(done), "net": add(done, "net"), "fees": add(done, "fees"), "wins": wins,
            "winRate": wins / len(done) if done else None, "maxDrawdown": fall}


def broken_rules(t: Trade, clock: Clock, losses: list[int], sizes: list[float], that_day: int, rules: dict[str, Any]) -> dict[str, float]:
    """The rules this trade breaks, in the order of RULES, and what it was instead. `losses`: when losing trades closed, in order. `sizes`: those of
    the trades before it. `that_day`: how many were opened before it on its day. `rules`: a limit for each of RULES that is on."""
    opened, found = t["opened_ms"], {}
    before, usual = bisect_right(losses, opened), sizes[-SIZE_WINDOW:]
    if rules.get("no_night") and clock.hour(opened) in NIGHT_HOURS:
        found["no_night"] = 1
    if (times := rules.get("max_size")) and len(usual) >= USUAL_MIN and (size := median(usual)) and t["notional"] > times * size:
        found["max_size"] = t["notional"] / size
    if (wait := rules.get("wait_after_loss")) and before and opened - losses[before - 1] < wait * 60_000:
        found["wait_after_loss"] = (opened - losses[before - 1]) / 60_000
    if (stop := rules.get("stop_after_losses")) and before >= stop and clock.day(losses[before - int(stop)]) == t["day"]:
        found["stop_after_losses"] = before - bisect_left(losses, to_ms(clock.start_of_day(t["day"])))
    if (most := rules.get("max_per_day")) and that_day >= most:
        found["max_per_day"] = that_day + 1
    return found


def rule_test(period: list[Trade], history: list[Trade], rules: dict[str, Any], clock: Clock) -> dict[str, Any]:
    """Both oldest first. `history`, the trades before the period, sets the usual size and can start a pause, but is not tested."""
    # Every trade seen so far, kept or not: the usual size is what the trader usually does.
    sizes = [t["notional"] for t in history]
    # When the kept trades that lost were closed, those of the history included.
    losses = sorted(t["closed_ms"] for t in history if t["net"] is not None and t["net"] < 0 and t["closed_ms"] is not None)
    broke: dict[int, str] = {}
    kept_on: Counter[str] = Counter()
    limits = dict(zip(RULES, (rules[k] for k in ("noNight", "maxSizeTimes", "waitAfterLoss", "stopAfterLosses", "maxPerDay"))))
    for t in period:
        rule = next(iter(broken_rules(t, clock, losses, sizes, kept_on[t["day"]], limits)), None)
        sizes.append(t["notional"])
        if rule:
            broke[t["id"]] = rule
            continue
        kept_on[t["day"]] += 1
        if t["net"] is not None and t["net"] < 0 and t["closed_ms"] is not None:
            insort(losses, t["closed_ms"])

    done = [t for t in period if t["net"] is not None]
    skipped = [t for t in done if t["id"] in broke]
    actual, kept = summary(period), summary([t for t in period if t["id"] not in broke])

    def result(trades: list[Trade]) -> dict[str, float]:
        return {"actual": add(trades, "net"), "kept": sum(t["net"] for t in trades if t["id"] not in broke)}

    def count(trades: list[Trade]) -> dict[str, Any]:
        return {"trades": len(trades), "net": add(trades, "net")}

    curve, so_far = [], {"actual": 0, "kept": 0}
    for day, trades in sorted(split(done, lambda t: t["day"]).items()):
        so_far = {k: so_far[k] + v for k, v in result(trades).items()}
        curve.append({"day": day, **so_far})
    lines = []
    for rule in RULES:
        mine = [t for t in skipped if broke[t["id"]] == rule]
        wins = sum(t["net"] > 0 for t in mine)
        lines.append({"id": rule, **count(mine), "wins": wins, "losses": len(mine) - wins})
    return {
        "actual": actual, "kept": kept, "difference": kept["net"] - actual["net"], "rules": lines,
        "skippedWinners": count([t for t in skipped if t["net"] > 0]), "skippedLosers": count([t for t in skipped if t["net"] <= 0]),
        "skipped": [{"id": t["id"], "openedAt": iso(t["opened_ms"]), "symbol": t["symbol"], "market": t["instrument_type"], "net": t["net"], "rule": broke[t["id"]]}
                    for t in reversed(skipped)],
        "months": [{"month": month, **result(trades)} for month, trades in sorted(split(done, lambda t: t["day"][:7]).items())],
        "curve": curve,  # the running result at the end of each trading day
    }


@router.get("/api/rule-test")
async def tested(request: Request, user: str = Depends(viewer)) -> Response:
    clock = request_clock(request)
    dates = request_range(request, clock)
    if dates is None:
        return answer(request, {"error": "Dates must be written as YYYY-MM-DD."}, 400)
    start, end = dates
    trades, currency = await load_trades(request.app.state.pool, user, start and start - HISTORY, end, clock, asked_currency(request))
    period = [t for t in trades if not start or t["timestamp"] >= start]
    rules = asked_rules(request.query_params)
    return answer(request, {"settings": rules, **rule_test(period, trades[:len(trades) - len(period)], rules, clock), "hasTrades": bool(period)}, currency=currency)
