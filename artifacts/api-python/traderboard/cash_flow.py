"""The cash flow statement: one column per week, month, quarter or year.

start + joined + in - out + result + fee + funding + forced + cost + price + other = end. `start` is what the column
before it ended with, and `joined` the money of accounts that were read for the first time in between. What the money
in and out was for comes from GET /api/payments; the site puts the two together (pages/CashFlow.tsx).
"""
from collections import defaultdict
from typing import Any, Callable

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .balance import balance_history, known, read_accounts, steps_of
from .clock import now_ms, request_clock, to_ms, utc_day
from .currency import NoRates, asked_currency, daily_rates
from .holdings import INNER, Event, Snapshot
from .periods import add_days, asked_span
from .trades import query_text

router = APIRouter()
Row = dict[str, Any]
Steps = dict[tuple[str, str], Row]
CHANGES = ("in", "out", "result", "fee", "funding", "forced", "cost", "price", "other")
OF_COIN = ("price", "futures", "in", "out", "bought", "sold", "other")


def held(snapshots: dict[str, list[Snapshot]], steps: Steps, first: str, last: str) -> Row | None:
    """What each account and each coin was worth by the last reading between two days. None when there was none."""
    accounts: dict[str, float] = defaultdict(float)
    coins: dict[str, dict[str, float]] = defaultdict(lambda: {"usd": 0.0, "amount": 0.0})
    found = [(e, s) for e, list_ in snapshots.items() if (s := next((s for s in reversed(list_) if first <= s.day <= last), None))]
    for exchange, s in found:
        rate = steps[(exchange, s.day)]["rate"]
        for name, usd in s.parts.items():
            accounts[name] += usd * rate
        for coin, usd in s.usd.items():
            coins[coin]["usd"] += usd * rate
        for (_, coin), n in s.amounts.items():
            coins[coin]["amount"] += n
    return {"total": sum(accounts.values()), "accounts": accounts, "coins": coins} if found else None


def flow(snapshots: dict[str, list[Snapshot]], steps: Steps, events: list[Event], rate: Callable[[str], float], first: str, last: str) -> Row:
    """One column. Without a balance from before it, only what the accounts hold at its end is known."""
    before, now = held(snapshots, steps, "", add_days(first, -1)), held(snapshots, steps, first, last)
    after = held(snapshots, steps, "", last) if now else None
    # A MetaTrader account's report opens with 0 when its first entry is the first deposit: nothing was there before.
    if not before and now and all(e == "metatrader" and abs(l[0].total) < 0.005 for e, l in snapshots.items() if l and l[0].day <= last):
        before = {"total": 0.0, "accounts": {}, "coins": {}}
    # Records that begin on the column's first day open it with what was there that day, so the first column adds up too.
    before = before or held(snapshots, steps, first, first)
    found = balance_history(snapshots, steps, first, last)
    c, days = found["change"], found["days"]
    whole = before is not None and c is not None and bool(days)
    least = 0.005 * (rate(last) if now else 1.0)
    out: Row = {"known": whole, "start": before and before["total"], "end": after and after["total"], "joined": None, **dict.fromkeys(CHANGES),
                "accounts": [], "coins": [], "toFutures": None, "toSpot": None, "high": None, "low": None, "average": None}
    names = {*(before or {}).get("accounts", ()), *(after or {}).get("accounts", ())}
    out["accounts"] = [a for a in ({"id": n, "start": before["accounts"].get(n, 0.0) if before else 0.0, "end": after["accounts"].get(n, 0.0) if after else 0.0} for n in sorted(names))
                       if abs(a["start"]) >= least or abs(a["end"]) >= least]
    moved = {m["coin"]: m for m in found["coins"]} if whole else {}
    for coin in {*moved, *(before or {}).get("coins", ()), *(after or {}).get("coins", ())}:
        a, z = (h["coins"].get(coin, {}) if h else {} for h in (before, after))
        line = {"start": a.get("usd", 0.0), "startAmount": a.get("amount", 0.0), "end": z.get("usd", 0.0), "endAmount": z.get("amount", 0.0),
                **{k: moved[coin][k] if coin in moved else 0.0 for k in OF_COIN}}
        if any(abs(v) >= least for k, v in line.items() if not k.endswith("Amount")):
            out["coins"].append({"coin": coin, **{k: v for k, v in line.items() if v}})  # a coin not named here stood still
    out["coins"].sort(key=lambda m: m["coin"])
    if not whole:
        return out
    totals = [d["total"] for d in days]
    out |= {**{k: c[k] for k in CHANGES}, "joined": c["start"] - before["total"], "high": max(totals), "low": min(totals), "average": sum(totals) / len(totals), "toFutures": 0.0, "toSpot": 0.0}
    for e in events:
        # Each move has two sides; the one of the futures wallet is enough.
        if e.kind == INNER and e.wallet != "spot" and first <= utc_day(e.ms) <= last:
            out["toFutures" if e.amount > 0 else "toSpot"] += abs(e.usd) * rate(utc_day(e.ms))
    return out


@router.get("/api/cash-flow")
async def cash_flow(request: Request, user: str = Depends(viewer)) -> Response:
    pool, currency, clock = request.app.state.pool, asked_currency(request), request_clock(request)
    today, (by, count, first, last) = clock.day(now_ms()), (query_text(request, k) for k in ("by", "count", "from", "to"))
    links, _, readings = await read_accounts(pool, user)
    h = await known(pool, user, links, readings) if readings else {"snapshots": {}, "events": [], "why": ""}
    since = min((l[0].day for l in h["snapshots"].values() if l), default=None)
    paid = await pool.fetchval("select min(at) from account_flows where user_id = $1 and wallet = 'account'", user)
    span = asked_span(by, count, first, last, today, min((d for d in (since, utc_day(to_ms(paid)) if paid else None) if d), default=None))
    if not span:
        return answer(request, {"error": "Those dates can't be used."}, 400)
    rate: Callable[[str], float] = lambda day: 1.0
    if since:
        newest = max(r["day"] for r in readings)
        try:
            rates = await daily_rates(currency, since, newest)
        except NoRates:
            return answer(request, {"error": "Rates for this currency can't be read right now"}, 503)
        rate = lambda day: rates[min(max(day, since), newest)]
    steps, start = steps_of(h, rate) if since else {}, span.columns[0]["from"]
    column = lambda a, z: flow(h["snapshots"], steps, h["events"], rate, a, z)
    return answer(request, {
        "today": today, "by": span.by, "steps": span.steps, "from": start, "to": span.last, "connected": bool(links or readings), "moves": paid is not None,
        # From when every balance is known, and what older days wait for (coverage.py).
        "since": since, "why": h["why"],
        "months": [{**p, **column(p["from"], p["to"])} for p in span.columns],
        "total": {"month": "total", "from": start, "to": span.last, "partial": False, **column(start, span.last)},
    }, currency=currency)
