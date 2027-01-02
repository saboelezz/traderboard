"""A customer's trades as every page counts them: results of finished trades only, after fees, in their currency."""
import re
from datetime import datetime
from typing import Any, Callable

from fastapi import Request

from .clock import Clock, iso, to_ms
from .coin_moves import add_moves, is_long
from .currency import convert

Trade = dict[str, Any]
STORED = ("id", "user_id", "timestamp", "exchange", "instrument_type", "closed_at", "asset", "symbol", "direction", "position_size", "lots",
          "entry_price", "exit_price", "fees", "funding_rate", "funding", "liquidated", "realized_pnl", "remarks", "mood", "plan_followed",
          "leverage", "margin_used", "is_open", "left_to", "expiry", "strike_price", "option_type", "source_key", "created_at")
FIELDS = ", ".join(STORED)
SITE_NAMES = {n: re.sub("_(.)", lambda m: m[1].upper(), n) for n in STORED}  # closed_at is closedAt there


def plain(symbol: str) -> str:
    """"BTC/USDT", "btc-usdt" and "BTCUSDT" are one name; "1000PEPEUSDT" is PEPE."""
    return re.sub(r"^10{3,}(?=[A-Z])", "", re.sub("[^A-Z0-9]", "", symbol.upper()))


def by_name(name: str) -> list[tuple[bool, str]]:
    """For sorting names the way a person would: signs, then digits, then letters."""
    return [(c.isalnum(), c.upper()) for c in name]


def query_text(request: Request, name: str) -> str:
    return request.query_params.get(name, "").strip()[:40]


def asked_filter(request: Request) -> Callable[[Trade], bool]:
    """The dashboard's control row. A coin is found by how its name starts, so "BTC" does not bring WBTC."""
    coin, exchange, market, side = (query_text(request, k) for k in ("q", "exchange", "market", "side"))
    return trade_filter(coin, exchange, market, side)


def trade_filter(coin: str = "", exchange: str = "", market: str = "", side: str = "") -> Callable[[Trade], bool]:
    coin, exchange, market = plain(coin), exchange.lower(), market.lower()
    return lambda t: ((not coin or plain(t["symbol"]).startswith(coin)) and (not exchange or t["exchange"].lower() == exchange)
                      and (not market or t["instrument_type"].lower() == market) and (not side or t["side"] == side))


async def load_trades(pool: Any, user: str, start: datetime | None, end: datetime | None, clock: Clock, currency: str, *,
                      moves: bool = False) -> tuple[list[Trade], str]:
    """Trades opened from `start` up to, not including, `end`, oldest first, and the currency they are in.
    `moves` adds how the coins' prices moved before each buy, which two habits need."""
    rows = await pool.fetch(f"""select {FIELDS} from trades where user_id = $1 and ($2::timestamptz is null or timestamp >= $2)
                                and ($3::timestamptz is null or timestamp < $3) order by timestamp, id""", user, start, end)
    trades, currency = await prepared(rows, clock, currency)
    if moves:
        await add_moves(pool, trades)
    return trades, currency


async def prepared(rows: list[Any], clock: Clock, currency: str) -> tuple[list[Trade], str]:
    """Rows of the trades table (all of FIELDS) as every page counts them."""
    trades = [dict(r) for r in rows]
    for t in trades:
        t["opened_ms"] = to_ms(t["timestamp"])
        t["closed_ms"] = to_ms(t["closed_at"]) if t["closed_at"] else None
        t["day"] = clock.day(t["opened_ms"])
        t["long"] = is_long(t["direction"])
        t["side"] = "long" if t["long"] else "short"
    currency = await convert(trades, currency)
    for t in trades:
        settled = not t["is_open"] and t["realized_pnl"] is not None
        t["net"] = t["realized_pnl"] - t["fees"] if settled else None
        t["notional"] = abs(t["entry_price"] * t["position_size"])
    return trades, currency


def sent(t: Trade, *names: str) -> dict[str, Any]:
    """Stored columns under the names the site knows them by."""
    out = {SITE_NAMES[n]: iso(to_ms(t[n])) if isinstance(t[n], datetime) else t[n] for n in names}
    # Only there when the site shows another currency.
    return {**out, "usdNet": t["usd_net"]} if "usd_net" in t else out


def trade_number(text: str) -> int | None:
    return int(text) if re.fullmatch("[0-9]{1,10}", text) and 0 < int(text) < 2**31 else None


async def tags_of(pool: Any, trades: list[Trade]) -> dict[int, list[str]]:
    tags: dict[int, list[str]] = {t["id"]: [] for t in trades}
    for r in await pool.fetch("select trade_id, tag from trade_tags where trade_id = any($1::int[]) order by id", list(tags)):
        tags[r["trade_id"]].append(r["tag"])
    return tags
