"""What a trade's fees are made of: taker and maker fees, maker rebates, and the liquidation clearance fee.

The same amount is also split by when it was paid: at opening, at closing, or for the liquidation.

The stored `fees` is one amount (round-trips.ts and trade-flows.ts add it up). The parts are found again from the
single buys and sells the trade was built from, and always add up to that amount. Funding is not a fee: it is
part of the result before fees.

Exchanges name a taker fee (an order filled at once) and a maker fee (an order that waited in the book, which costs less
and is sometimes paid back). The stored orders do not say which one they were, but on futures the rate does.
"""
import asyncio
import re
from bisect import bisect_left, bisect_right
from operator import attrgetter
from typing import Any, NamedTuple

from .clock import from_ms, to_ms
from .trades import Trade

Parts = dict[str, float]
WHEN = ("open", "close", "liquidation")
# With the liquidation these add up to the whole as well. "other" is a trading fee whose kind the rate does not tell.
KINDS = ("maker", "taker", "rebate", "other")
NAMES = (*WHEN, *KINDS)
# Invented trades, whose fees were made from the amounts opened and closed.
INVENTED = ("example:", "demo:")


class Order(NamedTuple):
    at: int
    side: str
    quantity: float
    price: float
    fee: float


_time = attrgetter("at")


def kind_of(market: str, symbol: str, quantity: float, price: float, fee: float) -> str:
    """Which trading fee an order paid. The site has the same rule in lib/trade-parts.ts.

    No futures account pays more than 0.02% as a maker, and hardly any pays less than that as a taker (Binance, Bybit, OKX,
    Bitget and KuCoin, December 2026). Binance's BUSD contracts were cheaper: 0.012% as a maker, and in 2021 as little as
    0.0153% as a taker. Spot charges makers and takers the same, so there the rate says nothing."""
    if fee < 0:
        return "rebate"
    # Contracts settled in the coin are counted in dollars.
    value = quantity if INVERSE.search(symbol) else quantity * price
    if market != "futures" or not value:
        return "other"
    rate = fee / value * 100
    if symbol.endswith("BUSD") and 0.0126 < rate < 0.0175:
        return "taker"
    return "maker" if rate <= 0.0202 else "taker"


INVERSE = re.compile(r"USD_|-USD-|USDM$")


def group_of(source_key: str | None) -> str | None:
    """The buys and sells a trade was built from: "fill:binance:futures:BTCUSDT:". None for a file with one row per trade, or a trade typed by hand."""
    parts = (source_key or "").split(":")
    return ":".join(parts[:5]) if parts[0] == "fill" and len(parts) > 5 else None


def parts_of(t: Trade, orders: list[Order]) -> Parts | None:
    """In the trade's own currency. None when only the whole fee is known. `orders` are those of its group, oldest first."""
    kinds = dict.fromkeys(KINDS, 0.0)
    when = _when(t, orders, kinds)
    if when is None:
        return None
    trading = when["open"] + when["close"]
    rest = trading - sum(kinds.values())
    # What rounding leaves goes to the biggest one.
    most = max(KINDS, key=lambda k: abs(kinds[k]))
    kinds[most if kinds[most] and abs(rest) <= max(1e-4 * t.get("usd_rate", 1), abs(trading) * 1e-4) else "other"] += rest
    return {**when, **kinds}


def _when(t: Trade, orders: list[Order], kinds: Parts) -> Parts | None:
    """When the fees were paid. Adds the trading fees of its orders to `kinds`."""
    key, whole, rate = t["source_key"] or "", t["fees"], t.get("usd_rate", 1)
    if key.startswith(INVENTED):
        paid, got = t["entry_price"], t["exit_price"] or 0
        opening = whole * paid / (paid + got) if paid + got else whole
        kinds[kind_of((t.get("instrument_type") or "").lower(), t["symbol"], abs(t["position_size"]), paid + got, whole)] += whole
        return {"open": opening, "close": whole - opening, "liquidation": 0}
    if not group_of(key):
        return None
    if t["is_open"]:
        return None if t["liquidated"] else {"open": whole, "close": 0, "liquidation": 0}
    mine = orders[bisect_left(orders, t["opened_ms"], key=_time):bisect_right(orders, t["closed_ms"], key=_time)] if t["closed_ms"] is not None else []
    if not mine:
        return None
    entering = "buy" if t["long"] else "sell"
    # Contracts settled in the coin are counted in dollars.
    size = abs(t["position_size"]) * (t["entry_price"] / rate if "USD_" in t["symbol"] else 1)

    market = key.split(":")[2]

    def count(o: Order, share: float) -> None:
        kinds[kind_of(market, t["symbol"], o.quantity, o.price, o.fee)] += o.fee * share * rate

    def fee_of(orders: list[Order]) -> float:
        """The fees of the first orders that make up the trade's size. The last one can also belong to the next trade."""
        left, fee = size, 0.0
        for o in orders:
            if left <= size * 1e-4:
                break
            share = min(1, left / o.quantity) if o.quantity else 1
            fee, left = fee + o.fee * share, left - o.quantity * share
            count(o, share)
        return fee * rate

    # Coins that left paid nothing on the way out; a sale before that is a trade of its own.
    closing = 0.0 if key.endswith(":left") else fee_of([o for o in mine if o.side != entering])
    if key.endswith(":close"):  # its opening is not in the data
        opening = 0.0
    else:
        entered = [o for o in mine if o.side == entering]
        bought = sum(o.quantity for o in entered)
        share = min(1, size / bought) if bought else 0
        opening = sum(o.fee for o in entered) * rate * share
        for o in entered:
            count(o, share)
    rest = whole - opening - closing
    if t["liquidated"] and rest > max(1e-4 * rate, abs(whole) * 1e-4):
        return {"open": opening, "close": closing, "liquidation": rest}
    return {"open": 0, "close": whole, "liquidation": 0} if key.endswith(":close") else {"open": whole - closing, "close": closing, "liquidation": 0}


async def add_fee_parts(pool: Any, user: str, trades: list[Trade]) -> None:
    """Gives every trade `fee_parts`."""
    built = [t for t in trades if group_of(t["source_key"]) and not t["is_open"] and t["closed_ms"] is not None]
    rows = []
    if built:
        rows = await pool.fetch("""select exchange, market, symbol, position_side, executed_at, side, quantity, price, fee from trade_fills
            where user_id = $1 and symbol = any($2::text[]) and executed_at >= $3 and executed_at <= $4 order by executed_at, id""",
                                user, list({t["symbol"] for t in built}), from_ms(min(t["opened_ms"] for t in built)), from_ms(max(t["closed_ms"] for t in built)))
    # Beside the other requests: thousands of orders take a moment.
    await asyncio.to_thread(_add, trades, rows)


def _add(trades: list[Trade], rows: list[Any]) -> None:
    orders: dict[str, list[Order]] = {}
    for r in rows:
        orders.setdefault(f"fill:{r['exchange']}:{r['market']}:{r['symbol']}:{r['position_side']}", []).append(
            Order(to_ms(r["executed_at"]), r["side"], r["quantity"], r["price"], r["fee"]))
    for t in trades:
        t["fee_parts"] = parts_of(t, orders.get(group_of(t["source_key"]) or "", []))


def total_parts(trades: list[Trade]) -> Parts:
    """The parts of many trades together. `unknown` is what the trades without parts paid."""
    known = [t for t in trades if t.get("fee_parts")]
    return {**{k: sum(t["fee_parts"][k] for t in known) for k in NAMES}, "unknown": sum(t["fees"] for t in trades if not t.get("fee_parts"))}
