"""What the customer pays to run their trading: subscriptions, data, hardware, courses. Typed in or read from their own sheet.

An expense is one amount in dollars that is paid once or again and again. Only payments up to today count. The P&L statement and
the cash flow take them off after the trading result; no trade and no balance changes because of them.
"""
import math
import re
from calendar import monthrange
from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import signed_in, viewer
from .clock import now_ms, request_clock
from .currency import NoRates, asked_currency, daily_rates
from .periods import add_days
from .trades import query_text, trade_number

router = APIRouter()
CATEGORIES = ("subscriptions", "data", "hardware", "education", "office", "services", "taxes", "other")
REPEATS = {"once": 0, "weekly": 0, "monthly": 1, "quarterly": 3, "yearly": 12}  # months between two payments
EARLIEST, AHEAD, MOST = "2009-01-01", 366, 500  # the oldest first day, how many days ahead one can start, how many a customer can keep
LEFT_OUT = {"repeats": "once", "until": None, "note": None}


def a_day(text: Any) -> bool:
    if not isinstance(text, str) or not re.fullmatch(r"\d{4}-\d\d-\d\d", text, re.ASCII):
        return False
    try:
        return bool(date.fromisoformat(text))
    except ValueError:
        return False


def _words(most: int, least: int = 0):
    return lambda v: isinstance(v, str) and least <= len(v.strip()) <= most and "\0" not in v


def wrong_fields(body: Any, today: str) -> list[str]:
    """The fields that can't be saved as they are."""
    if not isinstance(body, dict) or body.keys() - {"name", "category", "amount", "from", *LEFT_OUT}:
        return [""]
    e = {**LEFT_OUT, **body}
    amount, first, until = e.get("amount"), e.get("from"), e["until"]
    starts = a_day(first) and EARLIEST <= first <= add_days(today, AHEAD)
    return [field for field, fine in {
        "name": _words(80, 1)(e.get("name")), "category": e.get("category") in CATEGORIES,
        "amount": isinstance(amount, (int, float)) and not isinstance(amount, bool) and math.isfinite(amount) and 0 < amount <= 1e9,
        "repeats": isinstance(e["repeats"], str) and e["repeats"] in REPEATS, "from": starts,
        "until": until is None or a_day(until) and (not starts or until >= first), "note": e["note"] is None or _words(300)(e["note"]),
    }.items() if not fine]


def row_of(body: dict[str, Any]) -> dict[str, Any]:
    """What to save, for an expense without wrong fields."""
    e = {**LEFT_OUT, **body}
    return {"name": e["name"].strip(), "category": e["category"], "amount": float(e["amount"]), "repeats": e["repeats"], "first_day": e["from"],
            "last_day": None if e["repeats"] == "once" else e["until"], "note": (e["note"] or "").strip() or None}


def paid_days(repeats: str, first: str, last: str | None, start: str, end: str) -> list[str]:
    """The days it is paid from `start` to `end`. One that began on the 31st is paid on the last day of a shorter month."""
    end = min(end, last or end)
    if repeats == "once":
        return [first] if start <= first <= end else []
    began, days, k = date.fromisoformat(first), [], 0
    if repeats == "weekly":
        k = max(0, (date.fromisoformat(start) - began).days + 6) // 7
    else:
        months, since = REPEATS[repeats], date.fromisoformat(start)
        k = max(0, ((since.year - began.year) * 12 + since.month - began.month) // months)
    while True:
        if repeats == "weekly":
            day = began + timedelta(weeks=k)
        else:
            year, month = divmod(began.year * 12 + began.month - 1 + k * REPEATS[repeats], 12)
            day = date(year, month + 1, min(began.day, monthrange(year, month + 1)[1]))
        if day.isoformat() > end:
            return days
        if day.isoformat() >= start:
            days.append(day.isoformat())
        k += 1


async def _all(request: Request, user: str) -> list[Any]:
    return await request.app.state.pool.fetch("select id, name, category, amount, repeats, first_day, last_day, note from expenses where user_id = $1 order by first_day desc, id desc", user)


@router.get("/api/expenses")
async def expenses(request: Request, user: str = Depends(viewer)) -> Response:
    """Every expense with what it came to so far; with `from` and `to`, also each payment in those days."""
    first, last, today, currency = query_text(request, "from"), query_text(request, "to"), request_clock(request).day(now_ms()), asked_currency(request)
    if (first or last) and not (a_day(first) and a_day(last) and first <= last):
        return answer(request, {"error": "Those dates can't be used."}, 400)
    rows = await _all(request, user)
    paid = {r["id"]: paid_days(r["repeats"], r["first_day"], r["last_day"], r["first_day"], today) for r in rows}
    try:
        rates = await daily_rates(currency, min([d for days in paid.values() for d in days], default=today), today)
    except NoRates:
        return answer(request, {"error": "Rates for this currency can't be read right now"}, 503)
    items = []
    for r in rows:
        ahead = paid_days(r["repeats"], r["first_day"], r["last_day"], add_days(today, 1), add_days(today, 2 * AHEAD))
        items.append({"id": r["id"], "name": r["name"], "category": r["category"], "amount": r["amount"], "repeats": r["repeats"], "from": r["first_day"], "until": r["last_day"], "note": r["note"],
                      # In the currency on screen: each time, and all payments up to today.
                      "each": r["amount"] * rates[today], "times": len(paid[r["id"]]), "total": sum(r["amount"] * rates[d] for d in paid[r["id"]]), "next": ahead[0] if ahead else None})
    return answer(request, {
        "today": today, "most": MOST, "items": items,
        "paid": [{"id": r["id"], "day": d, "amount": r["amount"] * rates[d]} for r in rows for d in paid[r["id"]] if first <= d <= last] if first and last else [],
    }, currency=currency)


@router.post("/api/expenses")
async def add_expenses(request: Request, user: str = Depends(signed_in)) -> Response:
    """One or many at once, all or none. `skipSame` leaves out those that are saved already, so a sheet can be read again after adding to it."""
    body, today = await asked_json(request, 400_000), request_clock(request).day(now_ms())
    asked = body.get("items") if isinstance(body, dict) else None
    if not isinstance(asked, list) or not 0 < len(asked) <= MOST:
        return answer(request, {"error": f"Send 1 to {MOST} expenses."}, 400)
    wrong = {i: fields for i, e in enumerate(asked) if (fields := wrong_fields(e, today))}
    if wrong:
        return answer(request, {"error": "Some fields are missing or not valid.", "lines": wrong}, 400)
    rows = [row_of(e) for e in asked]
    async with request.app.state.pool.acquire() as db, db.transaction():
        await db.execute("select pg_advisory_xact_lock(hashtext($1))", "expenses:" + user)
        saved = await db.fetch("select name, amount, repeats, first_day from expenses where user_id = $1", user)
        if body.get("skipSame") is True:
            same = lambda r: (r["name"].lower(), r["amount"], r["repeats"], r["first_day"])
            have = {same(r) for r in saved}
            rows = [r for r in rows if same(r) not in have]
        if len(saved) + len(rows) > MOST:
            return answer(request, {"error": f"{MOST} expenses at most.", "full": True}, 409)
        await db.executemany("insert into expenses (user_id, name, category, amount, repeats, first_day, last_day, note) values ($1, $2, $3, $4, $5, $6, $7, $8)", [(user, *r.values()) for r in rows])
    return answer(request, {"added": len(rows), "skipped": len(asked) - len(rows)}, 201)


@router.put("/api/expenses/{number}")
async def change_expense(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    body, today, expense = await asked_json(request), request_clock(request).day(now_ms()), trade_number(number)
    wrong = wrong_fields(body, today)
    if wrong:
        return answer(request, {"error": "Some fields are missing or not valid.", "fields": wrong}, 400)
    row = row_of(body)
    done = expense and await request.app.state.pool.fetchval(f"""update expenses set {", ".join(f"{k} = ${i + 3}" for i, k in enumerate(row))}, updated_at = now()
        where id = $1 and user_id = $2 returning id""", expense, user, *row.values())
    return answer(request, {"id": done}) if done else answer(request, {"error": "Expense not found"}, 404)


@router.delete("/api/expenses/{number}")
async def delete_expense(request: Request, number: str, user: str = Depends(signed_in)) -> Response:
    expense = trade_number(number)
    done = expense and await request.app.state.pool.fetchval("delete from expenses where id = $1 and user_id = $2 returning id", expense, user)
    return answer(request, {"id": done}) if done else answer(request, {"error": "Expense not found"}, 404)
