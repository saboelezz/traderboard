"""What the connected exchange accounts are worth, day by day, and why that changed.

Every reading of an account is kept. Binance's days before the first reading are worked out from the customer's own
trades, fees, funding, deposits and withdrawals (holdings.py), as far back as Binance lists all of them.
"""
import asyncio
import math
import re
from collections import defaultdict
from itertools import pairwise
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .accuracy import ledger_ranges, whole_days
from .answers import answer
from .auth import COIN_EXAMPLES, viewer
from .clock import DAY_MS, iso, now_ms, parse_ms, to_ms, utc_day
from .coverage import rebuild_since
from .currency import NoRates, asked_currency, daily_rates
from .holdings import (CASH, COIN_CONTRACT, FIAT, Event, Snapshot, asset_of, cash, explain, flow_events, future_events, ledger_events, open_profits,
                       proof, reading, rebuild, sides_of, spot_events, trade_events)
from .prices import NoPrices, daily_closes

router = APIRouter()
Row = dict[str, Any]
TOP_COINS = 5
# An example account is connected to nothing: its readings are invented, along with its trades and payments (api-server lib/example-trades.ts).
EXAMPLE_LINKS: list[Row] = [{"exchange": exchange, "market": market, "symbols": "", "history": {}, "created_ms": 0, "synced": None} for exchange, market in (("binance", "spot"), ("bybit", "futures"))]


def account_of(exchange: str, market: str) -> str:
    """Bybit and OKX keep one account for spot and futures; the others have two."""
    return "all" if exchange in ("bybit", "okx") else market


def coins_gone(latest: dict[str, Row], linked: set[str], open_spot: list[Row]) -> list[Row]:
    """Trades that look open though the coin has left Binance: sold for another coin, moved away or withdrawn.
    Only said when every wallet with money in it told us which coins it holds."""
    wallets = [b for b in latest.values() if b["exchange"] == "binance"]
    if "binance:spot" not in linked or len(wallets) < 2 or not all(b["account"] == "futures" or b["total"] < 1 or b["coins"] for b in wallets):
        return []
    have: dict[str, float] = {}
    for c in (c for w in wallets for c in w["coins"]):
        for name in {c["coin"], re.sub("^LD(?=.{2,})", "", c["coin"])}:  # coins in savings are named LDBTC
            have[name] = have.get(name, 0) + c["amount"]
    need: dict[str, dict[str, Any]] = {}
    for t in open_spot:
        size = need.get(t["asset"], {}).get("size", 0) + abs(t["position_size"])
        need[t["asset"]] = {"size": size, "symbol": t["symbol"], "id": t["id"]}
    return [{"asset": asset, "symbol": n["symbol"], "id": n["id"]} for asset, n in need.items() if have.get(asset, 0) < n["size"] / 2]


def balance_history(snapshots: dict[str, list[Snapshot]], steps: dict[tuple[str, str], Row], first: str, last: str) -> Row:
    """The days asked for, why they changed, and what each coin did. `steps` are by exchange and the day they end on."""
    used: dict[str, list[Snapshot]] = {}
    for exchange, all_ in snapshots.items():
        until = [s for s in all_ if s.day <= last]
        if until:
            # A change starts at the last day before the dates, or the first one inside them.
            before = [s for s in until if s.day < first]
            used[exchange] = before[-1:] + [s for s in until if s.day >= first]
    rows, now, parts, coins, dollar = [], {}, {}, {}, 1.0  # one dollar in the currency asked for
    for exchange, (opening, *_) in used.items():
        if opening.day < first:
            now[exchange], parts[exchange], coins[exchange] = steps[(exchange, opening.day)]["end"], *shares(opening, steps[(exchange, opening.day)]["rate"])
    on = {(exchange, s.day): s for exchange, list_ in used.items() for s in list_ if s.day >= first}
    for day in sorted({d for _, d in on}):
        row = dict.fromkeys(("in", "out", "futures", "price", "costs", "other"), 0.0)
        real = True
        for exchange in used:
            if (s := on.get((exchange, day))) is None:
                continue
            step = steps[(exchange, day)]
            real, dollar = real and s.real, step["rate"]
            if exchange in now:
                for name, fields in PARTS.items():
                    row[name] += sum(step[f] for f in fields)
            now[exchange] = step["end"]
            parts[exchange], coins[exchange] = shares(s, step["rate"])
        held: dict[str, float] = defaultdict(float)
        for c in coins.values():
            for coin, usd in c.items():
                held[coin] += usd
        rows.append({"day": day, "total": sum(now.values()), "parts": {k: v for p in parts.values() for k, v in p.items() if abs(v) >= 0.005 * dollar}, "coins": held, **row, "real": real})
    moving = {e: l for e, l in used.items() if len(l) > 1}
    if not moving:
        return {"days": top_coins(rows, dollar), "change": None, "coins": []}
    sums, by_coin = dict.fromkeys(("in", "out", "result", "fee", "funding", "forced", "cost", "price", "other"), 0.0), defaultdict(lambda: defaultdict(float))
    for exchange, (_, *rest) in moving.items():
        for s in rest:
            step = steps[(exchange, s.day)]
            for k in sums:
                sums[k] += step[k]
            for coin, moved in step["coins"].items():
                for k, v in moved.items():
                    by_coin[coin][k] += v
    ends = {}
    for name, at in (("start", 0), ("end", -1)):
        amounts, usd = defaultdict(float), defaultdict(float)
        for exchange, list_ in used.items():
            s = list_[at]
            for (_, coin), n in s.amounts.items():
                amounts[coin] += n
            for coin, v in s.usd.items():
                usd[coin] += v * steps[(exchange, s.day)]["rate"]
        ends[name] = amounts, usd
    start, end = (sum(steps[(e, l[at].day)]["end"] for e, l in used.items()) for at in (0, -1))
    # Money of a wallet that was read for the first time in between was there before.
    start += sum(steps[(e, s.day)]["start"] - steps[(e, before.day)]["end"] for e, l in moving.items() for before, s in pairwise(l))
    return {
        "days": top_coins(rows, dollar),
        "change": {"since": iso(min(l[0].ms for l in moving.values())), "start": start, "end": end, "change": end - start, **sums},
        "coins": sorted(({"coin": coin, **{name: {"amount": ends[name][0].get(coin, 0.0), "usd": ends[name][1].get(coin, 0.0)} for name in ends},
                          **{k: by_coin[coin][k] for k in ("price", "futures", "in", "out", "bought", "sold", "other")}}
                         for coin in {*by_coin, *ends["start"][1], *ends["end"][1]}), key=lambda c: (-abs(c["end"]["usd"]), -abs(c["price"] + c["futures"]))),
    }


PARTS = {"in": ("in",), "out": ("out",), "futures": ("result", "fee", "funding", "forced"), "price": ("price",), "costs": ("cost",), "other": ("other",)}


def shares(s: Snapshot, rate: float) -> tuple[dict[str, float], dict[str, float]]:
    return {k: v * rate for k, v in s.parts.items()}, {k: v * rate for k, v in s.usd.items()}


def top_coins(rows: list[Row], dollar: float) -> list[Row]:
    """The largest coins by name, the rest together, so years of days stay small."""
    most: dict[str, float] = defaultdict(float)
    for r in rows:
        for coin, usd in r["coins"].items():
            most[coin] = max(most[coin], usd)
    top = [c for c, v in sorted(most.items(), key=lambda x: -x[1]) if v >= dollar][:TOP_COINS]
    for r in rows:
        rest = sum(v for c, v in r["coins"].items() if c not in top)
        r["coins"] = {**{c: r["coins"].get(c, 0.0) for c in top}, **({"": rest} if len(most) > len(top) else {})}
    return rows


async def closes(coins: set[str], since: str) -> dict[str, dict[str, float]]:
    """Every coin's price at the end of each day since then. Coins no exchange has a dollar pair for are left out."""
    turn = asyncio.Semaphore(6)

    async def one(coin: str) -> tuple[str, dict[str, float]]:
        async with turn:
            found = await daily_closes(coin + "USDT", parse_ms(since) - 7 * DAY_MS, now_ms())
        # A day without a price keeps the last one.
        out, last = {}, None
        for ms in range(parse_ms(since) - 7 * DAY_MS, now_ms() + DAY_MS, DAY_MS):
            last = found.get(utc_day(ms), last)
            if last is not None:
                out[utc_day(ms)] = last
        return coin, out
    return dict(await asyncio.gather(*(one(c) for c in sorted(coins) if c != CASH and re.fullmatch("[A-Z0-9]{2,15}", c))))


async def history(pool: Any, user: str, links: list[Row], readings: list[Row]) -> Row:
    """Everything known of the customer's accounts: `snapshots` by exchange, the `events` between them, and open positions."""
    by_day: dict[tuple[str, str], list[Row]] = defaultdict(list)
    for r in readings:
        by_day[(r["exchange"], r["day"])].append(r)
    snapshots: dict[str, list[Snapshot]] = defaultdict(list)
    seen: dict[str, Row] = {}  # a MetaTrader account whose report ends earlier than another's still holds its last balance
    for (exchange, day), rows in sorted(by_day.items(), key=lambda x: x[0][1]):
        if exchange == "metatrader":
            seen |= {r["account"]: r for r in rows}
            rows = by_day[(exchange, day)] = list(seen.values())
        snapshots[exchange].append(reading(exchange, day, rows))
    invented = user in COIN_EXAMPLES  # every day is there already, and no real price fits
    # MetaTrader tells its balance (the coins) and its worth (the total): what open trades stand at is the difference.
    floating = {s.ms: {("all", CASH, CASH): (up, up)} for s in snapshots.get("metatrader", ()) if (up := s.total - sum(c["usd"] for r in by_day[("metatrader", s.day)] for c in r["coins"]))}
    since, why = rebuild_since(links, now_ms()) if "binance" in snapshots and not invented else (None, "")
    first = snapshots["binance"][0] if "binance" in snapshots else None
    if first and since and since >= first.day:
        since = None
    oldest = min([l[0].day for l in snapshots.values() if l] + ([since] if since else []))
    start = parse_ms(oldest)
    flows, spot, futures, trades = (([{**r, "ms": to_ms(r["at"])} for r in rows]) for rows in await asyncio.gather(
        pool.fetch("""select exchange, wallet, at, kind, via, coin, amount, usd, symbol from account_flows
            where user_id = $1 and at >= to_timestamp($2) and kind not in ('liquidation', 'adl')""", user, start / 1000),
        pool.fetch("""select exchange, symbol, asset, side, quantity, price, fee, fee_in_coin, executed_at as at from trade_fills
            where user_id = $1 and market <> 'futures' and fill_key not like 'left:%' and executed_at >= to_timestamp($2)""", user, start / 1000),  # coins that left are in the flows
        pool.fetch("""select exchange, symbol, asset, side, position_side, quantity, price, fee, pnl, executed_at as at from trade_fills
            where user_id = $1 and market = 'futures' and exchange = 'binance' order by executed_at, id""", user),
        pool.fetch("""select exchange, case when exchange = 'metatrader' then symbol else asset end as asset, realized_pnl, fees, closed_at as at from trades where user_id = $1 and not is_open and closed_at >= to_timestamp($2)
            and realized_pnl is not null and exchange <> 'binance' and instrument_type not ilike '%spot%' and instrument_type <> 'margin'""", user, start / 1000)))
    for t in trades:
        t["closed_ms"] = t["ms"]
    if invented:
        spot = sides_of(await pool.fetch("""select exchange, symbol, asset, position_size, entry_price, exit_price, fees, is_open, timestamp, closed_at from trades
            where user_id = $1 and instrument_type = 'spot' and exchange = 'binance'""", user))

    # The coins whose prices are needed: held, traded, or behind a futures position.
    wanted = {cash(f["coin"]) for f in flows if f["coin"] not in FIAT} | {asset_of(f["symbol"]) for f in spot} | {q for f in spot if (q := cash(f["symbol"][len(f["asset"]):])) in ("BTC", "ETH", "BNB")}
    size: dict[str, float] = defaultdict(float)
    for f in futures:
        size[f["symbol"]] += f["quantity"] * (1 if f["side"] == "buy" else -1)
        if f["ms"] >= start:
            wanted.add(asset_of(f["symbol"]))
        elif f["ms"] < start and abs(size[f["symbol"]]) < 1e-9:
            size[f["symbol"]] = 0.0
    wanted |= {asset_of(s) for s, n in size.items() if abs(n) > 1e-9}
    sums = []
    ledger_links = [l for l in links if l["exchange"] == "binance" and l["market"] == "futures"]
    if since and first:
        wanted |= {coin for _, coin in first.amounts}
        if all(l["history"].get("ledgerDone") for l in ledger_links):
            sums = [dict(r) for r in await pool.fetch("""select wallet, coin, sum(amount) as amount, sum(moved) as moved, min(since) as since from (
                select wallet, coin, sum(pnl - fee) as amount, sum(abs(pnl_usd) + abs(fee_usd)) as moved, min(day) as since from ledger_totals where user_id = $1 and exchange = 'binance' group by 1, 2
                union all select wallet, coin, sum(amount), sum(abs(coalesce(usd, 0))), to_char(min(at) at time zone 'UTC', 'YYYY-MM-DD') from account_flows
                  where user_id = $1 and exchange = 'binance' and wallet <> 'account' and kind not in ('liquidation', 'adl') and at <= to_timestamp($2) group by 1, 2) x group by 1, 2""", user, first.ms / 1000)]
            wanted |= {c for s in sums if abs(s["amount"] - first.amounts.get((s["wallet"], c := cash(s["coin"])), 0)) > 1e-6 and c != CASH}
    unpriced: set[str] = set()
    prices: dict[str, dict[str, float]] = {}
    if first and not invented:
        try:
            prices = await closes(wanted, oldest)
        except NoPrices:
            since, why, sums = None, "prices", []

    def price(coin: str, day: str) -> float | None:
        p = prices.get(coin, {}).get(day)
        if p is None:
            unpriced.add(coin)
        return p

    ledger: list[Event] = []
    covered = lambda wallet, day: False
    if since and first:
        covered = whole_days(ledger_ranges(ledger_links)[0])
        ledger = ledger_events(r for r in await pool.fetch("""select exchange, wallet, day, symbol, coin, pnl, fee, pnl_usd, fee_usd from ledger_totals
            where user_id = $1 and exchange = 'binance' and day >= $2 and day < $3""", user, since, first.day) if covered(r["wallet"], r["day"]))
    from_fills = [f for f in futures if f["ms"] >= start and not (first and since and utc_day(f["ms"]) < first.day
                  and covered("coinm" if COIN_CONTRACT.match(f["symbol"]) else "usdm", utc_day(f["ms"])))]
    events = flow_events(flows) + spot_events(spot, price) + ledger + future_events(from_fills) + trade_events(trades)
    opened: dict[int, Any] = {}
    if first:
        moments = [(s.ms, s.day) for s in snapshots["binance"]]
        if since:
            moments += [(ms + DAY_MS - 1, utc_day(ms)) for ms in range(parse_ms(since), parse_ms(first.day), DAY_MS)]
        opened = open_profits(futures, moments, price)
    built: list[Snapshot] = []
    if since and first:
        built = rebuild(first, [e for e in events if e.exchange == "binance"], since, price, opened)
        if not built or built[0].day > since:
            why = "gap"
        snapshots["binance"] = built + snapshots["binance"]
    shown = proof(first, sums, opened.get(first.ms, {}), price) if sums and first else None
    return {"snapshots": snapshots, "events": events, "opened": {"binance": opened, "metatrader": floating}, "why": why, "built": built[0].day if built else None,
            "proof": {**shown, "since": min(s["since"] for s in sums)} if shown else None}


_kept: dict[str, tuple[Any, float, Row]] = {}


async def known(pool: Any, user: str, links: list[Row], readings: list[Row]) -> Row:
    """The history, kept for a few minutes while nothing new was read: changing the dates must not add it all up again."""
    stamp = (max(r["read_ms"] for r in readings), len(readings), tuple((l["exchange"], l["market"], l["synced"]) for l in links))
    had = _kept.get(user)
    if had and had[0] == stamp and now_ms() - had[1] < 10 * 60_000:
        return had[2]
    found = await history(pool, user, links, readings)
    for k in [k for k, v in _kept.items() if now_ms() - v[1] > 10 * 60_000]:
        del _kept[k]
    _kept[user] = (stamp, now_ms(), found)
    return found


def steps_of(h: Row, rate: Any) -> dict[tuple[str, str], Row]:
    """Every step from one day to the next, by exchange and the day it ends on."""
    out: dict[tuple[str, str], Row] = {}
    for exchange, list_ in h["snapshots"].items():
        mine, i = sorted((e for e in h["events"] if e.exchange == exchange), key=lambda e: e.ms), 0
        opened = h["opened"].get(exchange, {})
        while i < len(mine) and list_ and mine[i].ms <= list_[0].ms:
            i += 1
        for n, s in enumerate(list_):
            if n == 0:
                step: Row = {"start": s.total * rate(s.day), "end": s.total * rate(s.day)}
            else:
                j = i
                while j < len(mine) and mine[j].ms <= s.ms:
                    j += 1
                step, i = explain(list_[n - 1], s, mine[i:j], opened, rate), j
            out[(exchange, s.day)] = {**step, "rate": rate(s.day)}
    return out


async def read_accounts(pool: Any, user: str) -> tuple[list[Row], set[str], list[Row]]:
    """The customer's connections, the accounts they cover, and every reading of those and of MetaTrader, whose reports tell the balance without one."""
    links = EXAMPLE_LINKS if user in COIN_EXAMPLES else [
             {**r, "symbols": r["symbols"] or "", "history": r["history"] or {}, "created_ms": to_ms(r["created_at"]), "synced": r["synced_until"]}
             for r in await pool.fetch("select exchange, market, symbols, history, created_at, synced_until from exchange_links where user_id = $1", user)]
    linked = {f"{r['exchange']}:{account_of(r['exchange'], r['market'])}" for r in links}
    rows = await pool.fetch("select exchange, account, day, total, coins, unpriced, read_at from balance_days where user_id = $1 order by day, id", user)
    # Binance's other wallets (Funding, Earn…) are read through its spot connection.
    readings = [{**r, "read_ms": to_ms(r["read_at"])} for r in rows
                if f"{r['exchange']}:{r['account']}" in linked or (r["exchange"] == "binance" and "binance:spot" in linked) or r["exchange"] == "metatrader"]
    return links, linked, readings


async def worth_by_day(pool: Any, user: str) -> dict[str, list[tuple[str, float]]]:
    """What each connected exchange's accounts were worth at the end of each day, in dollars, oldest first."""
    links, _, readings = await read_accounts(pool, user)
    if not readings:
        return {}
    return {exchange: [(s.day, s.total) for s in list_] for exchange, list_ in (await known(pool, user, links, readings))["snapshots"].items() if list_}


@router.get("/api/tba/balance")
async def balance(request: Request, user: str = Depends(viewer)) -> Response:
    first, last = (request.query_params.get(k, "") for k in ("from", "to"))
    if not all(re.fullmatch(r"\d{4}-\d{2}-\d{2}", d, re.ASCII) for d in (first, last)) or first > last:
        return answer(request, {"error": "Give from and to (YYYY-MM-DD)"}, 400)
    pool, currency = request.app.state.pool, asked_currency(request)
    links, linked, readings = await read_accounts(pool, user)
    if not readings:
        return answer(request, {"connected": bool(links), "currency": currency, "gone": [], "accounts": [], "days": [], "coins": [], "change": None, "exact": None})
    h = await known(pool, user, links, readings)
    newest = max(r["day"] for r in readings)
    oldest = min(l[0].day for l in h["snapshots"].values() if l)
    try:
        rates = await daily_rates(currency, oldest, newest)
    except NoRates:
        return answer(request, {"error": "Rates for this currency can't be read right now"}, 503)
    rate = lambda day: rates[min(max(day, oldest), newest)]
    latest = {f"{r['exchange']}:{r['account']}": r for r in readings}
    open_spot = await pool.fetch("""select id, asset, symbol, position_size from trades
        where user_id = $1 and is_open and exchange = 'binance' and instrument_type ilike '%spot%' and asset <> '' and left_to is distinct from 'mine' order by timestamp, id""", user)
    p = h["proof"]
    return answer(request, {
        "connected": True, "currency": currency, "dollar": rate(newest), "gone": coins_gone(latest, linked, open_spot),
        "accounts": [{"id": k, "exchange": r["exchange"], "account": r["account"], "total": r["total"] * rate(r["day"]), "unpriced": r["unpriced"], "readAt": iso(r["read_ms"]),
                      "coins": [{**c, "usd": c["usd"] * rate(r["day"])} for c in r["coins"]]} for k, r in latest.items()],
        **balance_history(h["snapshots"], steps_of(h, rate), first, last),
        "movesKnown": any(r["exchange"] in ("binance", "okx", "kucoin", "metatrader") for r in (*links, *readings)),
        # From when every day is known, what older days wait for, and how the futures wallets compare with the exchange.
        "exact": {"since": oldest, "built": h["built"], "why": h["why"],
                  "proof": {"since": p["since"], "moved": p["moved"] * rate(newest), "off": p["off"] * rate(newest), "percent": max(0, math.floor((1 - p["off"] / p["moved"]) * 1000 + 1e-9) / 10)} if p else None},
    }, currency=currency)
