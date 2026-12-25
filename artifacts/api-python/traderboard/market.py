"""The Market Fundamentals page: how big the crypto market is, where its money sits and moves, how people feel about it, and
how the customer traded in it. It describes what happened; nothing here says buy or sell.

Sizes and prices come from CoinMarketCap when the site has a key for it, else from CoinGecko, read once for everybody. When
the first doesn't answer, the next takes over (`sources`); while it does, the others are read now and then to compare. All
let a paid site show their numbers when they are named, CoinGecko only with its paid plan (LAUNCH.md). The mood is Alternative.me's Fear & Greed Index, with
CoinyBubble's beside it. Bitcoin's days come from prices.py and the big dates from macro_dates.py."""
import asyncio
import json
import logging
import re
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable, Iterable, NamedTuple
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from . import settings
from .answers import answer
from .auth import viewer
from .clock import now_ms, request_clock, request_range, utc_day
from .currency import NoRates, asked_currency, daily_rates
from .macro_dates import bea_dates, fed_dates, upcoming
from .money import add, split
from .periods import add_days
from .trades import Trade, load_trades, plain, query_text
from .web import web

router = APIRouter()
log = logging.getLogger("traderboard")
FRESH, LATE, CHECK, DAY = 60, 120, 5 * 60, 24 * 3600  # seconds: read again after, no longer "now" when a reading is this much overdue, compared again after
LIVE, SLOW = 20, 200  # seconds between two readings of CoinMarketCap: with credits to spare, and to be sure they last
SPANS = {"day": "24h", "week": "7d", "month": "30d"}
# On these lists, but no coins: funds, gold, shares and loans kept on a blockchain, and second copies of a coin.
NOT_A_COIN = re.compile(r"\b(wrapped|staked|restaked|bridged|iou|fund|t-bills?|treasury|yield|gold|heloc|sstn|ssl|sstl|xstock|bstocks?|usyc|reinsurance|securitize|vault|warrants)\b|tokenized", re.I)
RETRY = 60  # seconds before a source that failed is asked again, at the longest
BIG = 10  # "smaller coins" are all but the ten biggest
TREND = 0.03  # Bitcoin's week counts as rising or falling from 3% on
YOUR_DAYS, YOUR_COINS = 90, 15


class Coin(NamedTuple):
    id: str
    symbol: str
    name: str
    rank: int
    price: float
    size: float
    change: dict[str, float | None]  # of the price
    was: dict[str, float | None]  # its size a day, a week and a month ago
    week: list[float]  # its size every four hours of the last seven days; empty when the source doesn't give it


def coin_of(r: dict[str, Any]) -> Coin | None:
    price, size = r.get("current_price"), r.get("market_cap")
    if not price or not size or NOT_A_COIN.search(r["name"]):
        return None
    change = {span: None if (p := r.get(f"price_change_percentage_{name}_in_currency")) is None else p / 100 for span, name in SPANS.items()}
    was = {span: None if c is None or c <= -1 else size / (1 + c) for span, c in change.items()}
    grown = r.get("market_cap_change_24h")
    if grown is not None and size > grown:  # also counts the coins made or taken away since
        was["day"] = size - grown
    line = [p for p in (r.get("sparkline_in_7d") or {}).get("price", []) if p]
    week = [size * p / price for p in line[::-1][::4][:42][::-1]] if len(line) >= 160 else [size] * 42
    return Coin(r["id"], r["symbol"].upper(), r["name"], r.get("market_cap_rank") or 0, price, size, change, was, [*week, size])


def simple_coin(key: str, symbol: str, name: str, rank: int, price: Any, size: Any, day: Any, week: Any, month: Any = None) -> Coin | None:
    """A coin of a source that gives only its price, its size and its changes in percent."""
    if not price or not size or not float(price) or not float(size) or NOT_A_COIN.search(name):
        return None
    change = {span: None if v is None else float(v) / 100 for span, v in (("day", day), ("week", week), ("month", month))}
    return Coin(key, symbol.upper(), name, rank, float(price), float(size), change, {span: float(size) / (1 + c) if c is not None and c > -1 else None for span, c in change.items()}, [])


def refreshed(coins: list[Coin], newer: list[Coin]) -> list[Coin]:
    """The last full list at another source's newer prices, so the market keeps its coins and the numbers don't jump."""
    by_id, by_symbol = {c.id: c for c in newer}, {c.symbol: c for c in reversed(newer)}
    out = []
    for c in coins:
        now = by_id.get(c.id) or by_symbol.get(c.symbol)
        if now is None or not 0.5 < now.price / c.price < 2:  # another coin with the same letters
            out.append(c)
            continue
        size = c.size * now.price / c.price
        known = {span: v for span, v in now.change.items() if v is not None and v > -1}
        month = None if c.change["month"] is None else (1 + c.change["month"]) * now.price / c.price - 1
        out.append(c._replace(price=now.price, size=size, change={**c.change, "month": month, **known}, was={**c.was, **{span: size / (1 + v) for span, v in known.items()}}, week=[*c.week[:-1], size]))
    return sorted(out, key=lambda c: -c.size)


def is_dollar(c: Coin) -> bool:
    return 0.97 < c.price < 1.03 and bool(re.search(r"usd|dollar|\bdai\b|\bgho\b|frax|stable|\busat\b|\busx\b", f"{c.symbol} {c.name}", re.I))


def grown(coins: Iterable[Coin], span: str) -> float | None:
    known = [(c.size, was) for c in coins if (was := c.was[span])]
    return sum(now for now, _ in known) / sum(was for _, was in known) - 1 if known else None


def market_of(coins: list[Coin]) -> dict[str, Any]:
    """The whole market and its parts: what each is worth, its share, and how both changed. A week and a month ago go by
    prices: coins made or taken away since are not counted. `coins` come biggest first."""
    total, big = sum(c.size for c in coins), coins[:BIG]
    one = {key: [c for c in coins if c.id == key] for key in ("bitcoin", "ethereum")}
    dollars = [c for c in coins if is_dollar(c)]
    whole = {span: grown(coins, span) for span in SPANS}

    def left(out: list[Coin]) -> list[Coin]:
        gone = {c.id for c in out}
        return [c for c in coins if c.id not in gone]

    def part(inside: list[Coin]) -> dict[str, Any]:
        size, change = sum(c.size for c in inside), {span: grown(inside, span) for span in SPANS}
        # Its share now, less the share it had then.
        moved = {span: None if change[span] is None or whole[span] is None else (size - size / (1 + change[span]) * (1 + whole[span])) / total for span in SPANS}
        return {"size": round(size), "share": size / total, "change": change, "shareChange": moved, "week": [round(sum(at)) for at in zip(*(c.week for c in inside))]}

    both = one["bitcoin"] + one["ethereum"]
    others = [c for c in big if c not in both and c not in dollars]
    return {
        "groups": {"all": part(coins), "btc": part(one["bitcoin"]), "alt": part(left(one["bitcoin"])), "alt3": part(left(both)), "small": part(left(big))},
        # These add up to the whole market.
        "parts": {"btc": part(one["bitcoin"]), "eth": part(one["ethereum"]), "big": part(others), "dollars": part(dollars), "small": part(left(both + others + dollars))},
        "bigNames": [c.symbol for c in others],
    }


# ---- Reading the sources, once for everybody ----

_kept: dict[str, tuple[float, Any]] = {}
_asking: dict[str, asyncio.Task[Any]] = {}
_later: dict[str, float] = {}  # a source that failed is asked again from this moment on


async def shared(name: str, fresh: float, read: Callable[[], Awaitable[Any]]) -> Any:
    """What `read` gives, kept for `fresh` seconds. When a source fails, its last answer of the past day still stands."""
    had = _kept.get(name)
    if had and time.time() - had[0] < fresh:
        return had[1]
    stands = had[1] if had and time.time() - had[0] < DAY else None
    if time.time() < _later.get(name, 0):
        return stands

    async def ask() -> Any:
        found = await read()
        _kept[name] = (time.time(), found)
        return found

    task = _asking.get(name)
    if task is None:
        task = _asking[name] = asyncio.create_task(ask())
        task.add_done_callback(lambda _: _asking.pop(name, None))
    try:
        return await asyncio.shield(task)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        _later[name] = time.time() + min(fresh, RETRY)
        return stands


def age(name: str) -> float:
    """Seconds since this source last answered."""
    return time.time() - _kept[name][0] if name in _kept else float("inf")


async def _json(address: str, headers: dict[str, str] | None = None, **asked: Any) -> Any:
    reply = await web().get(address, params=asked, headers=headers, timeout=12)
    reply.raise_for_status()
    return reply.json()


def whole(found: Iterable[Coin | None]) -> list[Coin]:
    coins = sorted((c for c in found if c), key=lambda c: -c.size)
    if not {"bitcoin", "ethereum"} <= {c.id for c in coins}:
        raise ValueError("Bitcoin or Ethereum is missing")
    return coins


async def _coingecko() -> list[Coin]:
    # The paid plan has its own address (LAUNCH.md).
    host, headers = ("pro-api", {"x-cg-pro-api-key": settings.COINGECKO_KEY}) if settings.COINGECKO_KEY else ("api", None)
    rows = await _json(f"https://{host}.coingecko.com/api/v3/coins/markets", headers, vs_currency="usd", order="market_cap_desc", per_page=250, page=1, sparkline="true", price_change_percentage="24h,7d,30d")
    return whole(coin_of(r) for r in rows)


_refused = ""  # a key that CoinMarketCap didn't accept


def market_key() -> str:
    """The owner's CoinMarketCap key, or nothing when there is none that works."""
    text = settings.COINMARKETCAP_KEY
    if not text and settings.COINMARKETCAP_KEY_FILE:
        try:
            with open(settings.COINMARKETCAP_KEY_FILE, encoding="utf-8", errors="ignore") as file:
                text = file.read()
        except OSError:
            pass
    found = re.search(r"\b[0-9A-Za-z-]{30,}\b", text)
    return found[0] if found and found[0] != _refused else ""


async def _cmc(path: str, key: str, **asked: Any) -> list[dict[str, Any]]:
    return (await _json(f"https://pro-api.coinmarketcap.com/{path}", {"X-CMC_PRO_API_KEY": key}, convert="USD", **asked))["data"]


def in_dollars(r: dict[str, Any]) -> dict[str, Any]:
    q = r["quote"]  # a list in the newer answers, by currency in the older ones
    return q["USD"] if isinstance(q, dict) else next(x for x in q if x["symbol"] == "USD")


_closed: dict[str, dict[int, float]] = {}  # what each coin cost at the end of each of the last seven days


async def _closes(key: str) -> list[dict[int, float]]:
    today = utc_day(now_ms() - 45 * 60_000)  # a day is ready half an hour after it ended
    days = [add_days(today, -n) for n in range(7, 0, -1)]
    for day in _closed.keys() - set(days):
        del _closed[day]

    async def read(day: str) -> None:
        rows = await _cmc("v1/cryptocurrency/listings/historical", key, date=day, limit=300, aux="cmc_rank")
        _closed[day] = {r["id"]: price for r in rows if (price := in_dollars(r).get("price"))}

    await asyncio.gather(*(read(day) for day in days if day not in _closed))
    return [_closed[day] for day in days]


def cmc_coin(r: dict[str, Any], closes: list[dict[int, float]]) -> Coin | None:
    q = in_dollars(r)
    c = None if "tokenized-assets" in (r.get("tags") or ()) else simple_coin(r["slug"], r["symbol"], r["name"], r.get("cmc_rank") or 0, q.get("price"), q.get("market_cap"), *(q.get(f"percent_change_{name}") for name in SPANS.values()))
    return c and c._replace(week=[*(c.size * day.get(r["id"], c.price) / c.price for day in closes), c.size] if closes else [])


def spare(left: float, until: datetime, now: datetime) -> float:
    """The credits that remain when from now on the prices are read slowly, day and night, until new ones come."""
    return left - (until - now).total_seconds() / SLOW


def pace_of(usage: dict[str, Any] | None, now: datetime) -> int:
    """How often CoinMarketCap may be asked. One reading costs a credit, and the free plan has 15,000 a month. Nothing is read
    while nobody looks, which saves credits; those saved are spent on reading live."""
    if not usage:
        return SLOW
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    ends = {"current_month": (midnight.replace(day=1) + timedelta(days=32)).replace(day=1), "current_day": midnight + timedelta(days=1)}
    known = [spare(left, until, now) for name, until in ends.items() if (left := (usage.get(name) or {}).get("credits_left")) is not None]
    least = min(known, default=0)
    return LIVE if least > 100 else FRESH if least > 0 else SLOW


async def _pace() -> int:
    async def usage() -> dict[str, Any]:  # costs no credits
        return (await _json("https://pro-api.coinmarketcap.com/v1/key/info", {"X-CMC_PRO_API_KEY": market_key()}))["data"]["usage"]
    return pace_of(await shared("CoinMarketCap credits", CHECK, usage), datetime.now(timezone.utc))


async def _coinmarketcap() -> list[Coin]:
    global _refused
    key = market_key()
    try:
        rows = await _cmc("v3/cryptocurrency/listings/latest", key, limit=250, aux="cmc_rank,tags")
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 401:
            _refused = key
            log.warning("CoinMarketCap didn't accept its key, so the prices come from CoinGecko")
        raise
    closes = await shared("CoinMarketCap days", 3600, lambda: _closes(key)) or []
    return whole(cmc_coin(r, closes) for r in rows)


async def _coinlore() -> list[Coin]:
    pages = [await _json("https://api.coinlore.net/api/tickers/", start=start, limit=100) for start in (0, 100)]
    return whole(simple_coin(r["nameid"], r["symbol"], r["name"], int(r["rank"]), r["price_usd"], r["market_cap_usd"], r["percent_change_24h"], r["percent_change_7d"]) for p in pages for r in p["data"])


async def _alternative() -> list[Coin]:
    rows = (await _json("https://api.alternative.me/v2/ticker/", limit=100, structure="array"))["data"]
    return whole(simple_coin(r["website_slug"], r["symbol"], r["name"], r["rank"], (q := r["quotes"]["USD"])["price"], q["market_cap"], q.get("percentage_change_24h"), q.get("percentage_change_7d")) for r in rows)


class Source(NamedTuple):
    name: str
    page: str
    read: Callable[[], Awaitable[list[Coin]]]


COINMARKETCAP, COINGECKO = Source("CoinMarketCap", "https://coinmarketcap.com/", _coinmarketcap), Source("CoinGecko", "https://www.coingecko.com/en/api", _coingecko)
STAND_INS = (Source("CoinLore", "https://www.coinlore.com/", _coinlore), Source("Alternative.me", "https://alternative.me/crypto/", _alternative))
PAGES = {s.name: s.page for s in (COINMARKETCAP, COINGECKO, *STAND_INS)}


def sources() -> tuple[Source, ...]:
    """The first is shown; the others stand in for it, in this order, and are compared with it. Beside CoinMarketCap,
    CoinGecko needs its paid plan or COINGECKO_FREE: a site that charges its customers may not use the free service."""
    if not market_key():
        return COINGECKO, *STAND_INS
    both = settings.COINGECKO_KEY or settings.COINGECKO_FREE == "on"
    return COINMARKETCAP, *((COINGECKO,) if both else ()), *STAND_INS


async def _mood() -> list[tuple[str, int, str]]:
    rows = (await _json("https://api.alternative.me/fng/", limit=0))["data"]
    return sorted((utc_day(int(r["timestamp"]) * 1000), int(r["value"]), r["value_classification"]) for r in rows)


async def _bubble() -> int:
    value = float((await _json("https://api.coinybubble.com/v1/latest"))["actual_value"])
    if not 0 <= value <= 100:
        raise ValueError("not an index")
    return round(value)


def mood_name(value: int) -> str:
    """The word for a value, where Alternative.me draws its lines."""
    return "Extreme Fear" if value < 25 else "Fear" if value < 46 else "Neutral" if value < 55 else "Greed" if value < 76 else "Extreme Greed"


def off() -> bool:
    return settings.COIN_PRICES == "off"


_side: set[asyncio.Task[Any]] = set()


def meanwhile(asked: Awaitable[Any]) -> None:
    """Reads something without making anybody wait for it."""
    task = asyncio.ensure_future(asked)
    _side.add(task)
    task.add_done_callback(_side.discard)


_made: tuple[Any, dict[str, Any]] = (None, {})


async def read_market() -> dict[str, Any] | None:
    global _made
    if off():
        return None
    main, *others = sources()
    every = await _pace() if main is COINMARKETCAP else FRESH
    coins, by = await shared(main.name, every, main.read), main
    if age(main.name) <= every + LATE:
        for s in others:
            if age(s.name) > CHECK:
                meanwhile(shared(s.name, CHECK, s.read))
    else:
        for s in others:
            newer = await shared(s.name, FRESH, s.read)
            if newer and (age(s.name) <= FRESH + LATE or not coins):
                coins, by, every = refreshed(coins, newer) if coins else newer, s, FRESH
                break
    if not coins:
        return None
    key = (by.name, _kept[by.name][0])
    if _made[0] != key:
        _made = key, {"coins": coins, "by": by.name, "readAt": round(key[1] * 1000), **market_of(coins)}
    return {**_made[1], "every": every}


def compared(by: str) -> list[dict[str, Any]]:
    """What each source says Bitcoin costs, and when it said so."""
    def bitcoin(name: str) -> float | None:
        return next((c.price for c in _kept[name][1] if c.id == "bitcoin"), None) if age(name) < DAY else None
    return [{"name": s.name, "page": s.page, "bitcoin": bitcoin(s.name), "readAt": round(_kept[s.name][0] * 1000) if s.name in _kept else None, "works": age(s.name) <= 2 * CHECK, "shown": s.name == by} for s in sources()]


async def read_mood() -> list[tuple[str, int, str]] | None:
    return None if off() else await shared("mood", 3600, _mood)


async def another_mood() -> int | None:
    return None if off() else await shared("bubble", CHECK, _bubble)


async def read_dates() -> list[dict[str, str]]:
    today = datetime.now(ZoneInfo("America/New_York")).date()

    async def fed() -> Any:
        reply = await web().get("https://www.federalreserve.gov/json/calendar.json", timeout=12)
        reply.raise_for_status()
        return fed_dates(json.loads(reply.content.decode("utf-8-sig")))

    async def bea() -> Any:
        return bea_dates(await _json("https://apps.bea.gov/API/signup/release_dates.json"))

    return upcoming(today, 75) if off() else upcoming(today, 75, *await asyncio.gather(shared("fed", DAY / 2, fed), shared("bea", DAY / 2, bea)))


# ---- The page ----

async def your_coins(request: Request, user: str, coins: list[Coin]) -> tuple[list[dict[str, Any]], int, str]:
    """The coins the customer traded in the last 90 days or holds now, each with its place in the market. Also how many are too small to be on the list."""
    pool, clock, currency = request.app.state.pool, request_clock(request), asked_currency(request)
    today = clock.day(now_ms())
    trades, currency = await load_trades(pool, user, clock.start_of_day(add_days(today, -YOUR_DAYS + 1)), None, clock, currency)
    mine: dict[str, dict[str, Any]] = defaultdict(lambda: {"trades": 0, "net": 0.0, "held": 0.0})
    for t in trades:
        row = mine[plain(t["asset"] or t["symbol"])]
        row["trades"] += 1
        row["net"] += t["net"] or 0
    held = await pool.fetch("""select distinct on (b.exchange, b.account) b.coins from balance_days b where b.user_id = $1
        and exists (select from exchange_links l where l.user_id = $1 and l.exchange = b.exchange) and b.read_at > now() - interval '7 days' order by b.exchange, b.account, b.day desc, b.id desc""", user)
    try:
        now = utc_day(now_ms())
        rate = (await daily_rates(currency, now, now))[now]
    except NoRates:
        rate = 0
    for coin in (c for r in held for c in r["coins"]):
        if coin["usd"] * rate and coin["usd"] >= 1:
            mine[plain(coin["coin"])]["held"] += coin["usd"] * rate
    listed: dict[str, Coin] = {}
    for c in coins:
        listed.setdefault(c.symbol, c)
    whole = {name: row for name, row in mine.items() if name}
    rows = [{"symbol": c.symbol, "name": c.name, "rank": c.rank, "price": c.price, "size": c.size, "change": c.change, "week": [float(f"{v:.4g}") for v in c.week], **row}
            for name, row in whole.items() if (c := listed.get(name)) and not is_dollar(c)]
    rows.sort(key=lambda r: (-r["trades"], -r["held"]))
    return rows[:YOUR_COINS], sum(name not in listed for name in whole), currency


@router.get("/api/market")
async def market_page(request: Request, user: str = Depends(viewer)) -> Response:
    market, mood, bubble, dates = await asyncio.gather(read_market(), read_mood(), another_mood(), read_dates())
    if not market:
        return answer(request, {"error": "The market can't be read right now"}, 502)
    yours, unlisted, currency = await your_coins(request, user, market["coins"])
    moved = [c.change["day"] for c in market["coins"] if not is_dollar(c) and c.change["day"] is not None][:100]
    return answer(request, {
        **{k: market[k] for k in ("groups", "parts", "bigNames", "readAt", "by", "every")}, "coins": len(market["coins"]), "now": now_ms(), "sources": compared(market["by"]),
        # Another index stands in only when the usual one has been silent for a day.
        "mood": [{"day": day, "value": value, "name": name} for day, value, name in (mood or ([(utc_day(now_ms()), bubble, mood_name(bubble))] if bubble is not None else []))[-365:]],
        "moodBy": "Alternative.me" if mood else "CoinyBubble", "otherMood": {"value": bubble, "name": mood_name(bubble)} if mood and bubble is not None else None,
        "rising": {"up": sum(v > 0 for v in moved), "of": len(moved)},
        "yours": yours, "unlisted": unlisted, "yourDays": YOUR_DAYS, "dates": dates,
    }, currency=currency)


@router.get("/api/market/coin")
async def market_coin(request: Request, user: str = Depends(viewer)) -> Response:
    """?symbol=BTC: one coin's place in the market now, or null when it is not among the biggest."""
    symbol, market = plain(query_text(request, "symbol")), await read_market()
    if not market:
        return answer(request, {"error": "The market can't be read right now"}, 502)
    coin = next((c for c in market["coins"] if c.symbol == symbol), None)
    return answer(request, {
        "coin": coin and {"symbol": coin.symbol, "name": coin.name, "rank": coin.rank, "price": coin.price, "size": coin.size, "change": coin.change},
        "by": market["by"], "page": PAGES[market["by"]], "readAt": market["readAt"], "now": now_ms(),
    })


# ---- How the customer trades in it ----

def week_before(prices: dict[str, float], day: str) -> float | None:
    """How Bitcoin moved in the seven days that had ended when this day began."""
    now, then = prices.get(add_days(day, -1)), prices.get(add_days(day, -8))
    return now / then - 1 if now and then else None


def way_of(change: float | None) -> str | None:
    return None if change is None else "rising" if change >= TREND else "falling" if change <= -TREND else "flat"


def with_or_against(t: Trade, way: str | None) -> str | None:
    return None if way in (None, "flat") else "with" if t["long"] is (way == "rising") else "against"


def you_in_market(trades: list[Trade], prices: dict[str, float], mood: dict[str, str]) -> dict[str, list[dict[str, Any]]]:
    """The finished trades by what the market was like when each was opened. Everything used was known at that moment."""
    done = [t for t in trades if t["net"] is not None]
    ways = {t["id"]: way_of(week_before(prices, utc_day(t["opened_ms"]))) for t in done}

    def lines(keys: tuple[str, ...], key_of: Callable[[Trade], str | None]) -> list[dict[str, Any]]:
        groups = split([t for t in done if key_of(t)], key_of)
        return [{"key": k, "trades": len(ts), "wins": sum(t["net"] > 0 for t in ts), "net": add(ts, "net")} for k in keys if (ts := groups.get(k))]

    return {
        "week": lines(("rising", "flat", "falling"), lambda t: ways[t["id"]]),
        "side": lines(("with", "against"), lambda t: with_or_against(t, ways[t["id"]])),
        "mood": lines(("Extreme Fear", "Fear", "Neutral", "Greed", "Extreme Greed"), lambda t: mood.get(utc_day(t["opened_ms"]))),
    }


@router.get("/api/market/you")
async def market_and_you(request: Request, user: str = Depends(viewer)) -> Response:
    clock = request_clock(request)
    period = request_range(request, clock)
    if period is None:
        return answer(request, {"error": "Dates must be written as YYYY-MM-DD."}, 400)
    trades, currency = await load_trades(request.app.state.pool, user, *period, clock, asked_currency(request))
    today, prices = utc_day(now_ms()), {}
    first = min((utc_day(t["opened_ms"]) for t in trades), default=today)
    try:
        prices = {day: 1 / bitcoins for day, bitcoins in (await daily_rates("BTC", add_days(first, -9), today)).items() if bitcoins}
    except NoRates:
        pass
    mood = {day: name for day, _, name in await read_mood() or []}
    change = week_before(prices, today)
    return answer(request, {
        "finished": sum(t["net"] is not None for t in trades), **you_in_market(trades, prices, mood),
        "now": {"change": change, "week": way_of(change), "mood": mood.get(today) or mood.get(add_days(today, -1))}, "known": bool(prices), "trend": TREND,
    }, currency=currency)
