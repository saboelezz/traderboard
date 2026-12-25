"""The Behaviour page: the evidence for habits, liquidations, hours, streaks, and mood, sleep and plan against results."""
import asyncio
import re
from collections import Counter
from datetime import timedelta
from itertools import groupby
from math import sqrt
from statistics import median
from typing import Any, Callable, Iterable

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import DAY_MS, Clock, asked_period, request_clock
from .coin_moves import add_moves
from .currency import asked_currency
from .evidence import analyse
from .habits import find_habits
from .money import HISTORY_DAYS, add, split
from .periods import week_start
from .trades import Trade, load_trades, tags_of

router = APIRouter()
MIN_COMPARE = 5  # fewer than this in either group, and it is too early to compare
SIGNS = ("after_liquidation", "quick_after_loss", "bigger_after_loss", "late_night", "busy_days")


def results(trades: list[Trade]) -> dict[str, Any]:
    net = add(trades, "net")
    return {"tradeCount": len(trades), "totalPnl": net, "avgPnl": net / len(trades), "winRate": sum(t["net"] > 0 for t in trades) / len(trades)}


def liquidation_report(period: list[Trade], history: list[Trade], clock: Clock) -> dict[str, Any]:
    """What liquidations cost, and what the trader did just before opening them that they did less often before their
    other trades. Only signs known when a trade was opened are compared. How long it stayed open is not, since a
    liquidated trade always lost. It doesn't claim that a sign caused the liquidation."""
    done = [t for t in period if t["net"] is not None]
    forced, rest = ([t for t in done if bool(t["liquidated"]) is side] for side in (True, False))
    report = {"trades": len(forced), "net": add(forced, "net"), "others": len(rest), "othersNet": add(rest, "net"),
              "comparable": min(len(forced), len(rest)) >= MIN_COMPARE, "signs": []}
    if not report["comparable"]:
        return report
    habits = find_habits(period, history, clock)
    ends = [t["closed_ms"] for t in (*history, *period) if t["liquidated"] and t["closed_ms"] is not None]

    def shows(t: Trade, sign: str) -> bool:
        return any(0 <= t["opened_ms"] - end <= DAY_MS for end in ends) if sign == "after_liquidation" else sign in habits[t["id"]]

    signs = []
    for sign in SIGNS:
        mine, others = (sum(shows(t, sign) for t in part) for part in (forced, rest))
        share, other_share = mine / len(forced), others / len(rest)
        both = (mine + others) / len(done)
        # Two standard errors apart is more than chance would often give.
        if mine >= 3 and share > other_share and share - other_share >= 2 * sqrt(both * (1 - both) * (1 / len(forced) + 1 / len(rest))):
            signs.append({"id": sign, "trades": mine, "share": share, "others": others, "otherShare": other_share})
    report["signs"] = sorted(signs, key=lambda s: -s["share"] / (s["otherShare"] or 0.001))
    return report


def usual_hours(trades: Iterable[Trade]) -> float | None:
    """How long trades were usually held, from those with a known close time."""
    held = [t["closed_ms"] - t["opened_ms"] for t in trades if t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"]]
    return median(held) / 3_600_000 if held else None


@router.get("/api/tba/behavior")
async def behavior(request: Request, user: str = Depends(viewer)) -> Response:
    pool, clock = request.app.state.pool, request_clock(request)
    period = asked_period(request, clock)
    if period is None:
        return answer(request, {"error": "Dates must be YYYY-MM-DD"}, 400)
    start, end = period
    trades, currency = await load_trades(pool, user, start and start - timedelta(days=HISTORY_DAYS), end, clock, asked_currency(request))
    history = [t for t in trades if start and t["timestamp"] < start]
    trades = trades[len(history):]
    finished = [t for t in trades if t["net"] is not None]
    # Buys after a jump and lottery-like coins need the coins' prices.
    await add_moves(pool, finished)
    offset = request.query_params.get("tzOffset", "")
    minutes = int(offset) if re.fullmatch("-?[0-9]{1,3}", offset) else 0
    # Beside the server's other work, or everyone would wait for it.
    evidence = await asyncio.to_thread(analyse, finished, minutes if abs(minutes) <= 840 else 0)
    hours = split(finished, lambda t: clock.hour(t["opened_ms"]))
    return answer(request, {
        "overallScore": evidence["score"] and evidence["score"]["points"], "evidence": evidence, "liquidations": liquidation_report(trades, history, clock),
        "metrics": {"avgHoldingWinnerHours": usual_hours(t for t in finished if t["net"] > 0), "avgHoldingLoserHours": usual_hours(t for t in finished if t["net"] <= 0)},
        "hourlyBreakdown": [{"hour": hour, **results(hours[hour])} for hour in sorted(hours)],
    }, currency=currency)


def after_streak(nets: list[float], won: bool, least: int = 2) -> dict[str, Any] | None:
    """How the next trade went when the `least` trades before it all won (or all did not win). The next trade counts
    whether it wins or loses. Counting only the trade that ends a run would always give a loss after wins."""
    after, run = [], 0
    for net in nets:
        if run >= least:
            after.append(net)
        run = run + 1 if (net > 0) is won else 0
    return {"count": len(after), "avgPnl": sum(after) / len(after), "winRate": sum(n > 0 for n in after) / len(after)} if after else None


def streaks(nets: list[float]) -> dict[str, Any]:
    runs = [list(run) for _, run in groupby(nets, lambda net: net > 0)]
    won, lost = ([len(r) for r in runs if (r[0] > 0) is side] for side in (True, False))
    places = [[r[i] for r in runs if len(r) > i] for i in range(min(8, max(map(len, runs), default=0)))]
    return {
        "longestWinStreak": max(won, default=0), "longestLossStreak": max(lost, default=0),
        "avgWinStreakLength": sum(won) / len(won) if won else 0, "avgLossStreakLength": sum(lost) / len(lost) if lost else 0,
        "pnlByStreakPosition": [{"position": i + 1, "avgPnl": sum(at) / len(at), "count": len(at)} for i, at in enumerate(places)],
        "afterWins": after_streak(nets, True), "afterLosses": after_streak(nets, False), "totalStreaks": len(runs),
    }


def by_feeling(finished: list[Trade], notes: dict[str, Any], field: str, name: str, words: Callable[[Any], str] = str) -> list[dict[str, Any]]:
    """Results by what the trader noted about the day, best first."""
    noted = split((t for t in finished if t["day"] in notes and notes[t["day"]][field] is not None), lambda t: words(notes[t["day"]][field]))
    return sorted(({name: said, **results(trades)} for said, trades in noted.items()), key=lambda r: -r["avgPnl"])


@router.get("/api/tba/behavior/deep")
async def behavior_in_depth(request: Request, user: str = Depends(viewer)) -> Response:
    pool, clock = request.app.state.pool, request_clock(request)
    period = asked_period(request, clock)
    if period is None:
        return answer(request, {"error": "Dates must be YYYY-MM-DD"}, 400)
    trades, currency = await load_trades(pool, user, *period, clock, asked_currency(request))
    finished = [t for t in trades if t["net"] is not None]
    tags = await tags_of(pool, finished)
    rows = await pool.fetch("select date, emotional_state, sleep_quality, plan_followed from day_notes where user_id = $1 and date = any($2::text[])", user, list({t["day"] for t in finished}))
    notes = {r["date"]: r for r in rows}
    weeks = split(finished, lambda t: week_start(t["day"]))
    tagged = [t for t in finished if tags[t["id"]]]
    return answer(request, {
        "streakAnalysis": streaks([t["net"] for t in finished]),
        "emotionalCorrelation": {
            "byEmotion": by_feeling(finished, notes, "emotional_state", "state"), "bySleep": by_feeling(finished, notes, "sleep_quality", "quality"),
            "byPlanAdherence": by_feeling(finished, notes, "plan_followed", "adherence", lambda followed: "followed" if followed else "deviated"),
            "journaledDays": len(notes), "coverage": sum(t["day"] in notes for t in finished) / len(finished) if finished else 0,
        },
        "strategyConsistency": {
            "tagRate": len(tagged) / len(finished) if finished else 0,
            "weeklyTagConsistency": [{"week": week, "tagRate": sum(bool(tags[t["id"]]) for t in weeks[week]) / len(weeks[week]), "tradeCount": len(weeks[week])} for week in sorted(weeks)],
            "topTags": [{"tag": tag, "count": n} for tag, n in Counter(tag for t in tagged for tag in tags[t["id"]]).most_common(5)],
        },
        "heatmap": [{"day": day, "hour": hour, **{k: v for k, v in results(ts).items() if k != "totalPnl"}}
                    for (day, hour), ts in split(finished, lambda t: (clock.weekday(t["opened_ms"]), clock.hour(t["opened_ms"]))).items()],
    }, currency=currency)
