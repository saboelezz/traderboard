"""The Risk page: "How bad can it get, and am I taking more risk than I think?" Every number is counted from the
trader's own finished trades in the period. No model, no forecast."""
from bisect import bisect_left
from itertools import groupby
from math import log, sqrt
from statistics import median
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import Clock, asked_period, now_ms, request_clock, request_range
from .balance import worth_by_day
from .currency import NoRates, asked_currency, daily_rates, places
from .money import add, split
from .periods import add_days, days_between
from .positions import read_parts
from .habits import TELLS_LIQUIDATIONS
from .rounding import cents, whole
from .trades import FIELDS, Trade, load_trades, prepared

router = APIRouter()
SIZE_MIN_TRADES = 20  # with fewer finished trades the size comparison is not made
MIN_DAYS = 20  # with fewer days there is no "worst one in twenty", and a yearly ratio would be guesswork
BANDS = (("1", 1), ("2-3", 3), ("4-5", 5), ("6-10", 10), ("11+", float("inf")), ("unknown", None))
SIZES = (("small", 0.5), ("usual", 1.5), ("large", 2), ("double", float("inf")))  # up to so many times the usual size
# When a check is passed. The page shows these limits, so nobody has to guess what "good" means.
MOST_DOUBLE = 0.1  # of the trades may be more than twice the usual size
MOST_ONE = 5  # average losses, for the toughest single trade
MOST_LEVERAGED = 0.1  # of the trades may use more than 10 times leverage
STREAK = 3  # losing trades in a row, just now
MOST_TIMES = 125  # the money there is; no exchange lends more, so the balance would not belong to these trades


def falls(days: list[tuple[str, float]], last_day: str) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
    """The deepest fall from a best point, and how far each day was below it. The start counts as a best point of zero.
    A fall that has not recovered runs to the period's last day."""
    below, deepest, fall = [], None, None
    running, best, best_day = 0.0, 0.0, days[0][0] if days else last_day

    def ended(recovered: str | None) -> None:
        nonlocal deepest
        if fall and (deepest is None or fall["amount"] < deepest["amount"]):
            deepest = {**fall, "recoveredDay": recovered, "days": days_between(fall["peakDay"], recovered or last_day)}

    for day, net in days:
        running += net
        if running >= best:
            ended(day)
            fall, best, best_day = None, running, day
        elif fall is None or running - best < fall["amount"]:
            fall = {"amount": running - best, "peakDay": best_day, "lowDay": day}
        below.append({"day": day, "below": running - best, "net": net})
    ended(None)
    return deepest, below


def win_rate(trades: list[Trade]) -> float | None:
    return sum(t["net"] > 0 for t in trades) / len(trades) if trades else None


def band(t: Trade) -> str:
    if t["instrument_type"] == "spot":
        return "1"
    # Exchanges often leave it out of a trade, and then it is stored as 1.
    return "unknown" if t["leverage"] <= 1 else next(name for name, most in BANDS[1:] if t["leverage"] <= most)


def lines(trades: list[Trade], key_of: Any, keys: Any) -> list[dict[str, Any]]:
    groups = split(trades, key_of)
    return [{"band": k, "trades": len(ts), "net": add(ts, "net"), "winRate": win_rate(ts), "avgNet": add(ts, "net") / len(ts)} for k in keys if (ts := groups.get(k))]


def usual_run(trades: int, rate: float | None) -> int | None:
    """The longest run of losing trades that luck alone brings about at this win rate."""
    if trades < SIZE_MIN_TRADES or rate is None or not 0 < rate < 1:
        return None
    return max(1, whole(log(trades * rate) / -log(1 - rate)))


def checks(v: dict[str, Any], leverage: dict[str, int], forced: int, unread: bool) -> list[dict[str, Any]]:
    """The short check-up at the top of the page. `ok` is None when there is too little to judge by."""
    double, multiple = None, None
    if v["size"]:
        double = v["size"]["overTwice"] / v["finished"]
    if v["avgLoss"] and v["worstTrade"] and v["finished"] >= SIZE_MIN_TRADES:
        multiple = v["worstTrade"]["net"] / v["avgLoss"]
    known = sum(n for k, n in leverage.items() if k not in ("1", "unknown"))
    high = leverage.get("11+", 0) / v["finished"] if known else None
    need, fall = v["breakEvenWinRate"], v["deepestFall"]
    return [
        {"id": "balance", "ok": None if need is None else v["winRate"] >= need, "value": v["winRate"], "limit": need},
        {"id": "size", "ok": None if double is None else double <= MOST_DOUBLE, "value": double, "limit": MOST_DOUBLE},
        {"id": "one", "ok": None if multiple is None else multiple <= MOST_ONE, "value": multiple, "limit": MOST_ONE},
        {"id": "liquidations", "ok": False if forced else None if unread else True, "value": forced, "limit": 0},
        {"id": "leverage", "ok": None if high is None else high <= MOST_LEVERAGED, "value": high, "limit": MOST_LEVERAGED},
        {"id": "streak", "ok": v["currentLosingStreak"] < STREAK, "value": v["currentLosingStreak"], "limit": STREAK},
        {"id": "fall", "ok": fall is None or fall["recoveredDay"] is not None, "value": v["nowBelowBest"], "limit": 0},
    ] if v["finished"] else []


def finished_days(trades: list[Trade], clock: Clock) -> tuple[list[Trade], dict[Any, str], list[tuple[str, float]]]:
    """The finished trades in the order they closed, the day each closed, and the result of every day with one."""
    done = sorted((t for t in trades if t["net"] is not None and t["closed_ms"] is not None), key=lambda t: t["closed_ms"])
    closed_day = {t["id"]: clock.day(t["closed_ms"]) for t in done}
    return done, closed_day, [(day, add(ts, "net")) for day, ts in split(done, lambda t: closed_day[t["id"]]).items()]


def risk_view(trades: list[Trade], clock: Clock, last_day: str) -> dict[str, Any]:
    done, closed_day, days = finished_days(trades, clock)
    deepest, below = falls(days, last_day)

    runs = [(won, list(ts)) for won, ts in groupby(done, lambda t: t["net"] > 0)]
    longest = max((ts for won, ts in runs if not won), key=len, default=None)

    wins, losses = ([t for t in done if (t["net"] > 0) is won] for won in (True, False))
    average_win, average_loss = (add(ts, "net") / len(ts) if ts else None for ts in (wins, losses))
    # The win rate at which these average wins and losses would break even.
    even = -average_loss / (average_win - average_loss) if wins and losses and average_win > average_loss else None

    size, sizes = None, []
    if len(done) >= SIZE_MIN_TRADES:
        usual, by_size = median(t["notional"] for t in done), sorted(done, key=lambda t: -t["notional"])
        tenth = max(1, whole(len(done) / 10))
        biggest, rest = by_size[:tenth], by_size[tenth:]
        size = {
            "usual": usual, "overTwice": sum(t["notional"] > 2 * usual for t in done),
            "biggest": {"trades": tenth, "avgTimes": add(biggest, "notional") / tenth / usual if usual > 0 else 0, "net": add(biggest, "net"), "winRate": win_rate(biggest)},
            "rest": {"trades": len(rest), "net": add(rest, "net"), "winRate": win_rate(rest)},
        }
        if usual > 0:
            sizes = lines(done, lambda t: next(name for name, most in SIZES if t["notional"] <= most * usual), [name for name, _ in SIZES])
    bands = lines(done, band, [name for name, _ in BANDS])
    worst, worst_day = min(done, key=lambda t: t["net"], default=None), min(days, key=lambda d: d[1], default=None)
    view = {
        "finished": len(done), "net": add(done, "net"), "deepestFall": deepest, "nowBelowBest": below[-1]["below"] if below else 0,
        "longestLosingStreak": longest and {"trades": len(longest), "net": add(longest, "net"), "fromDay": closed_day[longest[0]["id"]], "toDay": closed_day[longest[-1]["id"]]},
        "currentLosingStreak": len(runs[-1][1]) if runs and not runs[-1][0] else 0,
        "avgWin": average_win, "avgLoss": average_loss, "winRate": win_rate(done), "breakEvenWinRate": even,
        "worstTrade": worst and {"day": closed_day[worst["id"]], "net": worst["net"]}, "worstDay": worst_day and {"day": worst_day[0], "net": worst_day[1]}, "size": size,
        "leverage": bands, "sizes": sizes, "belowBest": below, "usualStreak": usual_run(len(done), win_rate(done)),
    }
    unread = any(t["instrument_type"] == "futures" and t["exchange"] not in TELLS_LIQUIDATIONS for t in done)
    return {**view, "checks": checks(view, {b["band"]: b["trades"] for b in bands}, sum(bool(t["liquidated"]) for t in done), unread)}


def shares(done: list[Trade], view: dict[str, Any], clock: Clock, worth: Any) -> dict[str, float | None]:
    """Losses as a share of the money there was the day before. `worth` gives that for a day, or None."""
    def of(amount: float, day: str) -> float | None:
        had = worth(day)
        # More than everything: the money came in and left again in between, so the share would mean nothing.
        return -amount / had if had and had > 0 and 0 < -amount <= had else None

    losses = [s for t in done if t["net"] < 0 and (s := of(t["net"], add_days(clock.day(t["closed_ms"]), -1))) is not None]
    fall, worst = view["deepestFall"], view["worstTrade"]
    return {"fall": fall and of(fall["amount"], fall["peakDay"]), "worstTrade": worst and worst["net"] < 0 and of(worst["net"], add_days(worst["day"], -1)) or None,
            "usualLoss": median(losses) if len(losses) >= 5 else None}


async def worth_on(request: Request, user: str, exchanges: set[str], currency: str) -> Any:
    """What the customer had at the end of a day on the exchanges they traded on, in the display currency."""
    found = await worth_by_day(request.app.state.pool, user)
    if not exchanges or not exchanges <= set(found):
        return lambda day: None
    first, last = max(l[0][0] for l in found.values()), max(l[-1][0] for l in found.values())
    try:
        rates = await daily_rates(currency, first, last)
    except NoRates:
        return lambda day: None

    def on(day: str) -> float | None:
        if day < first:
            return None
        day = min(day, last)
        return sum(l[bisect_left(l, (day, float("inf"))) - 1][1] for l in found.values()) * rates[day]

    return on


def open_now(trades: list[Trade], worth: float | None) -> dict[str, Any] | None:
    """What is still open, at the prices it was opened at."""
    still = [t for t in trades if t["is_open"]]
    if not still:
        return None
    all_, biggest = add(still, "notional"), max(split(still, lambda t: t["symbol"]).items(), key=lambda g: add(g[1], "notional"))
    times = all_ / worth if worth and worth > 0 else None
    return {"trades": len(still), "worth": all_, "biggest": {"symbol": biggest[0], "share": add(biggest[1], "notional") / all_ if all_ else 0}, "times": times if times and times <= MOST_TIMES else None}


def last_day(request: Request, clock: Clock) -> str:
    """The period's last day, or today while it still runs."""
    return min(request.query_params.get("to") or "9999", clock.day(now_ms()))


@router.get("/api/risk-view")
async def risk_page(request: Request, user: str = Depends(viewer)) -> Response:
    clock = request_clock(request)
    period = request_range(request, clock)
    if period is None:
        return answer(request, {"error": "Dates must be written as YYYY-MM-DD."}, 400)
    trades, currency = await load_trades(request.app.state.pool, user, *period, clock, asked_currency(request))
    view = risk_view(trades, clock, last_day(request, clock))
    still, _ = await prepared(await request.app.state.pool.fetch(f"select {FIELDS} from trades where user_id = $1 and is_open", user), clock, currency)
    # Coins that were bought and have left the account since are not at risk any more.
    parts = await read_parts(request.app.state.pool, user, still) if still else {}
    still = [{**t, "notional": t["notional"] * parts.get(t["id"], 1)} for t in still if parts.get(t["id"], 1) > 0]
    done = [t for t in trades if t["net"] is not None and t["closed_ms"] is not None]
    worth = await worth_on(request, user, {t["exchange"] for t in done + still}, currency)
    return answer(request, {**view, "shares": shares(done, view, clock, worth), "open": open_now(still, worth(clock.day(now_ms()))), "hasTrades": bool(trades)}, currency=currency)


def ratios(days: list[tuple[str, float]], last: str, decimals: int = 2) -> dict[str, float | None] | None:
    """The usual ratios from the result of each day with a finished trade, for readers who know them. They are in
    money: without the account's balance, a percentage would be invented. A year has as many such days as the trader's
    own pace gives; counting 365 would flatter someone who trades once a week."""
    if len(days) < MIN_DAYS:
        return None
    nets = [net for _, net in days]
    average = sum(nets) / len(nets)
    swing = sqrt(sum((n - average) ** 2 for n in nets) / (len(nets) - 1))
    swing_down = sqrt(sum(min(n, 0) ** 2 for n in nets) / len(nets))
    year = sqrt(365 * len(nets) / (days_between(days[0][0], max(last, days[-1][0])) + 1))
    worst = sorted(nets)[:len(nets) // 20]  # so at least 95 of 100 days were better than the mildest of these
    return {"sharpeRatio": thousandths(average / swing * year) if swing else None, "sortinoRatio": thousandths(average / swing_down * year) if swing_down else None,
            "dailySharpe": thousandths(average / swing) if swing else None, "stdDev": cents(swing, decimals),
            "var95": cents(min(worst[-1], 0), decimals), "cvar95": cents(min(sum(worst) / len(worst), 0), decimals)}


def thousandths(n: float) -> float:
    return whole(n * 1000) / 1000


@router.get("/api/tba/risk")
async def risk_ratios(request: Request, user: str = Depends(viewer)) -> Response:
    clock = request_clock(request)
    period = asked_period(request, clock)
    if period is None:
        return answer(request, {"error": "Dates must be YYYY-MM-DD"}, 400)
    trades, currency = await load_trades(request.app.state.pool, user, *period, clock, asked_currency(request))
    _, _, days = finished_days(trades, clock)
    return answer(request, {"days": len(days), "neededDays": MIN_DAYS, "ratios": ratios(days, last_day(request, clock), places(currency))}, currency=currency)
