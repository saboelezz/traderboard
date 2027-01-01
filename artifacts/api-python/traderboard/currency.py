"""Money in the customer's display currency.

The site keeps the choice in the "tb_cur" cookie. Finished trades are converted at the rate of the day they
closed (UTC), as accounting does (IAS 21); open trades at the day they opened. Sizes stay in coins.
Some are pegged to the dollar; the others come from exchanges' public daily candles or central banks (prices.py).
The site's own list, with names and signs, is lib/currencies.ts; a test keeps the two the same.
"""
import time
from datetime import date
from typing import Any

from fastapi import Request

from . import settings
from .clock import DAY_MS, EPOCH, utc_day
from .prices import NoPrices, daily_closes, money_per_dollar

PEGS = {"USD": 1.0, "SAR": 3.75, "AED": 3.6725, "QAR": 3.64, "BHD": 0.376, "OMR": 0.3845, "JOD": 0.709}
# Currency: the exchanges' pair, and whether its price is dollars per unit (True) or units per dollar (False).
PAIRS = {"EUR": ("EURUSDT", True), "TRY": ("USDTTRY", False), "BRL": ("USDTBRL", False),
         "BTC": ("BTCUSDT", True), "ETH": ("ETHUSDT", True), "BNB": ("BNBUSDT", True), "SOL": ("SOLUSDT", True),
         "XAU": ("PAXGUSDT", True), "GAU": ("PAXGUSDT", True)}  # gold by the troy ounce and by the gram
SMALLER = {"GAU": 31.1034768}  # units in one of what the pair prices: grams in a troy ounce
COUNTRIES = ("EUR", "TRY", "BRL")  # central banks publish rates for these too
# Only central banks have these.
PUBLISHED = ("KWD", "EGP", "IQD", "MAD", "TND", "DZD", "GBP", "CHF", "CAD", "AUD", "JPY", "CNY", "INR", "PKR", "IDR", "MYR", "SGD", "KRW", "RUB", "KZT", "AZN", "SEK", "MXN", "ZAR")
CODES = (*PEGS, *PAIRS, *PUBLISHED)
MONEY = ("realized_pnl", "fees", "entry_price", "exit_price", "margin_used", "strike_price", "funding")
FINER = {**dict.fromkeys(("KWD", "BHD", "OMR", "JOD", "TND"), 3), **dict.fromkeys(("BTC", "ETH", "BNB", "SOL", "XAU", "GAU"), 8)}

_cache: dict[str, tuple[float, int, int, dict[str, float]]] = {}  # by pair: when read, first and last day asked, and units per dollar of each day


class NoRates(Exception):
    """The rates of a currency can't be read right now."""


def chosen_currency(request: Request) -> str:
    code = request.cookies.get("tb_cur", "")
    return code if code in CODES else "USD"


def asked_currency(request: Request) -> str:
    # Nothing is ever written back converted.
    dollars = request.method != "GET" or request.headers.get("x-dollars") == "1" or request.url.path.startswith("/api/exchange")
    return "USD" if dollars else chosen_currency(request)


def places(code: str) -> int:
    """The decimals an amount in an answer is rounded to. With two, most results in Bitcoin or gold would come out as 0."""
    return FINER.get(code, 2)


def day_ms(day: str) -> int:
    return (date.fromisoformat(day) - EPOCH).days * DAY_MS


async def daily_rates(code: str, first: str, last: str) -> dict[str, float]:
    """Units of a currency per dollar for every day. A day without a price takes the nearest earlier one."""
    start, end = day_ms(first), day_ms(last)
    days = [utc_day(d) for d in range(start, end + 1, DAY_MS)]
    if code in PEGS:
        return dict.fromkeys(days, PEGS[code])
    pair, dollars_per_unit = PAIRS.get(code, (code, False))
    want = start - 7 * DAY_MS  # an earlier price for the first day to lean on
    hit = _cache.get(pair)
    if not hit or time.time() - hit[0] > 3600 or hit[1] > want or hit[2] < end:
        if settings.COIN_PRICES == "off":
            raise NoRates("prices are switched off")
        until = min(end, int(time.time() * 1000))
        try:
            read = await money_per_dollar(code, pair if code in PAIRS else None, dollars_per_unit, want, until) if code in COUNTRIES or code in PUBLISHED else {day: 1 / price for day, price in (await daily_closes(pair, want, until)).items()}
        except NoPrices as err:
            raise NoRates(pair) from err
        hit = (time.time(), want, end, read)
        _cache[pair] = hit
    known = sorted(hit[3].items())
    if not known:
        raise NoRates(pair)
    out, i, units = {}, 0, known[0][1]
    for d in days:
        while i < len(known) and known[i][0] <= d:
            units = known[i][1]
            i += 1
        out[d] = units * SMALLER.get(code, 1)
    return out


async def convert(trades: list[dict[str, Any]], code: str) -> str:
    """Converts trades in place and returns the currency they are in now: dollars when rates can't be read.
    `usd_net` keeps a trade's result in dollars, so it can also be shown in what it was settled in; `usd_rate` is what a dollar was worth."""
    if code == "USD" or not trades:
        return code
    day_of = [utc_day(t["closed_ms"] if t["closed_ms"] is not None else t["opened_ms"]) for t in trades]
    try:
        rates = await daily_rates(code, min(day_of), max(day_of))
    except NoRates:
        return "USD"
    for t, d in zip(trades, day_of):
        if t["realized_pnl"] is not None:
            t["usd_net"] = t["realized_pnl"] - t["fees"]
        t["usd_rate"] = rates[d]
        for field in MONEY:
            if t.get(field) is not None:
                t[field] *= rates[d]
    return code
