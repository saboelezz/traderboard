"""One trade on its own page: the habits it showed and why, how it compares with the trader's own last 90 days, the day
around it, the record on that coin, and the trader's own words about it."""
from collections import Counter
from statistics import fmean, median
from typing import Any, Callable

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import Clock, iso, now_ms, request_clock
from .coin_moves import add_moves
from .currency import asked_currency
from .fee_parts import add_fee_parts
from .habits import HABIT_ORDER, find_habits
from .money import HISTORY_DAYS, add
from .periods import add_days
from .positions import read_parts
from .rounding import fixed, whole
from .trades import FIELDS, STORED, Trade, load_trades, prepared, sent, tags_of, trade_number

router = APIRouter()
MOODS = ("focused", "confident", "neutral", "distracted", "anxious")


def minutes(t: Trade) -> float | None:
    return None if t["closed_ms"] is None else (t["closed_ms"] - t["opened_ms"]) / 60_000


def compared(me: Trade, trades: list[Trade], clock: Clock) -> dict[str, Any]:
    """This trade's size, holding time, hour and day next to what is normal for the trader. `trades` reach up to the
    end of its day, oldest first, itself included."""
    others = [t for t in trades if t["id"] != me["id"]]
    finished = [t for t in others if t["net"] is not None]
    sizes = [t["notional"] for t in others if t["notional"] > 0]

    def usually_held(kind: Callable[[float], bool]) -> float | None:
        held = [minutes(t) for t in finished if kind(t["net"]) and t["closed_ms"] is not None]
        return fmean(held) if held else None

    hours: dict[int, list[float]] = {}
    for t in finished:
        hours.setdefault(clock.hour(t["opened_ms"]), []).append(t["net"])
    ranked = sorted((h for h, nets in hours.items() if len(nets) >= 3), key=lambda h: -sum(hours[h]))
    hour, days = clock.hour(me["opened_ms"]), Counter(t["day"] for t in trades)
    today = days.pop(me["day"], 1)
    return {
        "size": {"trade": me["notional"], "usual": (usual := median(sizes)), "times": me["notional"] / usual} if sizes else None,
        "hold": None if me["closed_ms"] is None else {"trade": minutes(me), "winners": usually_held(lambda n: n > 0), "losers": usually_held(lambda n: n < 0)},
        "hour": {"hour": hour, "net": sum(hours.get(hour, [])), "trades": len(hours.get(hour, [])), "best": ranked[0] if ranked else None, "worst": ranked[-1] if ranked else None},
        "day": {"trades": today, "usual": whole(median(days.values())) if days else 0},
    }


def reasons(me: Trade, trades: list[Trade], habits: list[str], normal: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Why each habit was flagged, with this trade's own numbers. Words with {marks} and their values apart, so the site
    can show them in any language, and amounts as the customer likes them."""
    loss = next((t for t in reversed(trades) if t["opened_ms"] < me["opened_ms"] and t["net"] is not None and t["net"] < 0
                 and t["closed_ms"] is not None and t["closed_ms"] <= me["opened_ms"]), None)
    size, hold = normal["size"], normal["hold"]
    why: dict[str, dict[str, Any]] = {
        "liquidated": {"t": "The exchange liquidated it."},
        "late_night": {"t": "Opened at {hour}, late at night for you.", "v": {"hour": f"{normal['hour']['hour']:02d}:00"}},
        "busy_days": {"t": "Trades that day: {n}. Your usual: {usual}.", "v": {"n": normal["day"]["trades"], "usual": normal["day"]["usual"]}},
        "chasing": {"t": "Opened after the coin had already jumped sharply."},
        "lottery": {"t": "A small, very volatile coin with a lottery-like payoff."},
    }
    if loss:
        why["quick_after_loss"] = {"t": "Opened soon after a loss of {money} on {symbol}. Minutes between them: {m}.",
                                   "v": {"m": whole((me["opened_ms"] - loss["closed_ms"]) / 60_000), "money": {"amount": loss["net"]}, "symbol": loss["symbol"]}}
    if size:
        times = fixed(size["times"], 1)
        why["bigger_after_loss"] = ({"t": "Size was {x}× your usual, right after a loss of {money}.", "v": {"x": times, "money": {"amount": loss["net"]}}} if loss
                                    else {"t": "Size was {x}× your usual.", "v": {"x": times}})
    if hold and hold["losers"] is not None and hold["winners"] is not None:
        why["held_losers"] = {"t": "Held for {a} hours; your winners usually last {b} hours.", "v": {"a": fixed(hold["trade"] / 60, 1), "b": fixed(hold["winners"] / 60, 1)}}
    return {h: why[h] for h in habits if h in why}


def coin_record(me: Trade, same: list[Trade]) -> dict[str, Any]:
    """Every trade on this coin, `same` oldest first."""
    closed = [t for t in same if t["net"] is not None]
    held = [minutes(t) for t in closed if t["closed_ms"] is not None]
    return {
        "trades": len(same), "closed": len(closed), "wins": sum(t["net"] > 0 for t in closed), "net": add(closed, "net"),
        "avgHoldMin": fmean(held) if held else None,
        # 1 is the best result on this coin.
        "rank": None if me["net"] is None else sum(t["net"] > me["net"] for t in closed) + 1,
        "recent": [_brief(t) for t in reversed([t for t in same if t["id"] != me["id"]][-6:])],
    }


def _brief(t: Trade) -> dict[str, Any]:
    return {"id": t["id"], "time": iso(t["opened_ms"]), "direction": t["direction"], "net": t["net"], "open": t["net"] is None}


ASK_DAYS = 30  # coins no exchange tells us about are asked about after this long


async def asks(pool: Any, user: str, me: Trade, clock: Clock, now: int) -> bool:
    """Whether to ask what became of coins that were bought and never sold: they are not in the account, or nobody can tell."""
    if not (me["is_open"] and me["instrument_type"] == "spot" and me["long"] and me["left_to"] is None and (me["source_key"] or "").startswith("fill:")):
        return False
    still, _ = await prepared(await pool.fetch(f"select {FIELDS} from trades where user_id = $1 and is_open and instrument_type = 'spot'", user), clock, "USD")
    part = (await read_parts(pool, user, still)).get(me["id"])
    return part == 0 or (part is None and now - me["opened_ms"] > ASK_DAYS * 86_400_000)


@router.get("/api/trade-story/{number}")
async def trade_story(request: Request, number: str, user: str = Depends(viewer)) -> Response:
    trade_id, pool, clock, currency = trade_number(number), request.app.state.pool, request_clock(request), asked_currency(request)
    if not trade_id:
        return answer(request, {"error": "Not a trade number."}, 400)
    # Every trade on the same coin, this one among them.
    rows = await pool.fetch(f"""select {FIELDS} from trades where user_id = $1 and symbol = (select symbol from trades where id = $2 and user_id = $1)
                                order by timestamp, id""", user, trade_id)
    same, currency = await prepared(rows, clock, currency)
    me = next((t for t in same if t["id"] == trade_id), None)
    if not me:
        return answer(request, {"error": "Trade not found"}, 404)
    trades, currency = await load_trades(pool, user, clock.start_of_day(add_days(me["day"], -HISTORY_DAYS)), clock.end_of_day(me["day"]), clock, currency)
    await add_fee_parts(pool, user, [me])
    today = [t for t in trades if t["day"] == me["day"]]
    await add_moves(pool, today)
    shown = find_habits(today, [t for t in trades if t["day"] != me["day"]], clock).get(trade_id, set())
    habits = [h for h in HABIT_ORDER if h in shown]
    normal = compared(me, trades, clock)
    losses_before = 0
    for t in reversed([t for t in trades if t["opened_ms"] < me["opened_ms"] and t["net"] is not None]):
        if t["net"] >= 0:
            break
        losses_before += 1
    # The trades just before and after, by opening time, for the page's arrows.
    around = await pool.fetchrow("""select
        (select id from trades where user_id = $1 and (timestamp, id) < ($2, $3) order by timestamp desc, id desc limit 1) as before,
        (select id from trades where user_id = $1 and (timestamp, id) > ($2, $3) order by timestamp, id limit 1) as after""", user, me["timestamp"], trade_id)
    return answer(request, {
        "normal": normal, "why": reasons(me, trades, habits, normal),
        "coin": coin_record(me, same), "lossesBefore": losses_before,
        "trade": {**sent(me, *STORED), "net": me["net"], "feeParts": me["fee_parts"]}, "day": me["day"], "habits": habits, "tags": (await tags_of(pool, [me]))[trade_id],
        "dayTrades": [{**_brief(t), "symbol": t["symbol"]} for t in today], "dayNet": sum(t["net"] or 0 for t in today),
        "prevId": around["before"], "nextId": around["after"], "askLeft": await asks(pool, user, me, clock, now_ms()),
    }, currency=currency)


# ---- The trader's own words ----

async def _change(request: Request, trade_id: int, user: str, changes: dict[str, Any]) -> bool:
    return bool(await request.app.state.pool.fetchval(f"""update trades set {", ".join(f"{k} = ${i + 3}" for i, k in enumerate(changes))}
        where id = $1 and user_id = $2 returning id""", trade_id, user, *changes.values()))


def _not_found(request: Request) -> Response:
    return answer(request, {"error": "Trade not found"}, 404)


@router.put("/api/trade-story/{number}/note")
async def write_note(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    trade_id, body = trade_number(number), await asked_json(request)
    note = body.get("note") if isinstance(body, dict) else None
    if not trade_id or not isinstance(note, str):
        return answer(request, {"error": "Send a note."}, 400)
    return answer(request, {"ok": True}) if await _change(request, trade_id, user, {"remarks": note.replace("\0", "")[:4000] or None}) else _not_found(request)


def asked_journal(body: Any) -> dict[str, Any] | None:
    """The fields a request changes. Null clears one; a field left out stays as it is. None when it makes no sense."""
    if not isinstance(body, dict):
        return None
    out = {}
    if "mood" in body:
        if body["mood"] is not None and body["mood"] not in MOODS:
            return None
        out["mood"] = body["mood"]
    if "planFollowed" in body:
        if body["planFollowed"] is not None and not isinstance(body["planFollowed"], bool):
            return None
        out["plan_followed"] = body["planFollowed"]
    return out or None


@router.put("/api/trade-story/{number}/journal")
async def write_journal(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    """The mood, and whether the plan was followed, for this one trade. The Day page keeps the day's own."""
    trade_id, changes = trade_number(number), asked_journal(await asked_json(request))
    if not trade_id or not changes:
        return answer(request, {"error": "Send a mood, or whether the plan was followed."}, 400)
    if not await _change(request, trade_id, user, changes):
        return _not_found(request)
    row = await request.app.state.pool.fetchrow("select mood, plan_followed from trades where id = $1", trade_id)
    return answer(request, {"mood": row["mood"], "planFollowed": row["plan_followed"]})


async def _own_tags(request: Request, number: str, user: str, change: str, tag: Any) -> Response:
    trade_id, pool = trade_number(number), request.app.state.pool
    if not trade_id or not isinstance(tag, str) or "\0" in tag:
        return answer(request, {"error": "Send a tag."}, 400)
    if not await pool.fetchval("select id from trades where id = $1 and user_id = $2", trade_id, user):
        return _not_found(request)
    await pool.execute(change, trade_id, tag)
    return answer(request, {"tradeId": trade_id, "tags": (await tags_of(pool, [{"id": trade_id}]))[trade_id]})


@router.post("/api/tba/trades/{number}/tags")
async def add_tag(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    body = await asked_json(request)
    return await _own_tags(request, number, user, """insert into trade_tags (trade_id, tag)
        select $1, $2::text where not exists (select from trade_tags where trade_id = $1 and tag = $2::text)""", body.get("tag") if isinstance(body, dict) else None)


# A tag may hold a "/".
@router.delete("/api/tba/trades/{number}/tags/{tag:path}")
async def remove_tag(request: Request, number: str, tag: str, user: str = Depends(signed_in)) -> Response:
    return await _own_tags(request, number, user, "delete from trade_tags where trade_id = $1 and tag = $2", tag)
