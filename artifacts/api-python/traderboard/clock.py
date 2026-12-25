"""Days and hours in the customer's own time zone.

The site stores the browser's zone in the "tb_tz" cookie, so every request carries it. Trades are stored as
exact moments (milliseconds here); only grouping and date ranges depend on the zone.
"""
import re
import time
from datetime import date, datetime, timedelta, timezone
from urllib.parse import unquote
from zoneinfo import ZoneInfo

from fastapi import Request

from .periods import valid_day

DAY_MS = 86_400_000
EPOCH = date(1970, 1, 1)
UTC_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


def to_ms(moment: datetime) -> int:
    """Milliseconds since 1970, cut off like the site does."""
    return (moment - UTC_EPOCH) // timedelta(milliseconds=1)


def now_ms() -> int:
    return int(time.time() * 1000)


def from_ms(ms: int) -> datetime:
    return UTC_EPOCH + timedelta(milliseconds=ms)


def parse_ms(text: str) -> int:
    """A day or a moment as text; without a zone it is UTC."""
    moment = datetime.fromisoformat(text)
    return to_ms(moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc))


def iso(ms: int) -> str:
    return from_ms(ms).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def utc_day(ms: int) -> str:
    return (EPOCH + timedelta(days=ms // DAY_MS)).isoformat()


class Clock:
    def __init__(self, zone: str = "UTC") -> None:
        self.zone = zone
        self.info = ZoneInfo(zone)

    def _local(self, ms: int) -> datetime:
        return from_ms(ms).astimezone(self.info)

    def day(self, ms: int) -> str:
        return self._local(ms).date().isoformat()

    def hour(self, ms: int) -> int:
        return self._local(ms).hour

    def minute(self, ms: int) -> int:
        """Minutes since midnight."""
        local = self._local(ms)
        return 60 * local.hour + local.minute

    def weekday(self, ms: int) -> int:
        """0 is Sunday."""
        return self._local(ms).isoweekday() % 7

    def start_of_day(self, day: str, plus: int = 0) -> datetime:
        """First moment of a day."""
        d = date.fromisoformat(day) + timedelta(days=plus)
        return datetime(d.year, d.month, d.day, tzinfo=self.info).astimezone(timezone.utc)

    def end_of_day(self, day: str) -> datetime:
        """First moment after a day. Use with "less than", so midnight belongs to one day only."""
        return self.start_of_day(day, 1)


def request_range(request: Request, clock: Clock) -> tuple[datetime | None, datetime | None] | None:
    """?from=&to= as moments, the end not included. Either may be missing. None when a date is malformed."""
    first, last = (request.query_params.get(k, "") for k in ("from", "to"))
    if (first and not valid_day(first)) or (last and not valid_day(last)):
        return None
    return clock.start_of_day(first) if first else None, clock.end_of_day(last) if last else None


def asked_period(request: Request, clock: Clock) -> tuple[datetime | None, datetime | None] | None:
    """?from=&to=, or else ?period=: the last week, month, quarter or year, or all."""
    span = request_range(request, clock)
    if span is None or span[0]:
        return span
    period = request.query_params.get("period")
    days = {"week": 7, "quarter": 90, "year": 365}.get(period, 30)
    return None if period == "all" else from_ms(now_ms() - days * DAY_MS), span[1]


def request_clock(request: Request) -> Clock:
    zone = unquote(request.cookies.get("tb_tz", ""))
    if not re.fullmatch(r"[A-Za-z0-9_+\-/]{1,64}", zone):
        return Clock()
    try:
        return Clock(zone)
    except (ValueError, OSError, KeyError):
        return Clock()
