"""The Trades page: the list with its filters and sorting, what the account holds, and a short summary."""
import asyncio
import re
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import Clock, iso, request_clock, to_ms
from .currency import asked_currency, places
from .fee_parts import add_fee_parts, total_parts
from .money import add
from .periods import valid_day
from .rounding import fixed, whole
from .trades import FIELDS, Trade, prepared, sent, tags_of

router = APIRouter()

# Binance's futures settled in the coin itself: BTCUSD_PERP, BTCUSD_250627.
COINM = "symbol ~ '_(PERP|[0-9]{6})$'"
# The names a coin is traded under: BTCUSDT, BTC/USDC, BTC-USD-SWAP, BTCUSD_250627, 1000PEPEUSDT (CoinLogo.tsx reads them the same way).
PLAIN = "regexp_replace(upper({}symbol), '[^A-Z0-9]', '', 'g')"
PAIRS = r"^(10{3,})?%s(USDT|USDC|FDUSD|BUSD|TUSD|DAI|USD|EUR|TRY|BTC|ETH|BNB)?(PERPETUAL|PERP|SWAP|\d{6}(\d+[CP])?)?$"
NET = "(case when is_open then null else realized_pnl - fees end)"
VALUE = "(position_size * entry_price)"
# Hours. Null while open, or when the opening or closing time is unknown.
HELD = "(case when closed_at > timestamp then extract(epoch from closed_at - timestamp) / 3600 end)"
LONG, SHORT = "direction in ('buy', 'long', 'open_long')", "direction in ('sell', 'short', 'open_short')"
SORTS = {"opened": "timestamp", "closed": "closed_at", "symbol": "symbol", "side": LONG, "value": VALUE, "net": NET, "fees": "fees", "held": HELD}
# Filters that pick one of a few answers.
CHOICES = {
    "instrumentType": {**{k: f"instrument_type = '{k}'" for k in ("spot", "futures", "options", "margin")},
                       "coinm": f"instrument_type = 'futures' and {COINM}", "usdm": f"instrument_type = 'futures' and not {COINM}"},
    "result": {"won": f"{NET} > 0", "lost": f"{NET} <= 0", "liquidated": "liquidated", "open": "is_open"},
    "held": {"hour": f"{HELD} < 1", "day": f"{HELD} >= 1 and {HELD} < 24", "week": f"{HELD} >= 24 and {HELD} < 168", "longer": f"{HELD} >= 168"},
    "plan": {"yes": "plan_followed", "no": "not plan_followed", "none": "plan_followed is null"},
    "notes": {"with": "coalesce(remarks, '') <> ''", "without": "coalesce(remarks, '') = ''"},
    "tagged": {"yes": "exists (select from trade_tags where trade_id = trades.id)", "no": "not exists (select from trade_tags where trade_id = trades.id)"},
}
# Filters that compare with a number. Amounts are in dollars, as stored.
NUMBERS = {"leverageMin": "leverage >=", "leverageMax": "leverage <=", "pnlMin": f"{NET} >=", "pnlMax": f"{NET} <=", "valueMin": f"{VALUE} >=", "valueMax": f"{VALUE} <="}
MOST_ROWS = 5000


def asked_trades(asked: dict[str, str], user: str, clock: Clock) -> tuple[str, list[Any]] | None:
    """The page's filters as a condition for the database, with its values. None when one makes no sense."""
    conditions, values = ["user_id = $1"], [user]

    def where(condition: str, value: Any) -> None:
        values.append(value)
        conditions.append(condition.replace("?", f"${len(values)}"))

    for name, choices in CHOICES.items():
        if name in asked:
            if asked[name] not in choices:
                return None
            conditions.append(f"({choices[asked[name]]})")
    for name, condition in NUMBERS.items():
        if name in asked:
            if not re.fullmatch(r"[-+]?[0-9]{1,15}(\.[0-9]*)?", asked[name].strip()):
                return None
            where(f"{condition} ?", float(asked[name]))
    if not all(valid_day(asked[k]) for k in ("dateFrom", "dateTo") if k in asked):
        return None
    if "dateFrom" in asked:
        where("timestamp >= ?", clock.start_of_day(asked["dateFrom"]))
    if "dateTo" in asked:
        where("timestamp < ?", clock.end_of_day(asked["dateTo"]))
    if "exchange" in asked:
        where("exchange = ?", asked["exchange"])
    if "asset" in asked:  # a coin the trader has, else any part of a name: "OM" is not ATOM, and "BT" finds BTC
        name = asked["asset"].strip().upper()
        values += [PAIRS % (re.sub("[^A-Z0-9]", "", name) or "-"), name]
        pairs, part = f"${len(values) - 1}", f"${len(values)}"
        conditions.append(f"({PLAIN.format('')} ~ {pairs} or not exists (select from trades own where own.user_id = $1 and {PLAIN.format('own.')} ~ {pairs}) "
                          f"and strpos(upper(symbol), {part}) > 0)")
    if "symbol" in asked:  # exactly this one: links from the coin tables
        where("upper(symbol) = ?", asked["symbol"].upper())
    if "mood" in asked:
        where("mood = ?", asked["mood"])
    if asked.get("direction") in ("long", "short"):
        conditions.append(LONG if asked["direction"] == "long" else SHORT)
    tags = [t for t in (t.strip() for t in asked.get("tags", "").split(",")) if t]
    if tags:
        where("exists (select from trade_tags where trade_id = trades.id and tag = any(?))", tags)
    return " and ".join(conditions), values


def filled_in(request: Request) -> dict[str, str]:
    """An empty filter counts as none."""
    return {k: v for k, v in request.query_params.items() if v.strip() and "\0" not in v}


def not_a_filter(request: Request) -> Response:
    return answer(request, {"error": "That filter can't be used."}, 400)


def minutes_held(t: Trade) -> int | None:
    return whole((t["closed_ms"] - t["opened_ms"]) / 60_000) if t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"] else None


MONEY_SORTS = {"value": "notional", "net": "net", "fees": "fees"}


def by_amount(trades: list[Trade], sort: str, down: bool) -> list[Trade]:
    """Trades by an amount as it is shown; those without one stay at the end, and equal ones keep their order."""
    field = MONEY_SORTS[sort]
    return sorted((t for t in trades if t[field] is not None), key=lambda t: t[field], reverse=down) + [t for t in trades if t[field] is None]


@router.get("/api/trades")
async def trade_list(request: Request, user: str = Depends(viewer)) -> Response:
    asked, clock, pool = filled_in(request), request_clock(request), request.app.state.pool
    sort, way = asked.get("sort", "opened"), asked.get("dir", "desc")
    page, limit = asked.get("page", "1"), asked.get("limit", "50")
    chosen = asked_trades(asked, user, clock)
    if (not chosen or sort not in SORTS or way not in ("asc", "desc") or not re.fullmatch("[1-9][0-9]{0,6}", page)
            or not re.fullmatch("[1-9][0-9]{0,3}", limit) or int(limit) > MOST_ROWS):
        return not_a_filter(request)
    where, values = chosen
    size, skip = int(limit), (int(page) - 1) * int(limit)
    if sort in MONEY_SORTS and asked_currency(request) != "USD":
        # Stored in dollars, shown at each day's rate: only the shown amounts give the right order.
        trades, currency = await _all_of(request, user) or ([], "USD")
        total, trades = len(trades), by_amount(trades, sort, way == "desc")[skip:skip + size]
    else:
        rows, total = await asyncio.gather(
            pool.fetch(f"""select {FIELDS} from trades where {where} order by {SORTS[sort]} {way} nulls last, timestamp desc, id desc
                           limit {size} offset {skip}""", *values),
            pool.fetchval(f"select count(*) from trades where {where}", *values))
        trades, currency = await prepared(rows, clock, asked_currency(request))
    tags, _ = await asyncio.gather(tags_of(pool, trades), add_fee_parts(pool, user, trades))
    return answer(request, {"trades": [{
        **sent(t, "id", "timestamp", "exchange", "instrument_type", "asset", "symbol", "direction", "position_size", "lots", "entry_price", "exit_price", "fees", "funding_rate",
               "realized_pnl", "remarks", "leverage", "margin_used", "is_open", "expiry", "strike_price", "option_type", "closed_at", "liquidated", "funding"),
        "day": t["day"], "netPnl": t["net"], "feeParts": t["fee_parts"], "durationMinutes": minutes_held(t), "tags": tags[t["id"]], "addedByHand": t["source_key"] is None,
    } for t in trades], "total": total, "page": int(page), "limit": int(limit)}, currency=currency)


@router.get("/api/trades/overview")
async def overview(request: Request, user: str = Depends(viewer)) -> Response:
    """Everything the account holds, whatever the page is filtered to, and what it can be narrowed to."""
    pool = request.app.state.pool
    kind = f"case when instrument_type <> 'futures' then instrument_type when {COINM} then 'coinm' else 'usdm' end"
    *counts, span, tags = await asyncio.gather(
        *(pool.fetch(f"select {what} as key, count(*) as n from trades where user_id = $1 group by 1 order by 2 desc, 1", user) for what in (kind, "symbol", "exchange")),
        pool.fetchrow("select min(timestamp) as first, max(timestamp) as last from trades where user_id = $1", user),
        pool.fetch("select distinct g.tag from trade_tags g join trades t on t.id = g.trade_id where t.user_id = $1", user))
    kinds, coins, exchanges = ([dict(r) for r in rows] for rows in counts)
    return answer(request, {"total": sum(k["n"] for k in kinds), "kinds": kinds, "coins": coins, "exchanges": exchanges,
                            **{k: iso(to_ms(v)) if v else None for k, v in span.items()}, "tags": sorted(r["tag"] for r in tags)})


async def _all_of(request: Request, user: str) -> tuple[list[Trade], str] | None:
    """Every trade the filters leave, newest first."""
    clock = request_clock(request)
    chosen = asked_trades(filled_in(request), user, clock)
    if not chosen:
        return None
    rows = await request.app.state.pool.fetch(f"select {FIELDS} from trades where {chosen[0]} order by timestamp desc, id desc", *chosen[1])
    return await prepared(rows, clock, asked_currency(request))


@router.get("/api/trades/analytics")
async def analytics(request: Request, user: str = Depends(viewer)) -> Response:
    """The few facts about each trade that the page's day totals, bars and tags are counted from."""
    found = await _all_of(request, user)
    if not found:
        return not_a_filter(request)
    tags = await tags_of(request.app.state.pool, found[0])
    items = [{**{k: v for k, v in sent(t, "id", "asset", "symbol", "direction", "leverage", "is_open").items() if k != "usdNet"},
              "day": t["day"], "netPnl": t["net"], "durationMinutes": minutes_held(t), "tags": tags[t["id"]]} for t in found[0]]
    return answer(request, {"items": items, "total": len(items)}, currency=found[1])


def summary(trades: list[Trade], decimals: int = 2) -> dict[str, Any]:
    """`trades` newest first."""
    if not trades:
        return {"stats": None}
    closed = [t for t in trades if t["net"] is not None]
    wins, losses = [t for t in closed if t["net"] > 0], [t for t in closed if t["net"] <= 0]
    gross, fees = add(closed, "realized_pnl"), add(closed, "fees")
    win_rate = 100 * len(wins) / len(closed) if closed else 0
    leverage = add(trades, "leverage") / len(trades)
    still_open = sum(t["is_open"] for t in trades)
    return {"stats": {
        "totalTrades": len(trades), "closedTrades": len(closed), "openTrades": still_open, "winners": len(wins), "losers": len(losses),
        "totalPnl": float(fixed(gross, decimals)), "totalFees": float(fixed(fees, decimals)), "feeParts": total_parts(closed), "netPnl": float(fixed(gross - fees, decimals)), "winRate": float(fixed(win_rate, 1)),
        "avgWin": add(wins, "net") / len(wins) if wins else None, "avgLoss": add(losses, "net") / len(losses) if losses else None,
        "liquidated": sum(t["liquidated"] for t in trades), "avgLeverage": float(fixed(leverage, 1)),
    }}


@router.get("/api/trades/narrative")
async def narrative(request: Request, user: str = Depends(viewer)) -> Response:
    found = await _all_of(request, user)
    if not found:
        return not_a_filter(request)
    await add_fee_parts(request.app.state.pool, user, found[0])
    return answer(request, summary(found[0], places(found[1])), currency=found[1])
