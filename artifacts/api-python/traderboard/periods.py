"""Which days a page is about.

- The dashboard's cards: "month", "month-3" (three months ago), "custom:2026-01-01:2026-03-31", each with the
  period it is compared with.
- The columns of a statement: weeks, months, quarters or years, over the last few of them, chosen dates, or everything.
"""
import re
from datetime import date, timedelta
from typing import Any, Callable, NamedTuple

LONGEST_DAYS = 10 * 366
DEFAULT_TILES = ("today", "yesterday", "last7", "month", "lastMonth")


def valid_day(text: str) -> bool:
    if not re.fullmatch(r"(19|2\d)\d\d-\d\d-\d\d", text, re.ASCII):
        return False
    try:
        date.fromisoformat(text)
        return True
    except ValueError:
        return False


def add_days(day: str, n: int) -> str:
    return (date.fromisoformat(day) + timedelta(days=n)).isoformat()


def days_between(first: str, last: str) -> int:
    return (date.fromisoformat(last) - date.fromisoformat(first)).days


def week_start(day: str, back: int = 0) -> str:
    """Weeks start on Sunday."""
    return add_days(day, -(date.fromisoformat(day).isoweekday() % 7) - back * 7)


def month_start(day: str, back: int = 0) -> str:
    months = int(day[:4]) * 12 + int(day[5:7]) - 1 - back
    return date(months // 12, months % 12 + 1, 1).isoformat()


def quarter_start(day: str, back: int = 0) -> str:
    return month_start(day, (int(day[5:7]) - 1) % 3 + back * 3)


def year_start(day: str, back: int = 0) -> str:
    return f"{int(day[:4]) - back}-01-01"


START: dict[str, Callable[..., str]] = {"week": week_start, "month": month_start, "quarter": quarter_start, "year": year_start}
STEPS = tuple(START)


# ---- The dashboard's cards ----

def tile_range(name: str, today: str) -> dict[str, Any] | None:
    """The days of a card and of the period before it, or None when it is not one we know.

    A finished period is compared with the one of the same kind before it. One still running (`partial`) with
    the same number of days of the one before, so half a month is not set against a whole one."""
    whole = re.fullmatch(r"(week|month|quarter)-([2-9]|1[0-2])", name)
    own = re.fullmatch(r"custom:([\d-]{10}):([\d-]{10})", name, re.ASCII)
    latest = {"today": (0, 0), "yesterday": (1, 1), "last7": (6, 0), "last30": (29, 0), "last90": (89, 0), "last365": (364, 0)}.get(name)
    last_one = {"lastWeek": "week", "lastMonth": "month", "lastQuarter": "quarter", "lastYear": "year"}.get(name)
    key = name
    if latest or own:
        if own:
            key, first, last = "custom", own[1], own[2]
            if not (valid_day(first) and valid_day(last)) or first > last or days_between(first, last) > LONGEST_DAYS:
                return None
        else:
            first, last = add_days(today, -latest[0]), add_days(today, -latest[1])
        before = add_days(first, -days_between(first, last) - 1), add_days(first, -1)
    elif name in START:
        first, last, start = START[name](today), today, START[name](today, 1)
        before = start, min(add_days(start, days_between(first, today)), add_days(first, -1))
    elif whole or last_one:
        start, n = START[last_one or whole[1]], 1 if last_one else int(whole[2])
        key = name if last_one else f"{whole[1]}Ago"
        first, last = start(today, n), add_days(start(today, n - 1), -1)
        before = start(today, n + 1), add_days(first, -1)
    else:
        return None
    return {"id": name, "key": key, "from": first, "to": last, "prevFrom": before[0], "prevTo": before[1], "partial": name in START}


def against_last_year(tile: dict[str, Any]) -> dict[str, Any]:
    """The same card against the same dates a year earlier (29 February against the 28th)."""
    def back(day: str) -> str:
        earlier = f"{int(day[:4]) - 1}{day[4:]}"
        return earlier if valid_day(earlier) else f"{earlier[:8]}28"
    return {**tile, "prevFrom": back(tile["from"]), "prevTo": back(tile["to"])}


# ---- The columns of a statement ----

MAX_COLUMNS = 60  # more can't be read, so a longer span moves up to a larger step
DAYS = {"week": 7, "month": 30.4, "quarter": 91, "year": 365}


class Span(NamedTuple):
    by: str
    steps: list[str]  # the steps this span is short enough for
    first: str
    last: str
    columns: list[dict[str, Any]]


def columns_of(first: str, last: str, by: str, today: str) -> list[dict[str, Any]]:
    """The columns from one day to another, oldest first. `month` names each: "2026-12" for a month, its first
    day for the others. `cut` marks one that the chosen dates start or end part-way through; `partial` one still running."""
    out, start = [], START[by](first)
    while start <= last:
        following = START[by](start, -1)
        end = add_days(following, -1)
        a, b = max(start, first), min(end, last)
        partial = end > today and b == today
        column = {"month": start[:7] if by == "month" else start, "from": a, "to": b, "partial": partial}
        if a != start or (b != end and not partial):
            column["cut"] = True
        out.append(column)
        start = following
    return out


def asked_span(by: str, count: str, first: str, last: str, today: str, oldest: str | None) -> Span | None:
    """What a page asked for, or None when its dates make no sense. `count` is how many steps, this one
    included, or "all" to start at `oldest`, the day of the first trade. Chosen dates go before it."""
    wanted = by if by in START else "month"
    if first or last:
        if not (valid_day(first) and valid_day(last)) or first > last or first > today:
            return None
        last = min(last, today)
    else:
        last = today
        if count == "all":
            first = START[wanted](min(oldest or today, today))
        else:
            n = int(count) if re.fullmatch(r"\d{1,6}", count, re.ASCII) else 0
            first = START[wanted](today, min(n or 6, MAX_COLUMNS) - 1)

    def fits(step: str) -> bool:
        return days_between(first, last) / DAYS[step] <= MAX_COLUMNS + 1 and len(columns_of(first, last, step, last)) <= MAX_COLUMNS

    steps = [s for s in STEPS if fits(s)]
    larger = STEPS[STEPS.index(wanted):]
    chosen = next((s for s in larger if s in steps), "year")
    if count == "all":  # a whole first period, also after moving up to a larger step
        first = START[chosen](first)
    return Span(chosen, steps, first, last, columns_of(first, last, chosen, today)[-MAX_COLUMNS:])
