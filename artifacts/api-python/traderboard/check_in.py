"""The check-in before trading: how the trader feels today, how days like this went for them, and what to watch today.
It only describes their own history: no market signals, no advice to buy or sell."""
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import DAY_MS, Clock, from_ms, now_ms, request_clock
from .coin_moves import add_moves
from .currency import chosen_currency
from .days import NOTE
from .money import add, split
from .periods import add_days
from .review import review_of
from .trades import Trade, load_trades

router = APIRouter()
ANSWERS = {"mood": "emotional_state", "sleep": "sleep_quality"}
PATTERN_DAYS, NOTED_DAYS = 90, 180
MIN_DAYS = 3  # days like this one, and others, needed to compare
MIN_WEEKDAYS = 4  # days needed to judge a weekday


def weekday_of(day: str) -> int:
    """0 is Sunday."""
    return date.fromisoformat(day).isoweekday() % 7


def pattern_facts(trades: list[Trade], today: str, clock: Clock) -> list[dict[str, Any]]:
    """What to watch today: the weekday, when it is clearly the weakest, and the habit that cost most in the last 30 days.
    Today is still going, so only the days before it count."""
    before, facts = [t for t in trades if t["day"] < today], []
    nets = {day: add(ts, "net") for day, ts in split((t for t in before if t["net"] is not None), lambda t: t["day"]).items()}
    weekdays = {w: sum(nets[d] for d in days) / len(days) for w, days in split(nets, weekday_of).items() if len(days) >= MIN_WEEKDAYS}
    weekday = weekday_of(today)
    if len(weekdays) >= 2 and min(weekdays, key=weekdays.__getitem__) == weekday and weekdays[weekday] < 0:
        others = [net for day, net in nets.items() if weekday_of(day) != weekday]
        facts.append({"kind": "weekday", "weekday": weekday, "days": len(nets) - len(others), "avgNet": weekdays[weekday], "otherAvgNet": sum(others) / len(others)})

    month = add_days(today, -30)
    review = review_of([t for t in before if t["day"] >= month], [t for t in before if t["day"] < month], {}, clock)
    facts += [{"kind": "behaviour", "id": p["id"], "trades": p["trades"], "net": p["net"]} for p in review["patterns"] if p["id"] == review["costliest"]]
    return facts


async def todays_patterns(pool: Any, user: str, clock: Clock, now: int) -> list[dict[str, Any]]:
    """For the phone alert, in dollars."""
    trades, _ = await load_trades(pool, user, from_ms(now - PATTERN_DAYS * DAY_MS), None, clock, "USD", moves=True)
    return pattern_facts(trades, clock.day(now), clock)


def compared(days: list[dict[str, Any]], field: str, today: str | None) -> dict[str, Any] | None:
    """How days with today's mood (or sleep) went, beside the trader's other noted days."""
    noted = [d for d in days if d[field] is not None]
    same, others = [d for d in noted if d[field] == today], [d for d in noted if d[field] != today]
    if today is None or min(len(same), len(others)) < MIN_DAYS:
        return None
    return {"key": today, "days": len(same), "avgNet": add(same, "net") / len(same), "otherDays": len(others), "otherAvgNet": add(others, "net") / len(others)}


async def _check_in(request: Request, user: str, tried: dict[str, str] | None = None) -> Response:
    pool, clock, now = request.app.state.pool, request_clock(request), now_ms()
    today = clock.day(now)
    trades, currency = await load_trades(pool, user, from_ms(now - (NOTED_DAYS + 1) * DAY_MS), None, clock, chosen_currency(request))
    nets = {day: add(ts, "net") for day, ts in split((t for t in trades if t["net"] is not None), lambda t: t["day"]).items()}
    notes = {r["date"]: {k: r[column] for k, column in ANSWERS.items()} for r in await pool.fetch(
        "select date, emotional_state, sleep_quality from day_notes where user_id = $1 and date between $2 and $3", user, clock.day(now - NOTED_DAYS * DAY_MS), today)}
    mine = {**notes.pop(today, dict.fromkeys(ANSWERS)), **(tried or {})}
    days = [{**note, "net": nets[day]} for day, note in notes.items() if day in nets and any(note.values())]
    recent = [t for t in trades if t["opened_ms"] >= now - PATTERN_DAYS * DAY_MS]
    await add_moves(pool, recent)
    return answer(request, {"date": today, **mine, "insight": {**{k: compared(days, k, mine[k]) for k in ANSWERS}, "notedDays": len(days)},
                            "patterns": pattern_facts(recent, today, clock)}, currency=currency)


@router.get("/api/check-in")
async def check_in(request: Request, user: str = Depends(viewer)) -> Response:
    """?mood=...&sleep=... answers as if that had been said today and keeps nothing: visitors of the example try it out."""
    asked = request.query_params
    return await _check_in(request, user, {k: asked[k] for k, column in ANSWERS.items() if asked.get(k) in NOTE[column]})


@router.post("/api/check-in")
async def save_check_in(request: Request, user: str = Depends(signed_in)) -> Response:
    """{ mood?, sleep? }: kept in today's note, next to everything else in it."""
    asked = await asked_json(request)
    if not isinstance(asked, dict) or not asked or asked.keys() - ANSWERS or any(v not in (None, *NOTE[ANSWERS[k]]) for k, v in asked.items()):
        return answer(request, {"error": "Send mood, sleep or both."}, 400)
    columns = [ANSWERS[k] for k in asked]
    await request.app.state.pool.execute(f"""insert into day_notes (user_id, date, {", ".join(columns)}) values ($1, $2, {", ".join(f"${i + 3}" for i in range(len(columns)))})
        on conflict (user_id, date) do update set updated_at = now(), {", ".join(f"{c} = excluded.{c}" for c in columns)}""",
        user, request_clock(request).day(now_ms()), *asked.values())
    return await _check_in(request, user)
