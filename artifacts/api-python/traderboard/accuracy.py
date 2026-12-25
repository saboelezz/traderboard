"""How accurate the numbers are, measured and not claimed. A futures exchange keeps a ledger of its own with the result
and fee of every single trade. We don't use those lines to build the trades, so they can prove them:

1. each day and contract: the buys and sells we have against the exchange's ledger;
2. each contract: the trades shown on the site against those buys and sells, funding and liquidation costs.

Every dollar that differs in either step counts against the percentage. Differences never cancel out between days or
contracts. What no ledger can prove (spot, files, other exchanges) is said to be unproven.
"""
import asyncio
import math
from collections import defaultdict
from typing import Any, Callable, Iterable

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import DAY_MS, parse_ms, to_ms

router = APIRouter()
Row = dict[str, Any]
SAME_TRADE_MS = 60_000


def whole_days(ranges: Iterable[tuple[str, int, int]]) -> Callable[[str, str], bool]:
    """Whether a wallet's ledger was read for the whole of a day. Ranges that follow each other without a gap are one."""
    merged: list[list[Any]] = []
    for wallet, start, end in sorted(ranges):
        if merged and merged[-1][0] == wallet and start <= merged[-1][2] + 1000:
            merged[-1][2] = max(merged[-1][2], end)
        else:
            merged.append([wallet, start, end])

    def covered(wallet: str, day: str) -> bool:
        t = parse_ms(day)
        return any(w == wallet and a <= t and t + DAY_MS - 1 <= b + 1000 for w, a, b in merged)
    return covered


def accuracy(ledger: Iterable[Row], fills: Iterable[Row], ranges: Iterable[tuple[str, int, int]], shown: dict[str, float], built: dict[str, float]) -> Row:
    """`shown` and `built` are each contract's result after fees and funding: on the site, and from its buys and sells."""
    covered = whole_days(ranges)
    rows: dict[tuple[str, str, str], Row] = defaultdict(lambda: dict.fromkeys(("l_pnl", "l_fee", "l_pnl_usd", "l_fee_usd", "f_pnl", "f_fee", "f_pnl_coin", "f_fee_coin"), 0.0))
    for mark, source, fields in (("l_", ledger, ("pnl", "fee", "pnl_usd", "fee_usd")), ("f_", fills, ("pnl", "fee", "pnl_coin", "fee_coin"))):
        for x in source:
            if covered(x["wallet"], x["day"]):
                row = rows[(x["wallet"], x["day"], x["symbol"])]
                for f in fields:
                    row[mark + f] += x[f]

    compared = different = 0.0
    days: dict[str, bool] = {}
    differences: list[Row] = []
    for (wallet, day, symbol), r in rows.items():
        dollars = abs(r["f_pnl"]) + abs(r["f_fee"]), abs(r["l_pnl_usd"]) + abs(r["l_fee_usd"])
        if wallet == "coinm":
            # Compared in the coin itself: its price moves within the day and would look like a difference.
            coins = abs(r["f_pnl_coin"]) + abs(r["f_fee_coin"])
            price = dollars[0] / coins if coins else dollars[1] / (abs(r["l_pnl"]) + abs(r["l_fee"]) or 1)
            off = (abs(r["f_pnl_coin"] - r["l_pnl"]) + abs(r["f_fee_coin"] - r["l_fee"])) * price
            ours, theirs = (r["f_pnl_coin"] - r["f_fee_coin"]) * price, (r["l_pnl"] - r["l_fee"]) * price
        else:
            off = abs(r["f_pnl"] - r["l_pnl_usd"]) + abs(r["f_fee"] - r["l_fee_usd"])
            ours, theirs = r["f_pnl"] - r["f_fee"], r["l_pnl_usd"] - r["l_fee_usd"]
        size = max(dollars)
        same = off <= max(0.02, size * 0.001)
        compared += size
        different += off
        days[day] = days.get(day, True) and same
        if not same:
            differences.append({"kind": "day", "day": day, "symbol": symbol, "ours": ours, "theirs": theirs})
    if rows:
        for symbol, net in shown.items():
            real = built.get(symbol, 0)
            different += abs(net - real)
            if abs(net - real) > max(0.05, abs(real) * 0.001):
                differences.append({"kind": "trades", "day": None, "symbol": symbol, "ours": net, "theirs": real})
    return {
        # Rounded down to one decimal, so 100 means every dollar agrees. None when no ledger was read.
        "percent": max(0, math.floor((1 - different / compared) * 1000 + 1e-9) / 10) if compared else None,
        "days": len(days), "daysExact": sum(days.values()), "compared": compared, "different": different,
        "from": min(days, default=None), "to": max(days, default=None),
        "differences": sorted(differences, key=lambda d: -abs(d["ours"] - d["theirs"]))[:20],
    }


def wrong_records(trades: list[Row]) -> int:
    """Finished trades without a result or a close time, and trades that look like the one before added twice:
    the same coin, side, size and entry price, opened within a minute."""
    wrong = sum(not t["is_open"] and (t["realized_pnl"] is None or t["closed_ms"] is None) for t in trades)
    trades = sorted(trades, key=lambda t: t["opened_ms"])
    for i, t in enumerate(trades):
        for j in range(i - 1, -1, -1):
            o = trades[j]
            if t["opened_ms"] - o["opened_ms"] > SAME_TRADE_MS:
                break
            alike = all(o[f] == t[f] for f in ("symbol", "direction", "position_size", "entry_price"))
            built = [(x["source_key"] or "").startswith("fill:") for x in (o, t)]
            # Both built from the exchange's own list of buys and sells, one after the other: two real trades.
            both_real = all(built) and o["exchange"] == t["exchange"] and o["closed_ms"] is not None and o["closed_ms"] <= t["opened_ms"]
            if alike and not both_real and not (o["source_key"] and o["source_key"] == t["source_key"]):
                wrong += 1
                break
    return wrong


def ledger_ranges(links: Iterable[Row]) -> tuple[list[tuple[str, int, int]], bool]:
    """Wallet, start and end of every part of the futures ledger that was read, and whether more is still coming.
    `links` are Binance futures connections."""
    ranges: list[tuple[str, int, int]] = []
    busy = False
    for link in links:
        if link["symbols"] and not link["symbols"].startswith("*"):
            continue  # only some contracts are read, so the whole ledger can't be compared
        h = link["history"] or {}
        for wallet in ("usdm", "coinm"):
            files = (h.get("ledger") or {}).get(wallet, [])
            ranges += [(wallet, f["from"], f["to"]) for f in files if f.get("proof")]
            busy = busy or any(f["state"] == "asked" and not f.get("proof") for f in files)
            if h.get("proofFrom") and h.get("ledgerUntil"):
                ranges.append((wallet, parse_ms(h["proofFrom"]), parse_ms(h["ledgerUntil"])))
        # While older trades are still arriving, only what is here can be compared.
        busy = busy or not (h.get("off") or h.get("filesDone"))
    return ranges, busy


@router.get("/api/accuracy")
async def get_accuracy(request: Request, user: str = Depends(viewer)) -> Response:
    pool = request.app.state.pool
    ranges, busy = ledger_ranges(await pool.fetch("select symbols, history from exchange_links where user_id = $1 and exchange = 'binance' and market = 'futures'", user))

    mine = "user_id = $1 and exchange = 'binance'"
    ledger, fills, by_contract, shown, moves, rows = await asyncio.gather(*(pool.fetch(q, user) for q in (
        f"select wallet, day, symbol, pnl, fee, pnl_usd, fee_usd from ledger_totals where {mine}",
        f"""select case when symbol ~ 'USD_(PERP|[0-9]{{6}})$' then 'coinm' else 'usdm' end as wallet, to_char(executed_at at time zone 'UTC', 'YYYY-MM-DD') as day, symbol,
              coalesce(sum(pnl), 0) as pnl, coalesce(sum(fee), 0) as fee, coalesce(sum(pnl / nullif(price, 0)), 0) as pnl_coin, coalesce(sum(fee / nullif(price, 0)), 0) as fee_coin
            from trade_fills where {mine} and market = 'futures' group by 1, 2, symbol""",
        f"select symbol, coalesce(sum(pnl - fee), 0) as net from trade_fills where {mine} and market = 'futures' group by symbol",
        # An open position's opening fee and a trade typed by hand have nothing in the ledger to compare with yet.
        f"""select symbol, coalesce(sum(realized_pnl - fees), 0)::float8 as net from trades where {mine} and instrument_type = 'futures'
            group by symbol having not bool_or(is_open) and not bool_or(source_key is null)""",
        f"select symbol, coalesce(sum(usd), 0) as net from account_flows where {mine} and kind in ('funding', 'liquidation_fee') group by symbol",
        "select exchange, instrument_type, symbol, direction, position_size, entry_price, realized_pnl, timestamp, closed_at, is_open, source_key from trades where user_id = $1",
    )))
    moved = {r["symbol"]: r["net"] for r in moves}
    found = accuracy(ledger, fills, ranges, {r["symbol"]: r["net"] for r in shown}, {r["symbol"]: r["net"] + moved.get(r["symbol"], 0) for r in by_contract})
    trades = [{**r, "opened_ms": to_ms(r["timestamp"]), "closed_ms": to_ms(r["closed_at"]) if r["closed_at"] else None} for r in rows]
    since = min((start for _, start, _ in ranges), default=None)
    proven = 0 if found["percent"] is None else sum(
        t["exchange"] == "binance" and t["instrument_type"] == "futures" and bool(t["source_key"]) and not t["is_open"] and t["opened_ms"] >= since for t in trades)
    wrong = wrong_records(trades)
    return answer(request, {
        **found, "busy": busy, "trades": len(trades), "proven": proven, "wrong": wrong,
        # Share of all trades whose record is complete and not doubled.
        "records": math.floor((1 - min(wrong, len(trades)) / len(trades)) * 1000) / 10 if trades else None,
    }, cache="private, max-age=60")
