"""The calendar's months and single days, with the day's own notes."""
from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .calendar_year import day_line
from .clock import iso, request_clock, to_ms
from .coin_moves import add_moves
from .currency import asked_currency
from .habits import HABIT_ORDER, find_habits
from .money import HISTORY_DAYS, add, split
from .periods import add_days, month_start, valid_day
from .trades import load_trades, sent, tags_of

router = APIRouter()
# What a day's note holds, and the answers a field may have.
NOTE = {"notes": None, "emotional_state": ("focused", "distracted", "confident", "anxious", "neutral"), "plan_followed": (True, False),
        "sleep_quality": ("good", "average", "poor"), "market_context": None}
SITE_NAMES = {"notes": "notes", "emotional_state": "emotionalState", "plan_followed": "planFollowed", "sleep_quality": "sleepQuality", "market_context": "marketContext"}


@router.get("/api/tba/first-year")
async def first_year(request: Request, user: str = Depends(viewer)) -> Response:
    """The year of the oldest trade, for the calendar's view of all years."""
    oldest = await request.app.state.pool.fetchval("select min(timestamp) from trades where user_id = $1", user)
    return answer(request, {"year": int(request_clock(request).day(to_ms(oldest))[:4]) if oldest else None})


@router.get("/api/tba/calendar")
async def calendar_month(request: Request, user: str = Depends(viewer)) -> Response:
    month = request.query_params.get("month", "")
    if len(month) != 7 or not valid_day(f"{month}-01"):
        return answer(request, {"error": "month must be YYYY-MM"}, 400)
    pool, clock = request.app.state.pool, request_clock(request)
    trades, currency = await load_trades(pool, user, clock.start_of_day(f"{month}-01"), clock.start_of_day(month_start(f"{month}-01", -1)), clock, asked_currency(request))
    finished = [t for t in trades if t["net"] is not None]
    tags = await tags_of(pool, finished)
    names = ("date", "netPnl", "realizedPnl", "fees", "tradeCount", "winCount", "lossCount", "topTags", "hasMacroEvent")
    days = [{k: line[k] for k in names} for line in (day_line(day, ts, [tag for t in ts for tag in tags[t["id"]]]) for day, ts in split(finished, lambda t: t["day"]).items())]
    nets = [d["netPnl"] for d in days]
    return answer(request, {"month": month, "days": days, "monthSummary": {
        "totalNetPnl": sum(nets), "totalFees": add(finished, "fees"), "totalTrades": len(finished), "winRate": sum(d["winCount"] for d in days) / len(finished) if finished else 0,
        "bestDay": max(nets, default=0), "worstDay": min(nets, default=0), "tradingDays": len(days),
    }}, currency=currency)


async def day_note(request: Request, user: str, day: str) -> dict[str, Any] | None:
    row = await request.app.state.pool.fetchrow(f"select date, {', '.join(NOTE)}, created_at from day_notes where user_id = $1 and date = $2", user, day)
    return {"date": row["date"], **{SITE_NAMES[k]: row[k] for k in NOTE}, "createdAt": iso(to_ms(row["created_at"]))} if row else None


def no_such_day(request: Request) -> Response:
    return answer(request, {"error": "No such date"}, 400)


@router.get("/api/tba/day/{day}")
async def one_day(request: Request, day: str, user: str = Depends(viewer)) -> Response:
    """The day's trades with the habits each showed, measured against the 90 days before, and the day's note."""
    if not valid_day(day):
        return no_such_day(request)
    pool, clock = request.app.state.pool, request_clock(request)
    start = clock.start_of_day(day)
    trades, currency = await load_trades(pool, user, start - timedelta(days=HISTORY_DAYS), clock.end_of_day(day), clock, asked_currency(request))
    today = [t for t in trades if t["timestamp"] >= start]
    await add_moves(pool, today)
    habits, tags = find_habits(today, trades[:len(trades) - len(today)], clock), await tags_of(pool, today)
    closed = [t for t in today if t["net"] is not None]
    wins = sum(t["net"] > 0 for t in closed)
    shown = ("id", "timestamp", "closed_at", "exchange", "instrument_type", "asset", "symbol", "direction", "position_size", "lots", "entry_price", "exit_price", "fees",
             "realized_pnl", "is_open", "remarks")
    return answer(request, {
        "date": day,
        "summary": {"netPnl": add(closed, "net"), "realizedPnl": add(closed, "realized_pnl"), "fees": add(closed, "fees"), "fundingCosts": 0,
                    "tradeCount": len(closed), "winCount": wins, "lossCount": len(closed) - wins},
        "trades": [{**{k: v for k, v in sent(t, *shown).items() if k != "usdNet"}, "netPnl": t["net"], "habits": [h for h in HABIT_ORDER if h in habits[t["id"]]],
                    "tags": tags[t["id"]]} for t in today],
        "journal": await day_note(request, user, day),
    }, currency=currency)


@router.get("/api/tba/journal/{day}")
async def read_journal(request: Request, day: str, user: str = Depends(viewer)) -> Response:
    if not valid_day(day):
        return no_such_day(request)
    return answer(request, await day_note(request, user, day) or {"date": day, **dict.fromkeys(SITE_NAMES.values()), "createdAt": None})


def asked_note(body: Any) -> dict[str, Any] | None:
    """The whole note as sent: a field left out is emptied. None when one makes no sense."""
    if not isinstance(body, dict):
        return None
    note = {k: body.get(site) for k, site in SITE_NAMES.items()}
    for k, allowed in NOTE.items():
        v = note[k]
        fine = v is None or (isinstance(v, str) and "\0" not in v if allowed is None else type(v) is type(allowed[0]) and v in allowed)
        if not fine:
            return None
    return note


@router.put("/api/tba/journal/{day}")
async def write_day_note(request: Request, day: str, user: str = Depends(signed_in)) -> Response:
    if not valid_day(day):
        return no_such_day(request)
    note = asked_note(await asked_json(request))
    if note is None:
        return answer(request, {"error": "That note can't be saved."}, 400)
    await request.app.state.pool.execute(f"""insert into day_notes (user_id, date, {", ".join(note)}) values ($1, $2, {", ".join(f"${i + 3}" for i in range(len(note)))})
        on conflict (user_id, date) do update set updated_at = now(), {", ".join(f"{k} = excluded.{k}" for k in note)}""", user, day, *note.values())
    return answer(request, await day_note(request, user, day))
