"""The review of one period: what the trader did, how it went, and how it relates to the days they noted their mood,
sleep and plan. It describes the period; it does not claim a lasting habit. That needs more trades (evidence.py)."""
from datetime import date
from statistics import median
from typing import Any, Callable, Iterable

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .behavior import MIN_COMPARE
from .board import held_for
from .clock import Clock, now_ms, request_clock, to_ms
from .coin_moves import add_moves
from .currency import asked_currency
from .habits import TELLS_LIQUIDATIONS, BIGGER_SIZE, BUSY_TIMES, CHASE_RISE, HELD_TIMES, LOTTERY_JUMP, NIGHT_HOURS, QUICK_MS, SIZE_WINDOW, find_habits
from .money import HISTORY_DAYS, add, split, totals
from .periods import add_days, days_between, valid_day
from .trades import Trade, load_trades, plain

router = APIRouter()
# Where a liquidation can be read from the exchange.
# A group is worth a line under "What worked" from this many trades, or noted days, on.
MIN_TRADES, MIN_DAYS, MOST = 3, 3, 4


def middle(values: Iterable[float]) -> float | None:
    known = list(values)
    return median(known) if known else None


def compared(habit: str, mine: list[Trade], rest: list[Trade], detail: dict[str, Any]) -> dict[str, Any]:
    """The trades that show a habit beside the period's others. `detail`: the numbers behind the rule, for the sentence on the page."""
    def average(ts: list[Trade]) -> float | None:
        return add(ts, "net") / len(ts) if ts else None

    def win_rate(ts: list[Trade]) -> float | None:
        return sum(t["net"] > 0 for t in ts) / len(ts) if ts else None

    return {"id": habit, "trades": len(mine), "net": add(mine, "net"), "avgNet": average(mine), "winRate": win_rate(mine), "others": len(rest),
            "otherAvgNet": average(rest), "otherWinRate": win_rate(rest), "comparable": min(len(mine), len(rest)) >= MIN_COMPARE, "detail": detail}


def grouped(days: list[dict[str, Any]], answer_of: Callable[[dict[str, Any]], str | None]) -> list[dict[str, Any]]:
    """The noted days by one of the note's answers, best first."""
    groups = split((d for d in days if d["finished"] and answer_of(d) is not None), answer_of)
    return sorted(({"key": key, "days": len(ds), "net": add(ds, "net"), "avgNet": add(ds, "net") / len(ds)} for key, ds in groups.items()), key=lambda g: -g["avgNet"])


def highlights(finished: list[Trade], feelings: dict[str, Any], patterns: list[dict[str, Any]], costliest: str | None) -> dict[str, list[dict[str, Any]]]:
    """What earned the most and where there is most to gain: at most one line of each kind, the largest amounts first."""
    good, better = [], []

    def ends(kind: str, rows: list[dict[str, Any]]) -> None:
        if len(rows) < 2:  # with a single group there is nothing it stands out from
            return
        best, last = max(rows, key=lambda r: r["net"]), min(rows, key=lambda r: r["net"])
        if best["net"] > 0:
            good.append({"kind": kind, **best})
        if last["net"] < 0:
            better.append({"kind": kind, **last})

    for kind, key_of in (("coin", lambda t: plain(t["symbol"])), ("side", lambda t: t["side"]), ("held", held_for)):
        ends(kind, [{"key": key, "trades": len(ts), "net": add(ts, "net")} for key, ts in split([t for t in finished if key_of(t)], key_of).items() if len(ts) >= MIN_TRADES])
    for kind in ("mood", "sleep", "plan"):
        ends(kind, [{"key": g["key"], "days": g["days"], "net": g["net"]} for g in feelings[kind] if g["days"] >= MIN_DAYS])
    habit = min((p for p in patterns if p["net"] < 0 and costliest in (None, p["id"])), key=lambda p: p["net"], default=None)
    if habit:
        better.append({"kind": "habit", "key": habit["id"], "trades": habit["trades"], "net": habit["net"]})
    return {"worked": sorted(good, key=lambda r: -r["net"])[:MOST], "improve": sorted(better, key=lambda r: r["net"])[:MOST]}


def review_of(period: list[Trade], history: list[Trade], notes: dict[str, Any], clock: Clock) -> dict[str, Any]:
    found = find_habits(period, history, clock)
    finished = [t for t in period if t["net"] is not None]

    def minutes(won: bool) -> float | None:
        return middle((t["closed_ms"] - t["opened_ms"]) / 60_000 for t in finished if (t["net"] > 0) is won and t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"])

    def checked(field: str) -> int:
        """Finished buys whose coin prices were known, so the page can say how many it could judge."""
        return sum(t["long"] and t.get(field) is not None for t in finished)

    details = {
        "quick_after_loss": {"minutes": QUICK_MS // 60_000},
        "bigger_after_loss": {"times": BIGGER_SIZE, "usualSize": middle(t["notional"] for t in (*history[-SIZE_WINDOW:], *period) if t["notional"] > 0)},
        "held_losers": {"times": HELD_TIMES, "winnerMinutes": minutes(True), "loserMinutes": minutes(False)},
        "busy_days": {"usualPerDay": middle(len(ts) for ts in split((*history, *period), lambda t: t["day"]).values()), "times": BUSY_TIMES},
        "late_night": {"fromHour": NIGHT_HOURS.start, "toHour": NIGHT_HOURS.stop},
        "chasing": {"rise": CHASE_RISE * 100, "checked": checked("rise_24h")},
        "lottery": {"jump": LOTTERY_JUMP * 100, "days": 30, "checked": checked("biggest_day")},
        "liquidated": {},
    }
    patterns = [compared(habit, [t for t in finished if habit in found[t["id"]]], [t for t in finished if habit not in found[t["id"]]], detail) for habit, detail in details.items()]
    # The habit that cost the most this period, if one clearly did.
    costly = [p for p in patterns if p["comparable"] and p["net"] < 0 and p["avgNet"] < p["otherAvgNet"]]

    by_day, days = split(period, lambda t: t["day"]), []
    for day in sorted({*by_day, *notes}):
        trades, note = by_day.get(day, []), notes.get(day)
        done = [t for t in trades if t["net"] is not None]
        wins, shown = sum(t["net"] > 0 for t in done), set().union(*(found[t["id"]] for t in trades))
        mood, sleep, followed = (note[k] if note else None for k in ("emotional_state", "sleep_quality", "plan_followed"))
        days.append({
            "date": day, "weekday": date.fromisoformat(day).isoweekday() % 7, "trades": len(trades), "finished": len(done), "wins": wins, "losses": len(done) - wins,
            "net": add(done, "net"), "fees": add(done, "fees"), "patterns": [habit for habit in details if habit in shown],
            "mood": mood, "sleep": sleep, "planFollowed": followed, "noted": (mood, sleep, followed) != (None, None, None),
        })
    traded = [d for d in days if d["trades"]]
    ranked = sorted((d for d in traded if d["finished"]), key=lambda d: -d["net"])
    weekdays = split(traded, lambda d: d["weekday"])

    def end(place: int, right: Callable[[float], bool]) -> dict[str, Any] | None:
        return {"date": ranked[place]["date"], "net": ranked[place]["net"]} if ranked and right(ranked[place]["net"]) else None

    feelings = {
        "tradingDays": len(traded), "notedTradingDays": sum(d["noted"] for d in traded), "mood": grouped(days, lambda d: d["mood"]), "sleep": grouped(days, lambda d: d["sleep"]),
        "plan": grouped(days, lambda d: None if d["planFollowed"] is None else "yes" if d["planFollowed"] else "no"),
    }
    costliest = min(costly, key=lambda p: p["net"])["id"] if costly else None
    return {
        "totals": totals(period), **highlights(finished, feelings, patterns, costliest), "bestDay": end(0, lambda net: net > 0), "worstDay": end(-1, lambda net: net < 0),
        # Trades with several habits count under each of them here, and under the first one only on the other pages.
        "patterns": patterns, "costliest": costliest, "overlap": sum(len(found[t["id"]]) > 1 for t in finished),
        "feelings": feelings,
        "weekdays": [{"weekday": w, "days": len(weekdays[w]), **{k: add(weekdays[w], k) for k in ("trades", "wins", "losses", "net")}} for w in sorted(weekdays)],
        "days": days,
    }


@router.get("/api/review")
async def review(request: Request, user: str = Depends(viewer)) -> Response:
    """?from=&to=, both days included. Also the totals of the same number of days just before, to compare with."""
    first, last = (request.query_params.get(k, "") for k in ("from", "to"))
    if not valid_day(first) or not valid_day(last) or first > last:
        return answer(request, {"error": "Give from and to as YYYY-MM-DD, with from not after to."}, 400)
    length = days_between(first, last) + 1
    pool, clock = request.app.state.pool, request_clock(request)
    before, today = add_days(first, -length), clock.day(now_ms())
    # A period still running is compared with the same number of days of the one before, or half a month would always look worse than a whole one.
    so_far = first <= today < last
    before_to = add_days(before, days_between(first, today)) if so_far else add_days(first, -1)
    usual_from = add_days(first, -HISTORY_DAYS)
    trades, currency = await load_trades(pool, user, clock.start_of_day(min(before, usual_from)), clock.end_of_day(last), clock, asked_currency(request))
    period = [t for t in trades if t["day"] >= first]
    await add_moves(pool, period)
    notes = {r["date"]: r for r in await pool.fetch("select date, emotional_state, sleep_quality, plan_followed from day_notes where user_id = $1 and date between $2 and $3", user, first, last)}
    latest = await pool.fetchval("select max(timestamp) from trades where user_id = $1", user)
    return answer(request, {
        "from": first, "to": last, "dayCount": length,
        "previous": {"from": before, "to": before_to, "soFar": so_far, "totals": totals([t for t in trades if before <= t["day"] <= before_to])},
        # The most recent trade, so an empty period can point to where the trades are.
        "latestTradeDay": clock.day(to_ms(latest)) if latest else None,
        **review_of(period, [t for t in trades if usual_from <= t["day"] < first], notes, clock),
        # Futures made where liquidations can't be read, so none found does not mean none happened.
        "liquidationsUnread": any(t["instrument_type"] == "futures" and t["exchange"] not in TELLS_LIQUIDATIONS for t in period),
    }, currency=currency)
