"""The strategy a customer chose, its rules as they set them, and which of their trades went past them.

A trade is only ever set against the customer's own rules. Nothing here says what a market will do, or tells anyone to buy or sell.
What the exchanges do not tell us, such as stop-loss orders and leverage, is not checked, and the site says so.

The strategies themselves, with their usual rules and their words, are on the site: trader-behavior/src/lib/strategies.ts."""
import json
import math
from collections import Counter
from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import DAY_MS, Clock, from_ms, iso, now_ms, parse_ms, request_clock, to_ms
from .coverage import Said, says
from .currency import asked_currency
from .long_open import FRESH, HOUR
from .market import PAGES, read_market
from .money import add
from .positions import moved_by, price_of, prices_in, read_parts
from .rule_test import broken_rules
from .trades import Trade, load_trades

router = APIRouter()
STRATEGIES = ("trend", "breakout", "momentum", "swing", "reversion", "day", "scalp", "hold", "dca", "own")
MARKETS = ("all", "spot", "futures")
# What each rule may be set to. Percent, hours, hours, trades, times, minutes, trades; the last two are on or off.
LIMITS = {"max_loss": (0.1, 90), "max_hold": (0.05, 26_280), "win_hold": (0.05, 26_280), "max_per_day": (1, 200), "max_size": (1.1, 10), "wait_after_loss": (1, 1440),
          "stop_after_losses": (1, 20), "buy_only": (1, 1), "no_night": (1, 1)}
# The rule that is named first when a trade went past several.
ORDER = ("max_loss", "max_hold", "buy_only", "max_size", "stop_after_losses", "max_per_day", "wait_after_loss", "no_night", "win_hold")
# A price can jump past a limit before anyone can act, so a tenth more still counts as kept.
SLIP = 1.1
LAST = 100  # the trades a plan is tried on
HISTORY = timedelta(days=60)  # before them, for the usual size and a loss just before
JUST_NOW = DAY_MS  # a trade opened this recently is worth a word even when it has closed again
MOST_SHOWN, MOST_NOTES = 20, 5


# ---- The plan ----
def asked_rules(body: Any) -> dict[str, float] | None:
    if not isinstance(body, dict) or not body or set(body) - set(LIMITS):
        return None
    return body if all(type(v) in (int, float) and math.isfinite(v) and LIMITS[k][0] <= v <= LIMITS[k][1] for k, v in body.items()) else None


def asked_plan(body: Any) -> dict[str, Any] | None:
    """None when something is missing or makes no sense."""
    if not isinstance(body, dict) or set(body) != {"strategy", "market", "rules"} or body["strategy"] not in STRATEGIES or body["market"] not in MARKETS:
        return None
    rules = asked_rules(body["rules"])
    return rules and {"strategy": body["strategy"], "market": body["market"], "rules": rules}


async def read_plan(pool: Any, user: str) -> dict[str, Any] | None:
    return await pool.fetchval("select plan from settings where user_id = $1", user)


# ---- Which trades went past it ----
def against(t: Trade, moves: dict[int, float]) -> float | None:
    """How many percent the price went against the trade: until now, or until it closed."""
    moved = moves.get(t["id"]) if t["is_open"] else moved_by(t, t["exit_price"] or None)
    return None if moved is None else -100 * moved


def past_rules(trades: list[Trade], rules: dict[str, float], clock: Clock, now: int, moves: dict[int, float] | None = None) -> dict[int, dict[str, float]]:
    """The rules each trade went past, and what it was instead. `trades`: oldest first, with enough of the earlier ones to know the usual size.
    `moves`: how far the price of an open trade has gone since its entry."""
    losses = sorted(t["closed_ms"] for t in trades if t["net"] is not None and t["net"] < 0 and t["closed_ms"] is not None)
    sizes: list[float] = []
    that_day: Counter[str] = Counter()
    past: dict[int, dict[str, float]] = {}
    for t in trades:
        found = broken_rules(t, clock, losses, sizes, that_day[t["day"]], rules)
        sizes.append(t["notional"])
        that_day[t["day"]] += 1
        end = now if t["is_open"] else t["closed_ms"]
        hours = None if end is None else (end - t["opened_ms"]) / HOUR
        if rules.get("buy_only") and not t["long"]:
            found["buy_only"] = 1
        if rules.get("max_loss") and (loss := against(t, moves or {})) is not None and loss > rules["max_loss"] * SLIP:
            found["max_loss"] = loss
        if rules.get("max_hold") and hours is not None and hours > rules["max_hold"]:
            found["max_hold"] = hours
        if rules.get("win_hold") and hours is not None and t["net"] is not None and t["net"] > 0 and hours < rules["win_hold"]:
            found["win_hold"] = hours
        past[t["id"]] = {r: found[r] for r in ORDER if r in found}
    return past


def score(trades: list[Trade], past: dict[int, dict[str, float]], rules: dict[str, float]) -> dict[str, Any]:
    """How many finished trades kept to the plan, what they gave, and the latest that did not."""
    done = [t for t in trades if t["net"] is not None]
    over = [t for t in done if past[t["id"]]]
    kept = [t for t in done if not past[t["id"]]]
    return {
        "trades": len(done), "kept": len(kept), "keptNet": add(kept, "net"), "pastNet": add(over, "net"),
        "rules": [{"id": r, "trades": sum(r in past[t["id"]] for t in done)} for r in ORDER if r in rules],
        "past": [{"id": t["id"], "openedAt": iso(t["opened_ms"]), "symbol": t["symbol"], "net": t["net"], "rules": past[t["id"]]} for t in reversed(over[-MOST_SHOWN:])],
    }


async def open_against(pool: Any, user: str, plan: dict[str, Any], clock: Clock, now: int) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    """The trades that are open or were opened in the last day, newest first, set against the plan; and the market prices that were used."""
    first = await pool.fetchval("select min(timestamp) from trades where user_id = $1 and (is_open or timestamp >= $2) and ($3 = 'all' or instrument_type = $3)", user, from_ms(now - JUST_NOW), plan["market"])
    if first is None:
        return [], None
    trades, _ = await load_trades(pool, user, first - HISTORY, None, clock, "USD")  # prices are in dollars
    trades = [t for t in trades if plan["market"] in ("all", t["instrument_type"])]
    still = [t for t in trades if t["is_open"]]
    # A coin can leave the account without a sale; its trade is then over.
    parts = await read_parts(pool, user, still) if still else {}
    trades = [t for t in trades if parts.get(t["id"], 1) > 0]
    market = await read_market() if any(t["is_open"] for t in trades) and "max_loss" in plan["rules"] else None
    prices = prices_in(market)
    moves = {t["id"]: moved for t in trades if t["is_open"] and (moved := moved_by(t, price_of(t, prices))) is not None}
    past = past_rules(trades, plan["rules"], clock, now, moves)
    fresh = {(r["exchange"], r["market"]) for r in await pool.fetch("select exchange, market from exchange_links where user_id = $1 and last_ok_at >= $2", user, from_ms(now) - FRESH)}
    since = parse_ms(plan["since"])
    return [{
        "id": t["id"], "symbol": t["symbol"], "exchange": t["exchange"], "market": t["instrument_type"], "side": t["side"], "openedAt": iso(t["opened_ms"]), "isOpen": t["is_open"],
        "hoursOpen": ((now if t["is_open"] else t["closed_ms"] or now) - t["opened_ms"]) / HOUR, "moved": moves.get(t["id"]), "rules": past[t["id"]], "before": t["opened_ms"] < since,
        # Where the exchange is not connected, the trade may have closed since.
        "upToDate": not t["is_open"] or (t["exchange"], t["instrument_type"]) in fresh,
    } for t in reversed(trades) if t["is_open"] or now - t["opened_ms"] < JUST_NOW], market if moves else None


# ---- What the bell and the phone say ----
SENTENCES = {
    "max_loss": "{symbol} has moved {now}% against you. Your own limit is {limit}%.",
    "max_hold": "{symbol}: open for {now}. Your plan is up to {limit}.",
    "win_hold": "{symbol} closed with a gain after {now}. Your plan gives a winner {limit} or more.",
    "max_size": "{symbol} is {now} times your usual size. Your plan is up to {limit} times.",
    "max_per_day": "{symbol} was trade number {now} of that day. Your plan is up to {limit}.",
    "wait_after_loss": "{symbol} was opened {now} minutes after a loss. Your plan waits {limit}.",
    "stop_after_losses": "{symbol} was opened after {now} losing trades that day. Your plan stops for the day at {limit}.",
    "no_night": "{symbol} was opened between midnight and 6 am. Your plan rests at night.",
    "buy_only": "{symbol} is a short trade. Your plan only buys.",
}


# Said of a trade that has closed.
CLOSED = {"max_loss": "{symbol} closed {now}% against you. Your own limit is {limit}%.", "max_hold": "{symbol} was open for {now}. Your plan is up to {limit}."}


def reminders(plan: dict[str, Any], trades: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The trades worth a word: past a rule, opened since the plan was chosen, and surely still as we see them. For each its first rule."""
    return [{**t, "rule": next(iter(t["rules"])), "limit": plan["rules"][next(iter(t["rules"]))]} for t in trades if t["rules"] and not t["before"] and t["upToDate"]]


def sentence(r: dict[str, Any]) -> Said:
    rule, now = r["rule"], r["rules"][r["rule"]]
    values: dict[str, Any] = {} if rule in ("no_night", "buy_only") else {k: {"hours": v} if rule in ("max_hold", "win_hold") else f"{round(v, 1):g}" for k, v in (("now", now), ("limit", r["limit"]))}
    return says((not r["isOpen"] and CLOSED.get(rule)) or SENTENCES[rule], symbol=r["symbol"], **values)


# ---- What the page asks for ----
@router.get("/api/plan")
async def plan(request: Request, user: str = Depends(viewer)) -> Response:
    """The plan, and how the customer trades now: how long they keep a trade, and in which markets."""
    pool = request.app.state.pool
    now = await pool.fetchrow("""select count(*) as finished, count(*) filter (where instrument_type = 'spot') as spot, count(*) filter (where instrument_type = 'futures') as futures,
        percentile_cont(0.5) within group (order by extract(epoch from closed_at - timestamp)::float8 / 3600) as hours
        from (select * from trades where user_id = $1 and not is_open and realized_pnl is not null order by timestamp desc limit 500) t""", user)
    return answer(request, {"plan": await read_plan(pool, user), "finished": now["finished"], "spot": now["spot"], "futures": now["futures"], "usualHours": now["hours"]})


@router.put("/api/plan")
async def save_plan(request: Request, user: str = Depends(signed_in)) -> Response:
    chosen, pool = asked_plan(await asked_json(request)), request.app.state.pool
    if chosen is None:
        return answer(request, {"error": "This plan can't be saved. It needs at least one rule."}, 400)
    before = await read_plan(pool, user)
    # Changing a rule keeps the day the strategy was chosen.
    chosen["since"] = before["since"] if before and before["strategy"] == chosen["strategy"] else iso(now_ms())
    await pool.execute("""insert into settings (user_id, plan) values ($1, $2) on conflict (user_id) do update set updated_at = now(), plan = excluded.plan""", user, chosen)
    return answer(request, {"plan": chosen})


@router.delete("/api/plan")
async def forget_plan(request: Request, user: str = Depends(signed_in)) -> Response:
    await request.app.state.pool.execute("update settings set updated_at = now(), plan = null where user_id = $1", user)
    return answer(request, {"plan": None})


@router.get("/api/plan/check")
async def checked(request: Request, user: str = Depends(viewer)) -> Response:
    """?market=futures&rules={"max_loss":5}&since=2026-12-01T00:00:00.000Z. The last trades before the plan, and with `since` those after it."""
    asked, pool, clock = request.query_params, request.app.state.pool, request_clock(request)
    market = asked.get("market", "all")
    try:
        rules = asked_rules(json.loads(asked.get("rules", "")))
        since = from_ms(parse_ms(asked["since"])) if "since" in asked else None
    except (ValueError, OverflowError, RecursionError):
        rules = None
    if rules is None or market not in MARKETS:
        return answer(request, {"error": "These rules can't be checked."}, 400)
    first = await pool.fetchval(f"""select timestamp from trades where user_id = $1 and not is_open and realized_pnl is not null and ($2 = 'all' or instrument_type = $2)
        and ($3::timestamptz is null or timestamp < $3) order by timestamp desc offset {LAST - 1} limit 1""", user, market, since)
    trades, currency = await load_trades(pool, user, first and first - HISTORY, None, clock, asked_currency(request))
    trades = [t for t in trades if market in ("all", t["instrument_type"])]
    past = past_rules(trades, rules, clock, now_ms())
    done = [t for t in trades if t["net"] is not None]
    before = [t for t in done if since is None or t["timestamp"] < since][-LAST:]
    return answer(request, {"before": score(before, past, rules), "since": score([t for t in done if t["timestamp"] >= since], past, rules) if since else None}, currency=currency)


@router.get("/api/plan/open")
async def open_now(request: Request, user: str = Depends(viewer)) -> Response:
    pool = request.app.state.pool
    chosen = await read_plan(pool, user)
    trades, market = await open_against(pool, user, chosen, request_clock(request), now_ms()) if chosen else ([], None)
    return answer(request, {"open": [t for t in trades if t["isOpen"]], **({"by": market["by"], "page": PAGES[market["by"]]} if market else {})})
