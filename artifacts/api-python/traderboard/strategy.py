"""The Strategies and Assets pages: finished trades to group in any way, how the trader's assets moved, and money put in,
taken out and moved between wallets."""
import re
from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import DAY_MS, Clock, from_ms, iso, now_ms, parse_ms, request_clock, request_range, to_ms, utc_day
from .currency import NoRates, asked_currency, daily_rates
from .rounding import whole
from .trades import FIELDS, Trade, load_trades, prepared, tags_of

router = APIRouter()
MOST_MOVES, MOST_LIQUIDATIONS = 300, 100


def bad_dates(request: Request) -> Response:
    return answer(request, {"error": "Dates must be YYYY-MM-DD"}, 400)


def last_90_days(dates: tuple[datetime | None, datetime | None]) -> datetime | None:
    """Where the page starts: the asked day, or 90 days ago when no dates were asked for."""
    return dates[0] if any(dates) else from_ms(now_ms()) - timedelta(days=90)


def grouped_by(t: Trade, clock: Clock) -> dict[str, Any]:
    """What the page can group a trade by."""
    return {
        "id": t["id"], "hour": clock.hour(t["opened_ms"]), "weekday": clock.weekday(t["opened_ms"]), "symbol": t["symbol"],
        "market": "spot" if "spot" in t["instrument_type"].lower() else "derivatives", "exchange": t["exchange"] or "manual",
        "side": "short" if re.search("short|sell", t["direction"], re.I) else "long",
        "holdMin": None if t["closed_ms"] is None else max(0, whole((t["closed_ms"] - t["opened_ms"]) / 60_000)),
    }


@router.get("/api/tba/strategy-trades")
async def strategy_trades(request: Request, user: str = Depends(viewer)) -> Response:
    """Finished trades between two days, both included, one short row each."""
    clock, pool = request_clock(request), request.app.state.pool
    dates = request_range(request, clock)
    if not dates:
        return bad_dates(request)
    trades, currency = await load_trades(pool, user, last_90_days(dates), dates[1], clock, asked_currency(request))
    finished = [t for t in trades if t["net"] is not None]
    tags = await tags_of(pool, finished)
    return answer(request, {"zone": clock.zone, "trades": [{
        **grouped_by(t, clock), "day": t["day"], "gross": t["realized_pnl"], "fees": t["fees"], "net": t["net"], "volume": t["notional"],
        "tags": tags[t["id"]],
    } for t in finished]}, currency=currency)


def asset_move(t: Trade, start: int | None, end: int | None) -> dict[str, Any] | None:
    """What a trade held at the start of a span, what was put in, what came back out and what is still held at its end:

        start + in + result - out = end

    so any group of trades adds up the same way. Everything is at the prices the trader paid and got. A result belongs to
    the day the trade closed. None when the trade was not held in the span; `end` is not part of it."""
    if not t["is_open"] and t["realized_pnl"] is None:
        return None
    closed = None if t["is_open"] else t["closed_ms"] if t["closed_ms"] is not None else t["opened_ms"]
    if (end is not None and t["opened_ms"] >= end) or (start is not None and closed is not None and closed < start):
        return None
    opened_in, closed_in = start is None or t["opened_ms"] >= start, closed is not None and (end is None or closed < end)
    cost, result = t["notional"], t["realized_pnl"] if closed_in else 0
    return {"start": 0 if opened_in else cost, "in": cost if opened_in else 0, "out": cost + result if closed_in else 0, "result": result,
            "fees": t["fees"] if closed_in else 0, "end": 0 if closed_in else cost, "opened": opened_in, "closed": closed_in}


@router.get("/api/tba/asset-moves")
async def asset_moves(request: Request, user: str = Depends(viewer)) -> Response:
    clock, pool = request_clock(request), request.app.state.pool
    dates = request_range(request, clock)
    if not dates:
        return bad_dates(request)
    start, end = last_90_days(dates), dates[1]
    rows = await pool.fetch(f"""select {FIELDS} from trades where user_id = $1 and ($3::timestamptz is null or timestamp < $3)
        and ($2::timestamptz is null or timestamp >= $2 or closed_at >= $2 or is_open) order by timestamp, id""", user, start, end)
    trades, currency = await prepared(rows, clock, asked_currency(request))
    span = [to_ms(d) if d else None for d in (start, end)]
    moved = [(t, move) for t in trades if (move := asset_move(t, *span))]
    tags = await tags_of(pool, [t for t, _ in moved])

    def closing(t: Trade) -> int | None:
        return None if t["is_open"] else t["closed_ms"] if t["closed_ms"] is not None else t["opened_ms"]

    return answer(request, {"moves": [{
        **move, **grouped_by(t, clock), "asset": t["asset"], "openedAt": iso(t["opened_ms"]), "openDay": t["day"],
        "closedAt": iso(at) if (at := closing(t)) is not None else None, "closeDay": clock.day(at) if at is not None else None,
        "quantity": abs(t["position_size"]), "entry": t["entry_price"], "exit": t["exit_price"], "tags": tags[t["id"]],
    } for t, move in moved]}, currency=currency)


def money_moves(flows: list[dict[str, Any]], hit: list[Trade], start: int | None, end: int | None) -> dict[str, Any]:
    """`flows` newest first, each with its worth. "account" is money crossing the account's border; other wallets are
    moves inside it. `hit` are the liquidated trades."""
    def inside(ms: int) -> bool:
        return (start is None or ms >= start) and (end is None or ms < end)

    def both(list_: list[dict[str, Any]]) -> tuple[float, float]:
        return sum(f["worth"] for f in list_ if f["worth"] > 0), -sum(f["worth"] for f in list_ if f["worth"] < 0)

    crossed, now = [f for f in flows if f["wallet"] == "account"], [f for f in flows if inside(f["ms"])]
    here = [f for f in crossed if inside(f["ms"])]
    (all_in, all_out), (money_in, money_out) = both(crossed), both(here)
    wallets = {w: dict(zip(("in", "out"), both([f for f in now if f["wallet"] == w and f["kind"] == "transfer"]))) for w in ("usdm", "coinm")}
    received, paid = both([f for f in now if f["kind"] == "funding"])
    # Binance's own names: a "kickback" is what the inviter earns when a friend trades, a "rebate" is the friend's own fee paid back.
    referral, rebate = (sum(f["worth"] for f in now if f["via"] == via) for via in ("REFERRAL_KICKBACK", "COMMISSION_REBATE"))
    forced = sorted((t for t in hit if inside(t["at"])), key=lambda t: -t["at"])
    return {
        "since": iso(crossed[-1]["ms"]) if crossed else None, "all": {"in": all_in, "out": all_out}, "in": money_in, "out": money_out,
        "unpriced": list(dict.fromkeys(f["coin"] for f in here if f["usd"] is None)),
        "moves": [{"id": f["id"], "at": iso(f["ms"]), "via": f["via"], "coin": f["coin"], "amount": f["amount"], "value": None if f["usd"] is None else f["worth"]} for f in here[:MOST_MOVES]],
        "count": len(here), "futures": wallets, "funding": {"paid": paid, "received": received}, "referral": referral, "rebate": rebate,
        "liquidations": {"count": len(forced), "net": sum(t["net"] for t in forced), "fees": -sum(f["worth"] for f in now if f["kind"] == "liquidation_fee"),
                         "trades": [{"id": t["id"], "symbol": t["symbol"], "side": t["side"], "at": iso(t["at"]), "net": t["net"]} for t in forced[:MOST_LIQUIDATIONS]]},
    }


@router.get("/api/tba/money-moves")
async def money_moves_page(request: Request, user: str = Depends(viewer)) -> Response:
    clock, pool, currency = request_clock(request), request.app.state.pool, asked_currency(request)
    dates = request_range(request, clock)
    if not dates:
        return bad_dates(request)
    flows = [{**r, "ms": to_ms(r["at"])} for r in await pool.fetch("""select id, at, wallet, kind, via, coin, amount, usd from account_flows
        where user_id = $1 order by at desc, id desc""", user)]
    rows = await pool.fetch(f"select {FIELDS} from trades where user_id = $1 and liquidated and not is_open and realized_pnl is not null", user)
    hit, currency = await prepared(rows, clock, currency)
    if not flows and not hit:
        return answer(request, {"known": False, "currency": currency}, currency=currency)
    try:
        rates = await daily_rates(currency, utc_day(flows[-1]["ms"]), utc_day(flows[0]["ms"])) if flows else {}
    except NoRates:
        return answer(request, {"error": "Rates for this currency can't be read right now"}, 503)
    for f in flows:
        f["worth"] = (f["usd"] or 0) * rates[utc_day(f["ms"])]
    for t in hit:
        t["at"] = t["closed_ms"] if t["closed_ms"] is not None else t["opened_ms"]
    histories = [r["history"] or {} for r in await pool.fetch("select history from exchange_links where user_id = $1 and exchange = 'binance'", user)]
    span = [to_ms(d) if d else None for d in dates]
    return answer(request, {
        "known": True, "currency": currency, **money_moves(flows, hit, *span),
        "refused": [what for h in histories for what in h.get("moneyRefused") or []],
        # Old deposits and withdrawals are read a part at a time; null once they are all in.
        "readUntil": min((h["moneyUntil"] for h in histories if h.get("moneyUntil") and now_ms() - parse_ms(h["moneyUntil"]) > 2 * DAY_MS), default=None),
    }, currency=currency)
