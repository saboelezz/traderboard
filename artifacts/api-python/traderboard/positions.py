"""The Open Trades page: "What is open now, how is it going, and is it held longer than usual?"

Each open trade is set against the trader's own finished trades of the same market: how long they keep a winning trade
open, and their usual size. Coins on spot are often kept for months on purpose, so they are never measured against
futures trades of a few hours. With too few to compare there is no verdict. Keeping losers open much longer than winners
is the disposition effect (Shefrin & Statman 1985; Odean 1998), the "held_losers" habit of the Review page.

A coin bought on spot can leave without ever being sold: as collateral for futures, sent to somebody, or swapped. When it is
known where it went, its trade ends there (api-server lib/close-left.ts). Until then, what the exchange says is there decides
whether it is still open, and the page asks. The result so far is at the market's
price (market.py), after the fees paid until now; it describes, and nothing here says to close or keep a trade.
"""
import re
from collections import defaultdict
from statistics import median
from typing import Any, Iterable, NamedTuple

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import EXAMPLE_USERS, viewer
from .clock import iso, now_ms, parse_ms, request_clock, to_ms, utc_day
from .currency import NoRates, asked_currency, daily_rates
from .holdings import asset_of
from .long_open import HOUR, hold_limit
from .market import PAGES, read_market
from .trades import Trade, load_trades, plain, tags_of

router = APIRouter()
BASE_TRADES = 100  # the usual size comes from this many recent trades
MIN_BASE = 5  # and that, like how long losers are held, from at least this many
CRUMB = 0.01  # less than this part of what was bought is what a sale leaves behind
MOST_COINS = 100  # a saved reading holds no more
READ_DAYS = 7  # an older reading says nothing about now
TOLD_MS = 150_000  # MetaTrader tells every few seconds how open trades are doing; after this long it was closed
STEPS = (0.25, 1, 4, 24, 72, 168, float("inf"))  # hours held: the columns of "How long you keep a trade"
MIN_SIDE = 10  # as many trades on each side of the point where holding on stopped paying


# ---- Is it still there? ----
class Reading(NamedTuple):
    """What an exchange last said is in one of its accounts."""
    exchange: str
    account: str
    ms: int
    coins: dict[str, float]
    unsure: frozenset[str]  # coins it named without an amount we could read
    blind: bool  # it may hold coins it did not name


def reading_of(r: Any) -> Reading:
    """A row of balance_days."""
    coins: dict[str, float] = defaultdict(float)
    for c in r["coins"]:
        for name in {c["coin"].upper(), re.sub("^LD(?=.{2,})", "", c["coin"].upper())}:  # coins in savings are named LDBTC
            coins[name] += c["amount"]
    return Reading(r["exchange"], r["account"], to_ms(r["read_at"]), dict(coins), frozenset(str(c).upper() for c in r["unpriced"] or ()),
                   len(r["coins"]) >= MOST_COINS or (r["account"] != "futures" and r["total"] >= 1 and not r["coins"]))


def kept_parts(trades: Iterable[Trade], readings: Iterable[Reading]) -> dict[int, float]:
    """How much of each open spot trade is still in the account, from 0 to 1. Only for those the exchange can tell about.
    What was bought first is taken to have left first."""
    at = defaultdict(list)
    for r in readings:
        at[r.exchange].append(r)
    bought: dict[tuple[str, str], list[Trade]] = defaultdict(list)
    for t in trades:
        seen = at.get(t["exchange"], [])
        coin = asset_of(t["symbol"].upper())
        # A key for futures only never saw the coins; a coin bought after the reading can't be in it.
        # The customer said they still have it, in a wallet we don't see.
        if t.get("left_to") == "mine":
            continue
        if (t["is_open"] and t["instrument_type"] == "spot" and t["long"] and any(r.account != "futures" for r in seen)
                and t["opened_ms"] < min(r.ms for r in seen) and not any(coin in r.unsure or (r.blind and coin not in r.coins) for r in seen)):
            bought[(t["exchange"], coin)].append(t)
    parts: dict[int, float] = {}
    for (exchange, coin), ts in bought.items():
        left = sum(r.coins.get(coin, 0) for r in at[exchange])
        for t in sorted(ts, key=lambda t: -t["opened_ms"]):
            here = max(0.0, min(left, t["position_size"]))
            left -= here
            part = here / t["position_size"] if t["position_size"] else 1.0
            parts[t["id"]] = 0.0 if part < CRUMB else 1.0 if part > 1 - CRUMB else part
    return parts


async def read_parts(pool: Any, user: str, trades: Iterable[Trade]) -> dict[int, float]:
    rows = await pool.fetch(f"""select distinct on (b.exchange, b.account) b.exchange, b.account, b.read_at, b.total, b.coins, b.unpriced from balance_days b
        where b.user_id = $1 and exists (select from exchange_links l where l.user_id = $1 and l.exchange = b.exchange) and b.read_at > now() - interval '{READ_DAYS} days'
        order by b.exchange, b.account, b.day desc, b.id desc""", user)
    return kept_parts(trades, [reading_of(r) for r in rows])


def where_to(t: Trade, flows: Iterable[dict[str, Any]]) -> str | None:
    """Where most of a coin that is no longer there went since it was bought: into the futures wallets, or to somebody. None: swapped, or not known."""
    coin, futures, sent = asset_of(t["symbol"].upper()), 0.0, 0.0
    for f in flows:
        if f["exchange"] == t["exchange"] and f["coin"].upper() == coin and f["ms"] >= t["opened_ms"]:
            if f["wallet"] != "account":
                futures += f["amount"]
            elif f["amount"] < 0:
                sent -= f["amount"]
    half = t["position_size"] / 2
    return "futures" if futures >= half and futures >= sent else "sent" if sent >= half else None


# ---- What is usual ----
def step_of(hours: float) -> int:
    return next(i for i, end in enumerate(STEPS) if hours < end)


def turning(steps: list[dict[str, Any]]) -> dict[str, Any] | None:
    """The point up to which trades made money together, and past which they lost it. None: there is no such point, or too few trades beside it."""
    def together(part: list[dict[str, Any]]) -> dict[str, Any]:
        return {k: sum(s[k] for s in part) for k in ("trades", "wins", "net")}

    cuts = [{"step": i, "before": together(steps[:i]), "after": together(steps[i:])} for i in range(1, len(steps))]
    fair = [c for c in cuts if c["before"]["net"] > 0 > c["after"]["net"] and min(c["before"]["trades"], c["after"]["trades"]) >= MIN_SIDE]
    return max(fair, key=lambda c: c["before"]["net"] - c["after"]["net"], default=None)


def usual_of(market: str, trades: list[Trade]) -> dict[str, Any]:
    """What is usual in one market, from its finished trades, and what became of those held past the usual limit. None: too few to say."""
    done = sorted((t for t in trades if t["instrument_type"] == market and t["net"] is not None), key=lambda t: -t["opened_ms"])
    timed = [t for t in done if t["closed_ms"] is not None and t["closed_ms"] > t["opened_ms"]]
    winners, losers = ([t["closed_ms"] - t["opened_ms"] for t in timed if (t["net"] > 0) is won] for won in (True, False))
    limit = hold_limit(winners)
    over = [t for t in timed if limit is not None and t["closed_ms"] - t["opened_ms"] > limit]
    lost = [-t["net"] for t in done if t["net"] < 0]
    steps = [{"trades": 0, "wins": 0, "net": 0.0} for _ in STEPS]
    for t in timed:
        s = steps[step_of((t["closed_ms"] - t["opened_ms"]) / HOUR)]
        s["trades"], s["wins"], s["net"] = s["trades"] + 1, s["wins"] + (t["net"] > 0), s["net"] + t["net"] * t.get("then", 1)
    return {
        "market": market, "limitHours": None if limit is None else limit / HOUR, "winHours": None if limit is None else median(winners) / HOUR,
        "loseHours": median(losers) / HOUR if len(losers) >= MIN_BASE else None,
        "size": median(t["notional"] for t in done[:BASE_TRADES]) if len(done) >= MIN_BASE else None, "winners": len(winners), "trades": len(done),
        "loss": median(lost) if len(lost) >= MIN_BASE else None, "steps": steps, "turn": turning(steps),
        "over": {"trades": len(over), "wins": sum(t["net"] > 0 for t in over), "net": sum(t["net"] * t.get("then", 1) for t in over)},
    }


# ---- How it is going ----
def price_of(t: Trade, prices: dict[str, float]) -> float | None:
    """The market's price of what a trade is in, in the trade's own units: 1000PEPE is a thousand of them."""
    if t["instrument_type"] not in ("spot", "futures", "margin"):
        return None
    symbol = t["symbol"].upper()
    price, lot = prices.get(plain(asset_of(symbol))), re.match(r"10{3,}(?=[A-Z])", symbol)
    return None if price is None else price * int(lot[0]) if lot else price


def prices_in(market: dict[str, Any] | None) -> dict[str, float]:
    prices: dict[str, float] = {}
    for c in market["coins"] if market else ():
        prices.setdefault(plain(c.symbol), c.price)  # the biggest of a name
    return prices


async def example_prices(pool: Any, user: str) -> dict[str, float]:
    """The example's coins have invented prices, which the market's would not fit: those its own newest balance is counted at."""
    rows = await pool.fetch("""select distinct on (exchange, account) coins from balance_days where user_id = $1 and exchange <> 'metatrader' order by exchange, account, day desc""", user)
    return {plain(c["coin"]): c["usd"] / c["amount"] for r in rows for c in r["coins"] or [] if c["amount"]}


def moved_by(t: Trade, price: float | None) -> float | None:
    """How far a price is from the entry, as a part of it: above 0 it went the trade's way, below 0 against it."""
    return None if price is None or not t["entry_price"] else (price / t["entry_price"] - 1) * (1 if t["long"] else -1)


def told_by(history: dict[str, Any], now: int) -> dict[str, tuple[float, float]]:
    """What a customer's MetaTrader says of its open trades, by their key: the price now, and the result so far in dollars before fees."""
    return {key: (price, result) for name, a in history.items() if name.startswith("mt:") and now - parse_ms(a["at"]) < TOLD_MS for key, (price, result) in a["open"].items()}


async def told_in_report(pool: Any, user: str) -> dict[str, tuple[float, ...]]:
    """What the newest MetaTrader report of each account says of its open trades: as told_by, and when that was."""
    rows = await pool.fetch("""select distinct on (account) open, read_at from balance_days where user_id = $1 and exchange = 'metatrader' order by account, day desc""", user)
    return {key: (price, result, to_ms(r["read_at"])) for r in rows for key, (price, result) in (r["open"] or {}).items()}


def positions_view(trades: list[Trade], now: int, parts: dict[int, float] | None = None, prices: dict[str, float] | None = None, rate: float = 1,
                   told: dict[str, tuple[float, ...]] | None = None) -> dict[str, Any]:
    """`trades` are in dollars; amounts come out times `rate`, prices stay in dollars. A trade's `then` is the rate of the day it closed.
    `told` goes before the market's prices (told_by)."""
    parts, prices, told = parts or {}, prices or {}, told or {}
    still = sorted((t for t in trades if t["is_open"]), key=lambda t: t["opened_ms"])
    here, gone = ([t for t in still if (parts.get(t["id"], 1) > 0) is there] for there in (True, False))
    usual = {market: usual_of(market, trades) for market in sorted({t["instrument_type"] for t in trades})}
    rows = []
    for t in here:
        u, hours, part = usual[t["instrument_type"]], max(0, now - t["opened_ms"]) / HOUR, parts.get(t["id"], 1)
        said = told.get(t.get("source_key") or "")
        size, fees, price = t["notional"] * part, (t["fees"] or 0) * part, said[0] if said else price_of(t, prices)
        moved = moved_by(t, price)
        result = said[1] - fees if said else None if moved is None else size * moved - fees
        rows.append({
            "id": t["id"], "openedAt": iso(t["opened_ms"]), "symbol": t["symbol"], "exchange": t["exchange"], "market": t["instrument_type"], "side": "long" if t["long"] else "short",
            "leverage": t["leverage"], "entryPrice": t["entry_price"], "quantity": t["position_size"] * part, "lots": t["lots"], "part": part if part < 1 else None, "size": size * rate,
            "price": price, "told": said is not None, "asOf": iso(said[2]) if said and len(said) > 2 else None, "moved": moved, "fees": fees * rate, "result": None if result is None else result * rate, "hoursOpen": hours, "step": step_of(hours),
            "timesWinHold": hours / u["winHours"] if u["winHours"] else None, "timesSize": t["notional"] / u["size"] if u["size"] else None,
            "usualSize": u["size"] * rate if u["size"] else None, "timesLoss": -result / u["loss"] if u["loss"] and result is not None and result < 0 else None,
            "note": t.get("remarks"), "mood": t.get("mood"), "planFollowed": t.get("plan_followed"),
            "status": "unknown" if u["limitHours"] is None else "held" if hours > u["limitHours"] else "longer" if hours > u["winHours"] else "normal",
        })
    known = [r["result"] for r in rows if r["result"] is not None]
    last = max((t for t in trades if t["net"] is not None and t["closed_ms"] is not None), key=lambda t: t["closed_ms"], default=None)
    return {
        "last": last and {"id": last["id"], "symbol": last["symbol"], "net": last["net"] * last.get("then", 1), "closedAt": iso(last["closed_ms"])},
        "open": rows, "rate": rate, "size": sum(r["size"] for r in rows), "result": sum(known) if known else None, "priced": len(known), "usual": [{**u, **{k: u[k] and u[k] * rate for k in ("size", "loss")}} for u in usual.values()],
        **{status: sum(r["status"] == status for r in rows) for status in ("held", "longer")},
        "gone": [{"id": t["id"], "openedAt": iso(t["opened_ms"]), "symbol": t["symbol"], "exchange": t["exchange"], "quantity": t["position_size"], "size": t["notional"] * rate} for t in gone],
    }


@router.get("/api/positions-view")
async def positions_page(request: Request, user: str = Depends(viewer)) -> Response:
    pool, currency, now = request.app.state.pool, asked_currency(request), now_ms()
    # Prices are in dollars, so everything is set against them in dollars and turned into the customer's currency at the end.
    trades, _ = await load_trades(pool, user, None, None, request_clock(request), "USD")
    rate = 1.0
    if currency != "USD" and trades:
        closed = [t for t in trades if t["net"] is not None and t["closed_ms"] is not None]
        try:
            rates = await daily_rates(currency, utc_day(min(t["opened_ms"] for t in trades)), utc_day(now))
            for t in closed:
                t["then"] = rates[utc_day(t["closed_ms"])]
            rate = rates[utc_day(now)]
        except NoRates:
            currency = "USD"
    still = [t for t in trades if t["is_open"]]
    parts = await read_parts(pool, user, still) if still else {}
    history = await pool.fetchval("select history from exchange_links where user_id = $1 and exchange = 'metatrader'", user) if (forex := any(t["exchange"] == "metatrader" for t in still)) else None
    told = {**(await told_in_report(pool, user) if forex else {}), **told_by(history or {}, now)}
    example = user in EXAMPLE_USERS
    market = await read_market() if not example and any(parts.get(t["id"], 1) > 0 and t["source_key"] not in told for t in still) else None
    view = positions_view(trades, now, parts, await example_prices(pool, user) if example else prices_in(market), rate, told)
    tags = await tags_of(pool, [t for t in still if parts.get(t["id"], 1) > 0])
    for r in view["open"]:
        r["tags"] = tags[r["id"]]
    if view["gone"]:
        left = {t["id"]: t for t in still if parts.get(t["id"]) == 0}
        flows = [{**f, "ms": to_ms(f["at"])} for f in await pool.fetch("""select exchange, wallet, coin, amount, at from account_flows where user_id = $1 and at >= to_timestamp($2) and upper(coin) = any($3::text[])
            and ((wallet = 'account' and kind = 'withdrawal') or (wallet <> 'account' and kind = 'transfer' and via not like 'COIN_SWAP%'))""",
            user, min(t["opened_ms"] for t in left.values()) / 1000, [asset_of(t["symbol"].upper()) for t in left.values()])]
        view["gone"] = [{**g, "went": where_to(left[g["id"]], flows)} for g in view["gone"]]
    return answer(request, {**view, "now": now, **({"by": market["by"], "page": PAGES[market["by"]], "readAt": market["readAt"], "every": market["every"]} if market and any(r["price"] is not None and not r["told"] for r in view["open"]) else {})}, currency=currency)
