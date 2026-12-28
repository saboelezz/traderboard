"""The dashboard: its cards, the trades behind them, and why the result is what it is."""
import asyncio
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import iso, now_ms, request_clock, request_range
from .currency import asked_currency
from .fee_parts import add_fee_parts
from .habits import TELLS_LIQUIDATIONS, find_habits, main_habit
from .money import HISTORY_DAYS, Days, money_board
from .periods import DEFAULT_TILES, add_days, against_last_year, tile_range
from .trades import Trade, asked_filter, by_name, load_trades, query_text, tags_of

router = APIRouter()
MAX_TILES = 6  # so one request stays quick


@router.get("/api/board")
async def board(request: Request, user: str = Depends(viewer)) -> Response:
    """?tiles=today,month,custom:2026-01-01:2026-03-31: each card with its money, the cost of each habit, its coins
    and other splits, and the period before it. The control row adds q (coin), exchange, market and side, and
    compare=before|year|none. `choices` lists what the trades at hand could be narrowed to."""
    clock, keep, compare = request_clock(request), asked_filter(request), query_text(request, "compare")
    today = clock.day(now_ms())
    names = request.query_params["tiles"].split(",")[:MAX_TILES] if "tiles" in request.query_params else DEFAULT_TILES
    tiles = [t for n in names if (t := tile_range(n, today))] or [tile_range(n, today) for n in DEFAULT_TILES]
    if compare == "year":
        tiles = [against_last_year(t) for t in tiles]
    earliest, latest = min(today, *(t["prevFrom"] for t in tiles)), max(today, *(t["to"] for t in tiles))
    trades, currency = await load_trades(request.app.state.pool, user, clock.start_of_day(add_days(earliest, -HISTORY_DAYS)),
                                         clock.end_of_day(latest), clock, asked_currency(request), moves=True)
    days = Days(trades)

    def filled(tile: dict[str, Any]) -> dict[str, Any]:
        previous = None
        if compare != "none":
            whole = money_board(days.between(tile["prevFrom"], tile["prevTo"]), days.before(tile["prevFrom"]), clock, keep)
            previous = {k: whole[k] for k in ("totals", "habitsNet", "habitTrades")}
        return {**tile, **money_board(days.between(tile["from"], tile["to"]), days.before(tile["from"]), clock, keep, groups=True), "previous": previous}

    count: dict[str, int] = {}
    for t in trades:
        count[t["symbol"]] = count.get(t["symbol"], 0) + 1
    return answer(request, {
        "today": today, "tiles": [filled(t) for t in tiles], "hasTrades": bool(trades),
        "choices": {
            "coins": sorted(count, key=lambda s: (-count[s], by_name(s))),
            "exchanges": sorted({t["exchange"].lower() for t in trades} - {""}),
            "markets": sorted({t["instrument_type"].lower() for t in trades} - {""}),
        },
    }, currency=currency)


@router.get("/api/board/trades")
async def board_trades(request: Request, user: str = Depends(viewer)) -> Response:
    """?tile=month: a period's finished trades one by one, newest first, each with its habit and the trader's own
    words. The dashboard's lists, its own charts and the interactive view are all worked out from this one answer."""
    clock = request_clock(request)
    tile = tile_range(query_text(request, "tile"), clock.day(now_ms()))
    if not tile:
        return answer(request, {"error": "Not a period we know."}, 400)
    pool, first = request.app.state.pool, tile["from"]
    trades, currency = await load_trades(pool, user, clock.start_of_day(add_days(first, -HISTORY_DAYS)), clock.end_of_day(tile["to"]),
                                         clock, asked_currency(request), moves=True)
    keep, days = asked_filter(request), Days(trades)
    inside = days.between(first, tile["to"])
    habits = find_habits(inside, days.before(first), clock)
    shown = sorted((t for t in inside if t["net"] is not None and keep(t)), key=lambda t: -t["opened_ms"])
    tags, _ = await asyncio.gather(tags_of(pool, shown), add_fee_parts(pool, user, shown))
    return answer(request, {"trades": [{
        "id": t["id"], "at": iso(t["opened_ms"]), "symbol": t["symbol"], "market": t["instrument_type"], "exchange": t["exchange"], "side": t["side"],
        "gross": t["realized_pnl"], "fees": t["fees"], "feeParts": t["fee_parts"], "funding": t["funding"], "net": t["net"], "habit": main_habit(habits[t["id"]]), "habits": sorted(habits[t["id"]]),
        "day": t["day"], "closedAt": iso(t["closed_ms"]) if t["closed_ms"] is not None else None,
        "entry": t["entry_price"], "exit": t["exit_price"], "size": t["position_size"], "lots": t["lots"], "leverage": t["leverage"],
        "mood": t["mood"], "planFollowed": t["plan_followed"], "liquidated": t["liquidated"], "note": t["remarks"], "tags": tags[t["id"]],
    } for t in shown]}, currency=currency)


# The same steps as the Trades page's "Held for" filter, in hours, so each links to exactly its trades.
HELD = (("hour", 1), ("day", 24), ("week", 168), ("longer", float("inf")))
ENOUGH = 10  # with fewer finished trades the answers would say little


def held_for(t: Trade) -> str | None:
    """About how long a trade was held, or None when its closing time is not known."""
    if t["closed_ms"] is None or t["closed_ms"] <= t["opened_ms"]:
        return None
    return next(key for key, end in HELD if (t["closed_ms"] - t["opened_ms"]) / 3_600_000 < end)


def why(trades: list[Trade]) -> dict[str, Any]:
    """Four answers to "why did I make or lose this?": how big wins are against losses, how long trades were held,
    what liquidations cost, and how much of the damage a few trades did. One trade can count in more than one."""
    done = [t for t in trades if t["net"] is not None]
    wins, losses = [t for t in done if t["net"] > 0], sorted((t for t in done if t["net"] < 0), key=lambda t: t["net"])

    def part(ts: list[Trade]) -> dict[str, Any]:
        return {"trades": len(ts), "net": sum(t["net"] for t in ts), "wins": sum(t["net"] > 0 for t in ts)}

    total, forced = part(done), part([t for t in done if t["liquidated"]])
    # At most a tenth of the trades, or "a few trades" would be most of them.
    worst = part(losses[:min(10, len(done) // 10)])
    avg_win = part(wins)["net"] / len(wins) if wins else None
    avg_loss = -part(losses)["net"] / len(losses) if losses else None
    held = [(held_for(t), t) for t in done]
    return {
        "enough": len(done) >= ENOUGH,
        "total": {**total, "first": iso(min(t["opened_ms"] for t in done)) if done else None},
        "sizes": {"wins": len(wins), "losses": len(losses), "avgWin": avg_win, "avgLoss": avg_loss,
                  # The share of trades to win for a result of zero, at these average sizes.
                  "breakEven": avg_loss / (avg_win + avg_loss) if wins and losses else None},
        "held": [{"key": key, **part([t for k, t in held if k == key])} for key, _ in HELD],
        "liquidated": {**forced, "others": total["net"] - forced["net"]},
        "worst": {**worst, "others": total["net"] - worst["net"], "rest": len(done) - worst["trades"]},
    }


@router.get("/api/board/answers")
async def board_answers(request: Request, user: str = Depends(viewer)) -> Response:
    """?from=&to=: all time without dates. Takes the control row's filter."""
    clock, keep = request_clock(request), asked_filter(request)
    dates = request_range(request, clock)
    if not dates:
        return answer(request, {"error": "Dates must be YYYY-MM-DD"}, 400)
    trades, currency = await load_trades(request.app.state.pool, user, *dates, clock, asked_currency(request))
    mine = [t for t in trades if keep(t)]
    unread = any(t["instrument_type"] == "futures" and t["exchange"] not in TELLS_LIQUIDATIONS for t in mine)
    return answer(request, {**why(mine), "liquidationsUnread": unread}, currency=currency)


@router.get("/api/changes")
async def changes(request: Request, user: str = Depends(viewer)) -> Response:
    """A short fingerprint of the customer's data. The site asks for it every few seconds and reloads its numbers
    only when it changes. Counts and sums are enough: adding, deleting or editing a trade changes one of them."""
    row = await request.app.state.pool.fetchrow("""
        select concat_ws('|', all_trades, open_trades, added, closed, money, size, notes, written) as version from
          (select count(*) as all_trades, count(*) filter (where is_open) as open_trades, coalesce(max(created_at)::text, '') as added, coalesce(max(closed_at)::text, '') as closed,
             coalesce(round(sum(coalesce(realized_pnl, 0) - fees)::numeric, 6)::text, '') as money,
             coalesce(round(sum(position_size * entry_price)::numeric, 6)::text, '') as size from trades where user_id = $1) t,
          (select count(*) as notes, coalesce(max(updated_at)::text, '') as written from day_notes where user_id = $1) n""", user)
    return answer(request, {"version": row["version"], "today": request_clock(request).day(now_ms())}, cache="no-store")
