"""Past prices from several places, so one that is down never leaves a page empty.

Candles come from the first exchange that has them: Binance, then Bybit, Bitstamp and Coinbase. Daily rates of ordinary
money come from Binance, then from the central banks' published rates (Frankfurter, and the European Central Bank itself);
money that Binance doesn't trade, such as the Kuwaiti dinar, only from the central banks.
Whoever answered is named beside the numbers. An exchange that forbids showing its prices (OKX) is not in this list."""
import re
import time
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, NamedTuple

import httpx

from . import settings
from .clock import DAY_MS, utc_day
from .web import web

MINUTE = 60_000
LENGTHS = {"1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30, "1h": 60, "2h": 120, "4h": 240, "6h": 360, "8h": 480, "12h": 720, "1d": 1440, "3d": 4320, "1w": 10080}  # in minutes
Row = tuple[int, float, float, float, float]  # when it starts, then open, high, low and close
DOWN_FOR = 60  # seconds a place that didn't answer is passed over


class NotListed(Exception):
    """This place doesn't have the coin, or not in this size of candle."""


class NoPrices(Exception):
    """No place that could have the prices answered."""


def rows_of(raw: list[Any], order: tuple[int, int, int, int, int], unit: int = 1) -> list[Row]:
    """Any place's candles as ours, oldest first. `order`: where the time, open, high, low and close stand in each."""
    at, *four = order
    return sorted((int(r[at]) * unit, *(float(r[i]) for i in four)) for r in raw)  # type: ignore[misc]


async def _binance(address: str, pair: str, name: str, start: int, end: int) -> list[Row]:
    reply = await web().get(address, timeout=6, params={"symbol": pair, "interval": name, "startTime": start, "endTime": end, "limit": 1000})
    if reply.status_code == 400:
        raise NotListed(pair)
    reply.raise_for_status()
    return rows_of(reply.json(), (0, 1, 2, 3, 4))


async def binance_spot(pair: str, name: str, start: int, end: int) -> list[Row]:
    return await _binance("https://api.binance.com/api/v3/klines", pair, name, start, end)


async def binance_futures(pair: str, name: str, start: int, end: int) -> list[Row]:
    return await _binance("https://fapi.binance.com/fapi/v1/klines", pair, name, start, end)


async def _bybit(kind: str, pair: str, name: str, start: int, end: int) -> list[Row]:
    size = {"1d": "D", "1w": "W"}.get(name, str(LENGTHS[name]))
    if name in ("8h", "3d"):
        raise NotListed(name)
    end = min(end, start + 999 * LENGTHS[name] * MINUTE)  # it leaves out the oldest ones when there are more
    reply = await web().get("https://api.bybit.com/v5/market/kline", timeout=6, params={"category": kind, "symbol": pair, "interval": size, "start": start, "end": end, "limit": 1000})
    reply.raise_for_status()
    body = reply.json()
    if body["retCode"] == 10001:
        raise NotListed(pair)
    if body["retCode"] != 0:
        raise ValueError(body["retMsg"])
    return rows_of(body["result"]["list"], (0, 1, 2, 3, 4))


async def bybit_spot(pair: str, name: str, start: int, end: int) -> list[Row]:
    return await _bybit("spot", pair, name, start, end)


async def bybit_futures(pair: str, name: str, start: int, end: int) -> list[Row]:
    return await _bybit("linear", pair, name, start, end)


def _dollar_coin(pair: str) -> str:
    """The coin of a pair that is priced in digital dollars; these two exchanges price it in dollars."""
    if not pair.endswith("USDT") or len(pair) <= 4:
        raise NotListed(pair)
    return pair[:-4]


async def bitstamp(pair: str, name: str, start: int, end: int) -> list[Row]:
    if name in ("8h", "1w"):
        raise NotListed(name)
    step = LENGTHS[name] * 60
    # It counts 1,000 candles back from the end when both ends are given, so the end asked for is never past those.
    last = min(end // 1000, start // 1000 + 999 * step)
    reply = await web().get(f"https://www.bitstamp.net/api/v2/ohlc/{_dollar_coin(pair).lower()}usd/", timeout=8, params={"step": step, "limit": 1000, "start": start // 1000, "end": last})
    if reply.status_code == 404:
        raise NotListed(pair)
    reply.raise_for_status()
    raw = [[c["timestamp"], c["open"], c["high"], c["low"], c["close"]] for c in reply.json()["data"]["ohlc"]]
    return [r for r in rows_of(raw, (0, 1, 2, 3, 4), 1000) if start <= r[0] <= end]


async def coinbase(pair: str, name: str, start: int, end: int) -> list[Row]:
    if name not in ("1m", "5m", "15m", "1h", "6h", "1d"):
        raise NotListed(name)
    step, out = LENGTHS[name] * 60, []
    at = start // 1000
    while at <= end // 1000 and len(out) < 1000:
        until = min(end // 1000, at + 299 * step)  # 300 candles at a time
        reply = await web().get(f"https://api.exchange.coinbase.com/products/{_dollar_coin(pair)}-USD/candles", timeout=8,
                                params={"granularity": step, "start": datetime.fromtimestamp(at, timezone.utc).isoformat(), "end": datetime.fromtimestamp(until, timezone.utc).isoformat()})
        if reply.status_code == 404:
            raise NotListed(pair)
        reply.raise_for_status()
        out += rows_of(reply.json(), (0, 3, 2, 1, 4), 1000)
        at = until + step
    return out


Place = tuple[str, Callable[[str, str, int, int], Awaitable[list[Row]]]]
SPOT: tuple[Place, ...] = (("Binance", binance_spot), ("Bybit", bybit_spot), ("Bitstamp", bitstamp), ("Coinbase", coinbase))
FUTURES: tuple[Place, ...] = (("Binance", binance_futures), ("Bybit", bybit_futures))
_down: dict[Any, float] = {}


class Candles(NamedTuple):
    rows: list[Row]
    place: str | None  # who gave them; none when nobody lists the coin
    sure: bool = True  # everyone that could have older ones answered


async def candles(pair: str, name: str, start: int, end: int, futures: bool = False) -> Candles:
    """Up to 1,000 candles from the first place that has the start of this time. When only later ones exist, because the
    coin was listed later, those that go back furthest are given."""
    if settings.COIN_PRICES == "off":
        raise NoPrices("prices are switched off")
    step, best, silent = LENGTHS[name] * MINUTE, Candles([], None), False
    # The trade's own kind of market first; each lists some coins the other does not.
    for place, read in (*FUTURES, *SPOT) if futures else (*SPOT, *FUTURES):
        if _down.get(read, 0) > time.time():
            silent = True
            continue
        try:
            rows = await read(pair, name, start, end)
        except NotListed:
            continue
        except (httpx.HTTPError, ValueError, LookupError, TypeError):
            _down[read] = time.time() + DOWN_FOR
            silent = True
            continue
        if rows and rows[0][0] <= start + 2 * step:
            return Candles(rows, place)
        if rows and (not best.rows or rows[0][0] < best.rows[0][0]):
            best = Candles(rows, place)
    if silent and not best.rows:
        raise NoPrices(pair)
    return best._replace(sure=not silent)


async def daily_closes(pair: str, start: int, end: int) -> dict[str, float]:
    """The closing price of each UTC day; empty when nobody lists the pair."""
    out: dict[str, float] = {}
    while start <= end:
        try:
            rows = (await candles(pair, "1d", start, end)).rows
        except NoPrices:
            if not out:
                raise
            break
        if not rows or rows[-1][0] < start:
            break
        out |= {utc_day(r[0]): r[4] for r in rows}
        start = rows[-1][0] + DAY_MS
    return out


# ---- Ordinary money ----

async def _frankfurter(code: str, first: str, last: str) -> dict[str, float]:
    reply = await web().get("https://api.frankfurter.dev/v2/rates", timeout=10, params={"base": "USD", "quotes": code, "from": first, "to": last})
    reply.raise_for_status()
    out = {one["date"]: float(one["rate"]) for one in reply.json() if one["quote"] == code}
    if not out:
        raise ValueError("no days in the reply")
    return out


async def _central_bank(code: str, first: str, last: str) -> dict[str, float]:
    """The European Central Bank's own file: units per euro of each working day, the last 90 days or everything since 1999."""
    recent = time.time() * 1000 - 80 * DAY_MS
    file = "eurofxref-hist-90d.xml" if first > utc_day(int(recent)) else "eurofxref-hist.xml"
    reply = await web().get(f"https://www.ecb.europa.eu/stats/eurofxref/{file}", timeout=20)
    reply.raise_for_status()
    return euro_file(reply.text, code, first, last)


def euro_file(text: str, code: str, first: str, last: str) -> dict[str, float]:
    out = {}
    for part in re.split(r"<Cube time=[\"']", text)[1:]:
        day = part[:10]
        if first <= day <= last:
            per_euro = {c: float(r) for c, r in re.findall(r"currency=[\"'](\w+)[\"'] rate=[\"']([\d.]+)", part)} | {"EUR": 1.0}
            if code in per_euro and "USD" in per_euro:
                out[day] = per_euro[code] / per_euro["USD"]
    if not out:
        raise ValueError("no days in the file")
    return out


async def money_per_dollar(code: str, pair: str | None, dollars_per_unit: bool, start: int, end: int) -> dict[str, float]:
    """Units of a country's money per dollar, by day. Central banks publish no rate on weekends and holidays; they also
    fill the years before an exchange had the pair."""
    found: dict[str, float] = {}
    if pair:
        try:
            found = {day: 1 / price if dollars_per_unit else price for day, price in (await daily_closes(pair, start, end)).items()}
        except NoPrices:
            pass
    if found and min(found) <= utc_day(start + 10 * DAY_MS):
        return found
    for read in (_frankfurter, _central_bank):
        try:
            return await read(code, utc_day(start), utc_day(end)) | found
        except (httpx.HTTPError, ValueError, LookupError, TypeError):
            continue
    if not found:
        raise NoPrices(code)
    return found
