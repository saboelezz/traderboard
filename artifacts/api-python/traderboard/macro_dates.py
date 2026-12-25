"""Published dates of the US releases that move crypto markets.

Only official dates belong here; nothing is worked out or guessed. Add the next year when the agencies publish it
(usually in the second half of the year before).

Checked 16 December 2026 against:
  https://www.bls.gov/schedule/news_release/empsit.htm, cpi.htm and ppi.htm
  https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm (tentative dates)

The Federal Reserve and the Bureau of Economic Analysis also publish their calendars for programs to read. What those
say is added to this list, and wins over it (market.py asks for them twice a day).
"""
import re
from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

RELEASES = (
    ("US Non-Farm Payrolls", "high", "2026-12-04 2027-01-08 2027-02-05 2027-03-05 2027-04-02 2027-05-07 2027-06-04 2027-07-02 2027-08-06 2027-09-03 2027-10-08 2027-11-05 2027-12-03"),
    ("US CPI Release", "high", "2026-12-10 2027-01-13 2027-02-11 2027-03-10 2027-04-13 2027-05-12 2027-06-10 2027-07-14 2027-08-11 2027-09-14 2027-10-14 2027-11-10 2027-12-10"),
    ("US PPI Release", "medium", "2026-12-15 2027-01-14 2027-02-12 2027-03-12 2027-04-14 2027-05-13 2027-06-11 2027-07-15 2027-08-10 2027-09-10 2027-10-15 2027-11-12 2027-12-15"),
    # The second day of each meeting, when the decision is announced.
    ("FOMC Rate Decision", "high", "2027-01-27 2027-03-17 2027-04-28 2027-06-09 2027-07-28 2027-09-15 2027-11-17 2028-01-26"),
)


IMPACT = {event: impact for event, impact, _ in RELEASES} | {"US PCE Inflation": "high", "US GDP": "medium", "FOMC Minutes": "medium"}
Dates = dict[str, set[str]]  # the days of each event


def fed_dates(calendar: dict[str, Any]) -> Dates:
    """federalreserve.gov/json/calendar.json: {"title": "FOMC Meeting", "month": "2026-12", "days": "9"}, on its last day."""
    names, out = {"FOMC Meeting": "FOMC Rate Decision", "FOMC Minutes": "FOMC Minutes"}, defaultdict(set)
    for e in calendar["events"]:
        event, days = names.get(e.get("title", "")), re.findall(r"\d+", str(e.get("days", "")))
        if event and days and re.fullmatch(r"\d{4}-\d\d", e.get("month", "")):
            out[event].add(f"{e['month']}-{int(days[-1]):02}")
    return out


def bea_dates(calendar: dict[str, Any]) -> Dates:
    """apps.bea.gov/API/signup/release_dates.json: the moments of each release, in UTC."""
    names = {"Gross Domestic Product": "US GDP", "Personal Income and Outlays": "US PCE Inflation"}
    return {event: {datetime.fromisoformat(at).astimezone(ZoneInfo("America/New_York")).date().isoformat() for at in calendar[name]["release_dates"]} for name, event in names.items()}


def upcoming(today: date, days: int, *live: Dates | None) -> list[dict[str, str]]:
    """The releases from today (the date in New York) to `days` ahead, soonest first. `live`: what the agencies' own
    calendars say now. Where such a calendar gives an event a day, a listed one near it was moved; and between its first
    and last day only its own days count."""
    all_: Dates = {event: set(listed.split()) for event, _, listed in RELEASES}
    for calendar in live:
        for event, told in (calendar or {}).items():
            if told:
                near = [date.fromisoformat(day) for day in told]
                all_[event] = {day for day in all_.get(event, ()) if not min(told) <= day <= max(told) and all(abs((date.fromisoformat(day) - d).days) > 10 for d in near)} | told
    first, last = today.isoformat(), (today + timedelta(days)).isoformat()
    return sorted(({"date": day, "event": event, "impact": IMPACT[event]} for event, listed in all_.items() for day in listed if first <= day <= last), key=lambda e: (e["date"], e["event"]))
