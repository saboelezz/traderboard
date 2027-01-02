"""The price chart of one trade, on that trade's page only: candles from a little before the entry to a little after the
exit, its fills, what was held after each of them, and the best and worst the trade stood at. Prices are exchanges' public
candles (prices.py). Asked with "from" and "to", it gives finer candles for that part of the chart. With "brief=1", for the
small charts of the Open Trades page, the best and worst come from the candles shown, which saves a question to the exchange."""
import asyncio
from collections.abc import Iterator
from dataclasses import dataclass, replace
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from . import settings
from .answers import answer
from .auth import EXAMPLE_USERS, viewer
from .clock import from_ms, now_ms, request_clock, to_ms
from .coin_moves import pair_of
from .currency import asked_currency
from .prices import NoPrices, candles as candles_of
from .trades import FIELDS, prepared, query_text, trade_number

router = APIRouter()
MINUTE = 60_000
HOUR, DAY = 60 * MINUTE, 1440 * MINUTE
SIZES = {"1m": MINUTE, "5m": 5 * MINUTE, "15m": 15 * MINUTE, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "3d": 3 * DAY, "1w": 7 * DAY}
# Between those, for working out the best and worst as finely as one question allows.
FINE = {"1m": MINUTE, "3m": 3 * MINUTE, "5m": 5 * MINUTE, "15m": 15 * MINUTE, "30m": 30 * MINUTE, "1h": HOUR, "2h": 2 * HOUR, "4h": 4 * HOUR,
        "6h": 6 * HOUR, "8h": 8 * HOUR, "12h": 12 * HOUR, "1d": DAY, "3d": 3 * DAY, "1w": 7 * DAY}
SHOWN, MOST = 180, 1000  # candles that read well on a screen, and candles in one answer of Binance
Candle = dict[str, float]


def size_for(span: float, most: int, sizes: dict[str, int] = SIZES) -> str:
    """The smallest candle that covers the time in at most so many."""
    return next((name for name, length in sizes.items() if span / length <= most), list(sizes)[-1])


def chart_span(opened: int, closed: int) -> tuple[int, int]:
    """Where the chart starts and ends: the trade with a third of its length on both sides, at least a quarter of an hour."""
    margin = int(max(max(closed - opened, 10 * MINUTE) * 0.3, 15 * MINUTE))
    return opened - margin, closed + margin


# ---- What was held, fill by fill ----

@dataclass(frozen=True)
class Held:
    """After one fill at `last`: how much is held, at which average price, and the money already settled, after fees."""
    at: int
    last: float
    size: float
    price: float
    banked: float

    def worth(self, price: float, long: bool) -> float:
        return self.banked + (price - self.price if long else self.price - price) * self.size


def held_after(fills: list[dict[str, Any]], size: float, long: bool, inverse: bool) -> list[Held] | None:
    """Follows the position through its fills. None when they don't add up to this trade.
    Coin-settled contracts are counted in dollars: each fill buys or sells that many dollars' worth of the coin."""
    entry_side = "buy" if long else "sell"
    opened = sum(f["quantity"] / f["price"] if inverse else f["quantity"] for f in fills if f["side"] == entry_side)
    if not opened or opened < size * 0.98:
        return None
    # Only a part of a position may belong to this trade; the rest is a trade of its own.
    share = min(1.0, size / opened)
    coins = cost = banked = 0.0
    out: list[Held] = []
    for f in fills:
        quantity = f["quantity"] * (share if f["side"] == entry_side else 1)
        value = quantity if inverse else quantity * f["price"]
        if f["side"] == entry_side:
            coins += value / f["price"]
            cost += value
        elif coins:
            part = min(1.0, quantity / (cost if inverse else coins))
            out_value = part * coins * f["price"]
            banked += (out_value - part * cost) * (1 if long else -1)
            coins, cost = coins * (1 - part), cost * (1 - part)
        banked -= (f["fee"] or 0) * (share if f["side"] == entry_side else 1)
        held = coins if coins > size * 1e-6 else 0.0
        out.append(Held(f["at"], f["price"], held, cost / coins if held else f["price"], banked))
    return out


def simple_hold(t: dict[str, Any]) -> list[Held]:
    """For a trade whose fills are not known: all of it bought at the entry and sold at the exit."""
    start = Held(t["opened_ms"], t["entry_price"], abs(t["position_size"]), t["entry_price"], 0.0)
    if t["closed_ms"] is None:
        return [start]
    exit_price = t["exit_price"] if t["exit_price"] is not None else t["entry_price"]
    return [start, Held(t["closed_ms"], exit_price, 0.0, exit_price, start.worth(exit_price, t["long"]) - (t["fees"] or 0))]


# ---- Best, worst, and time in profit ----

def points(candles: list[Candle], length: int, held: list[Held], long: bool, end: int) -> Iterator[tuple[int, float, float, int]]:
    """Every moment whose result is known for certain: (time, price, result, how long it stands for). A candle without a
    fill counts with its high and low; in one with fills, the high may lie before the entry, so only fills and its close do."""
    n = 0
    for c in candles:
        start, stop = int(c["t"]), int(c["t"]) + length
        if stop <= held[0].at or start > end:
            continue
        before = held[n - 1] if n else None
        inside = []
        while n < len(held) and held[n].at < stop:
            inside.append(held[n])
            n += 1
        if before and before.size and not inside:
            for price in (c["h"], c["l"]):
                yield start, price, before.worth(price, long), 0
        for h in inside:
            yield h.at, h.last, h.worth(h.last, long), 0
        now = inside[-1] if inside else before
        if now and now.size:
            yield max(start, held[0].at), c["c"], now.worth(c["c"], long), min(stop, end) - max(start, held[0].at)


def reached(candles: list[Candle], length: int, held: list[Held], long: bool, end: int) -> dict[str, Any] | None:
    """The best and worst result while the trade was open, with their time and price, and the share of time in profit."""
    seen = list(points(candles, length, held, long, end))
    if not seen:
        return None
    best, worst = max(seen, key=lambda p: p[2]), min(seen, key=lambda p: p[2])
    total = sum(p[3] for p in seen)
    return {"bestPrice": best[1], "bestAt": best[0], "bestPnl": max(0, best[2]), "worstPrice": worst[1], "worstAt": worst[0], "worstPnl": min(0, worst[2]),
            "inProfit": sum(p[3] for p in seen if p[2] > 0) / total if total else None}


# ---- Reading candles ----

async def read_candles(pair: str, name: str, start: int, end: int, futures: bool) -> tuple[list[Candle], str | None]:
    """The candles, and who gave them."""
    if settings.COIN_PRICES == "off":
        return [], None
    try:
        found = await candles_of(pair, name, start, end, futures)
    except NoPrices:
        return [], None
    return [{"t": r[0], **dict(zip("ohlc", r[1:]))} for r in found.rows], found.place


async def read_fills(pool: Any, user: str, t: dict[str, Any], opened: int, closed: int) -> list[dict[str, Any]]:
    """The fills this trade was made from. Its key names their market and, on accounts that hold both sides at once, their
    side, so a futures trade never shows the spot orders of the same coin."""
    key = str(t["source_key"] or "").split(":")
    market, side = (key[2], key[4]) if key[0] == "fill" and len(key) > 5 else (t["instrument_type"], None)
    rows = await pool.fetch("""select executed_at, side, price, quantity, fee, closes from trade_fills
        where user_id = $1 and exchange = $2 and symbol = $3 and market = $4 and ($5::text is null or position_side = $5)
          and executed_at >= $6 and executed_at <= $7 order by executed_at, id""", user, t["exchange"], t["symbol"], market, side, from_ms(opened), from_ms(closed))
    return [{"at": to_ms(r["executed_at"]), **{k: r[k] for k in ("side", "price", "quantity", "fee", "closes")}} for r in rows]


def asked_ms(request: Request, name: str) -> int | None:
    text = query_text(request, name)
    return int(text) if text.isdigit() and len(text) <= 14 else None


@router.get("/api/trade-story/{number}/chart")
async def trade_chart(request: Request, number: str, user: str = Depends(viewer)) -> Response:
    """Prices stay in dollars: the page asks with "x-dollars: 1" and converts the amounts itself."""
    trade_id, pool = trade_number(number), request.app.state.pool
    if not trade_id:
        return answer(request, {"error": "Not a trade number."}, 400)
    rows = await pool.fetch(f"select {FIELDS} from trades where id = $1 and user_id = $2", trade_id, user)
    if not rows:
        return answer(request, {"error": "Trade not found"}, 404)
    [t], currency = await prepared(rows, request_clock(request), asked_currency(request))
    now = now_ms()
    opened, closed, futures = t["opened_ms"], t["closed_ms"] if t["closed_ms"] is not None else now, t["instrument_type"] == "futures"
    # The example account's prices are invented, so real candles would not fit them.
    pair = None if user in EXAMPLE_USERS else pair_of(t["symbol"], t["asset"])
    start, end = chart_span(opened, closed)
    end = min(end, now)

    a, b, size = asked_ms(request, "from"), asked_ms(request, "to"), query_text(request, "size")
    if a is not None and b is not None:
        # A part of the chart, in the asked size or the one that suits it.
        a, b = max(a, start), min(b, end)
        if b <= a:
            return answer(request, {"error": "Not a part of this chart."}, 400)
        name = size if size in SIZES and (b - a) / SIZES[size] <= MOST - 1 else size_for(b - a, SHOWN)
        part, _ = await read_candles(pair, name, a // SIZES[name] * SIZES[name], b, futures) if pair else ([], None)
        return answer(request, {"interval": name, "step": SIZES[name], "candles": part})

    fills = await read_fills(pool, user, t, opened, closed)
    name, fine = size_for(end - start, SHOWN), size_for(closed - opened, MOST - 2, FINE)

    async def nothing() -> tuple[list[Candle], None]:
        return [], None

    (candles, place), (close_up, _) = await asyncio.gather(
        read_candles(pair, name, start // SIZES[name] * SIZES[name], end, futures) if pair else nothing(),
        read_candles(pair, fine, opened // FINE[fine] * FINE[fine], closed, futures) if pair and fine != name and query_text(request, "brief") != "1" else nothing())
    # An entry far from the market's prices (typed by hand, demo data, another quote) gets no chart.
    matches = bool(candles) and min(c["l"] for c in candles) * 0.95 <= t["entry_price"] <= max(c["h"] for c in candles) * 1.05
    inverse = "USD_" in t["symbol"] and t["exchange"] in ("binance", "okx", "kucoin")
    held = held_after(fills, abs(t["position_size"]), t["long"], inverse)
    # A closed trade must end with nothing held; otherwise some of its fills are missing.
    known = held is not None and (t["closed_ms"] is None or held[-1].size <= abs(t["position_size"]) * 0.02)
    held = held if known and held else simple_hold(t)
    if t["net"] is not None:
        # Funding and the fee of a forced close are booked apart from the fills: the last point is the trade's own result.
        held[-1] = replace(held[-1], banked=t["net"])
    maths, length = (close_up, FINE[fine]) if close_up else (candles, SIZES[name])
    return answer(request, {
        "matches": matches, "pair": pair, "place": place, "interval": name, "step": SIZES[name], "candles": candles, "start": start, "end": end,
        "sizes": [s for s, one in SIZES.items() if one <= max(HOUR, (end - start) / 12)],
        "fills": [{**f, "quantity": f["quantity"] / f["price"] if inverse else f["quantity"]} for f in fills],
        "held": [{"at": h.at, "size": h.size, "price": h.price, "banked": h.banked} for h in held], "byFill": known,
        "openAt": opened, "closeAt": t["closed_ms"], "entry": t["entry_price"], "exit": t["exit_price"], "long": t["long"],
        "extremes": reached(maths, length, held, t["long"], closed) if matches and maths else None,
    }, currency=currency)
