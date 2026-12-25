"""How a coin's market price moved before each buy, for two habits (habits.py):

- chasing: buying after the coin already rose a lot in the day before (Barber & Odean 2008).
- lottery: buying a coin that had a huge one-day jump in the month before (Bali, Cakici & Whitelaw 2011).

Prices are exchanges' public hourly candles (prices.py). They only label the trader's own trades; nothing here is shown as
a chart or a signal. When a coin's prices can't be read, its trades are not judged for these two.
"""
import asyncio
import re
import time
from datetime import datetime, timezone
from typing import Any

from . import settings
from .clock import DAY_MS, from_ms, to_ms
from .prices import NoPrices, candles

HOUR = 3_600_000
LOOKBACK_DAYS = 30
MIN_DAYS = 20  # with fewer days of prices "biggest day" is not judged
STABLE = ("USDT", "USDC", "FDUSD", "BUSD", "TUSD", "DAI", "USD")
QUOTES = (*STABLE, "BTC", "ETH", "BNB")
Closes = dict[int, float]


def is_long(direction: str) -> bool:
    return bool(re.search("long|buy", direction, re.I))


def pair_of(symbol: str, asset: str) -> str | None:
    """The exchanges' pair of a trade: "BTC/USDT", "BTC-USDT-SWAP" and "BTCUSDT" are all BTCUSDT."""
    s = re.sub(r"(PERPETUAL|PERP|SWAP)$", "", re.sub(r"[-_/:.\s]", "", symbol.upper()))
    coin = asset.upper()
    quote = next((q for q in QUOTES if s.endswith(q) and len(s) > len(q)), None)
    base = coin if len(coin) > 1 and s != coin and s.startswith(coin) else s[:-len(quote)] if quote else s
    if not re.fullmatch("[A-Z0-9]{2,15}", base):
        base = re.sub("[^A-Z0-9]", "", coin)
    return None if not re.fullmatch("[A-Z0-9]{2,15}", base) or base in STABLE else base + "USDT"


def rise_before(closes: Closes, at: int) -> float | None:
    """The change over the 24 hours before, from the last hour that had closed."""
    hour = at // HOUR * HOUR - HOUR
    now, then = closes.get(hour), closes.get(hour - DAY_MS)
    return now / then - 1 if now is not None and then else None


def biggest_day_rise(closes: Closes, at: int) -> float | None:
    """The largest rise of one UTC day in the 30 days before the trade's day."""
    start = at // DAY_MS * DAY_MS
    rises = []
    for k in range(1, LOOKBACK_DAYS + 1):
        end, before = closes.get(start - (k - 1) * DAY_MS - HOUR), closes.get(start - k * DAY_MS - HOUR)
        if end is not None and before:
            rises.append(end / before - 1)
    return max(rises) if len(rises) >= MIN_DAYS else None


def _month_start(ms: int, plus: int = 0) -> int:
    d = from_ms(ms)
    months = d.year * 12 + d.month - 1 + plus
    return to_ms(datetime(months // 12, months % 12 + 1, 1, tzinfo=timezone.utc))


# Months that are over never change: they are kept here and in the database. The current month is read again after a while.
_cache: dict[tuple[str, int], tuple[Closes | None, float]] = {}


async def _month(turn: asyncio.Semaphore, pair: str, start: int) -> Closes | None:
    """One month of prices."""
    async with turn:
        now = time.time()
        try:
            found = await candles(pair, "1h", start, _month_start(start, 1) - 1)
            closes = {r[0]: r[4] for r in found.rows} or None
            until = float("inf") if _finished(start) and found.sure else now + 1800
        except NoPrices:
            closes, until = None, now + 300  # don't judge these trades now, and don't ask again for a few minutes
    if len(_cache) >= 4000:
        _cache.pop(next(iter(_cache)))
    _cache[(pair, start)] = (closes, until)
    return closes


def _finished(start: int) -> bool:
    return _month_start(start, 1) + HOUR <= time.time() * 1000


async def _stored(pool: Any, wanted: list[tuple[str, int]]) -> None:
    """Brings finished months from the database (table coin_months) to hand."""
    rows = await pool.fetch("select c.pair, c.month, c.closes from coin_months c join unnest($1::text[], $2::bigint[]) as w(pair, month) using (pair, month)",
                            [p for p, _ in wanted], [m for _, m in wanted])
    for r in rows:
        closes = {r["month"] + i * HOUR: c for i, c in enumerate(r["closes"]) if c is not None}
        _cache[(r["pair"], r["month"])] = (closes or None, float("inf"))


async def _store(pool: Any, months: list[tuple[str, int]]) -> None:
    rows = []
    for pair, start in months:
        closes, until = _cache.get((pair, start), (None, 0))
        if until == float("inf"):  # read in full, and it can't change any more
            rows.append((pair, start, [(closes or {}).get(h) for h in range(start, max(closes) + 1, HOUR)] if closes else []))
    if rows:
        await pool.executemany("insert into coin_months (pair, month, closes) values ($1, $2, $3) on conflict do nothing", rows)


async def add_moves(pool: Any, trades: list[dict[str, Any]]) -> None:
    """Adds rise_24h and biggest_day to each buy whose coin prices are known."""
    if settings.COIN_PRICES == "off":
        return
    buys, wanted = [], {}
    for t in trades:
        pair = pair_of(t["symbol"], t["asset"]) if t["long"] else None
        if not pair:
            continue
        buys.append((t, pair))
        month = _month_start(t["opened_ms"] - (LOOKBACK_DAYS + 1) * DAY_MS)
        while month <= t["opened_ms"]:
            wanted[(pair, month)] = None
            month = _month_start(month, 1)
    if not wanted:
        return
    turn = asyncio.Semaphore(16)
    def missing() -> list[tuple[str, int]]:
        return [k for k in wanted if k not in _cache or _cache[k][1] <= time.time()]

    if missing():
        await _stored(pool, missing())
    ask = missing()
    await asyncio.gather(*(_month(turn, pair, start) for pair, start in ask))
    await _store(pool, ask)
    closes_of: dict[str, Closes] = {}
    for key in wanted:
        closes = _cache.get(key, (None, 0))[0]
        if closes:
            closes_of.setdefault(key[0], {}).update(closes)
    for t, pair in buys:
        if pair in closes_of:
            t["rise_24h"] = rise_before(closes_of[pair], t["opened_ms"])
            t["biggest_day"] = biggest_day_rise(closes_of[pair], t["opened_ms"])
