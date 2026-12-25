"""What an exchange account held at the end of every day, coin by coin, and what changed it.

Exchanges only say what is held now. Every buy, sell, fee, funding payment, deposit and withdrawal is known though, so
walking back from the first reading gives the days before it. Between two days the change is split so that it always adds up:

    start + money in - money out + futures + coin prices - costs + not explained = end

"Not explained" is what the readings show and our records don't: a missing deposit, for example. It is never hidden.
Dollar coins are one coin here ("$"), because changing USDC into USDT is not recorded anywhere.
"""
import re
from collections import defaultdict
from typing import Any, Callable, Iterable, NamedTuple

from .clock import DAY_MS, parse_ms, to_ms, utc_day

CASH = "$"
DOLLARS = {"USD", "USDT", "USDC", "FDUSD", "BUSD", "TUSD", "USDE", "USDS", "DAI", "USDP"}
FIAT = {"TRY", "EUR", "GBP", "BRL", "SAR", "AED", "QAR", "BHD", "OMR", "AUD", "UAH", "PLN", "RON", "ZAR", "RUB", "NGN", "ARS", "JPY", "MXN", "COP", "CZK", "IDR", "INR", "KZT"}
QUOTES = (*DOLLARS, "BTC", "ETH", "BNB")
COIN_CONTRACT = re.compile(r"^([A-Z0-9]+)USD_(PERP|\d{6})$")
# What an event counts as. "swap" and "trade" change one coin for another; "inner" moves it between two wallets.
IN, OUT, RESULT, FEE, FUNDING, FORCED, COST, SWAP, TRADE, INNER = "in", "out", "result", "fee", "funding", "forced", "cost", "swap", "trade", "inner"
Price = Callable[[str, str], float | None]


class Event(NamedTuple):
    ms: int
    exchange: str
    wallet: str
    coin: str
    amount: float
    usd: float
    kind: str
    asset: str = ""


class Snapshot(NamedTuple):
    """One exchange at one moment. `amounts` are by wallet and coin, `usd` by coin, `parts` by account."""
    day: str
    ms: int
    amounts: dict[tuple[str, str], float]
    usd: dict[str, float]
    parts: dict[str, float]
    real: bool

    @property
    def total(self) -> float:
        return sum(self.parts.values())


def cash(coin: str) -> str:
    return CASH if coin.upper() in DOLLARS else coin.upper()


def wallet_of(account: str) -> str:
    return "usdm" if account == "futures" else "coinm" if account == "COIN-M Futures" else "spot"


def asset_of(symbol: str) -> str:
    """BTC of BTCUSDT and of BTCUSD_PERP."""
    coin = COIN_CONTRACT.match(symbol)
    return coin[1] if coin else next((symbol[:-len(q)] for q in QUOTES if symbol.endswith(q) and len(symbol) > len(q)), symbol)


# ---- What happened ----

def flow_events(flows: Iterable[dict[str, Any]]) -> list[Event]:
    """Rows of account_flows: `ms`, exchange, wallet, kind, via, coin, amount, usd, symbol."""
    out = []
    for f in flows:
        coin, amount, usd = cash(f["coin"]), f["amount"], f["usd"] or 0.0
        if coin in FIAT:  # changed into a dollar coin on arrival
            coin, amount = CASH, usd
        elif coin == CASH:
            usd = amount
        add = lambda wallet, amount, usd, kind: out.append(Event(f["ms"], f["exchange"], wallet, coin, amount, usd, kind, asset_of(f["symbol"] or "")))
        if f["kind"] in ("deposit", "withdrawal"):
            add("spot", amount, usd, IN if amount > 0 else OUT)
        elif f["kind"] == "funding":
            add(f["wallet"], amount, usd, FUNDING)
        elif f["kind"] == "liquidation_fee":
            add(f["wallet"], amount, usd, FORCED)
        elif f["kind"] == "transfer" and not f["via"].startswith(("COIN_SWAP", "CROSS")):
            add(f["wallet"], amount, usd, INNER)
            add("spot", -amount, -usd, INNER)
        elif f["kind"] in ("transfer", "other"):
            add(f["wallet"], amount, usd, SWAP if f["via"].startswith(("COIN_SWAP", "AUTO_EXCHANGE")) else COST)
    return out


def spot_events(fills: Iterable[dict[str, Any]], price: Price) -> list[Event]:
    """Both sides of every spot buy and sell, and its fee."""
    out = []
    for f in fills:
        sign, worth = 1 if f["side"] == "buy" else -1, f["quantity"] * f["price"]
        coin, quote = cash(f["asset"]), cash(f["symbol"][len(f["asset"]):]) if f["symbol"].startswith(f["asset"]) else CASH
        paid = worth
        if quote != CASH:  # bought with BTC, say: the price is kept in dollars
            rate = price(quote, utc_day(f["ms"]))
            quote, paid = (quote, worth / rate) if rate else (CASH, worth)
        out.append(Event(f["ms"], f["exchange"], "spot", coin, sign * f["quantity"], sign * worth, TRADE, coin))
        out.append(Event(f["ms"], f["exchange"], "spot", quote, -sign * paid, -sign * worth, TRADE, coin))
        if f["fee"]:
            out.append(Event(f["ms"], f["exchange"], "spot", coin if f["fee_in_coin"] else CASH, -(f["fee_in_coin"] or f["fee"]), -f["fee"], COST, coin))
    return out


def sides_of(trades: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """The buy and the sell of spot trades whose single orders are not kept: the example account's.
    Half the fee belongs to each, as in artifacts/api-server/src/lib/example-trades.ts."""
    out = []
    for t in trades:
        ends = [("buy", t["timestamp"], t["entry_price"])] + ([] if t["is_open"] else [("sell", t["closed_at"], t["exit_price"])])
        out += [{"ms": to_ms(at), "exchange": t["exchange"], "symbol": t["symbol"], "asset": t["asset"], "side": side, "quantity": t["position_size"], "price": price,
                 "fee": t["fees"] / len(ends), "fee_in_coin": 0.0} for side, at, price in ends]
    return out


def future_events(fills: Iterable[dict[str, Any]]) -> list[Event]:
    """Results and fees of Binance futures from their buys and sells. A coin contract pays in its coin."""
    out = []
    for f in fills:
        coin = COIN_CONTRACT.match(f["symbol"])
        wallet, paid_in, unit = ("coinm", coin[1], f["price"]) if coin else ("usdm", CASH, 1)
        for usd, kind in ((f["pnl"] or 0, RESULT), (-f["fee"], FEE)):
            if usd:
                out.append(Event(f["ms"], f["exchange"], wallet, paid_in, usd / unit, usd, kind, f["asset"]))
    return out


def ledger_events(rows: Iterable[dict[str, Any]]) -> list[Event]:
    """The same from the exchange's own ledger, which also knows the coin each fee was paid in. One row per day."""
    out = []
    for r in rows:
        coin, end = cash(r["coin"]), parse_ms(r["day"]) + DAY_MS - 1
        for amount, usd, kind in ((r["pnl"], r["pnl_usd"], RESULT), (-r["fee"], -r["fee_usd"], FEE)):
            if amount:
                out.append(Event(end, r["exchange"], r["wallet"], coin, amount, amount if coin == CASH else usd, kind, asset_of(r["symbol"])))
    return out


def trade_events(trades: Iterable[dict[str, Any]]) -> list[Event]:
    """Futures results of the other exchanges, from the finished trades."""
    return [Event(t["closed_ms"], t["exchange"], "all", CASH, usd, usd, kind, t["asset"]) for t in trades
            for usd, kind in ((t["realized_pnl"], RESULT), (-t["fees"], FEE)) if usd]


def open_profits(fills: list[dict[str, Any]], moments: list[tuple[int, str]], price: Price) -> dict[int, dict[tuple[str, str, str], tuple[float, float]]]:
    """Profit of the futures positions open at each moment, by wallet, coin and asset: in the coin and in dollars.
    `fills` in time order. A reading counts it as part of the balance, so the days before must too."""
    held: dict[tuple[str, str], list[float]] = defaultdict(lambda: [0.0, 0.0])  # signed size and cost: dollars and coins for a coin contract
    out: dict[int, dict[tuple[str, str, str], tuple[float, float]]] = {}
    i = 0
    for ms, day in sorted(moments):
        while i < len(fills) and fills[i]["ms"] <= ms:
            f = fills[i]
            i += 1
            h, size = held[(f["symbol"], f["position_side"])], f["quantity"] * (1 if f["side"] == "buy" else -1)
            each = 1 / f["price"] if COIN_CONTRACT.match(f["symbol"]) else f["price"]
            if h[0] * size >= 0:
                h[0], h[1] = h[0] + size, h[1] + size * each
            elif abs(size) <= abs(h[0]) * (1 + 1e-9):
                left = max(0.0, 1 + size / h[0])
                h[0], h[1] = (h[0] * left, h[1] * left) if left > 1e-9 else (0.0, 0.0)
            else:  # closed and turned the other way
                h[0], h[1] = h[0] + size, (h[0] + size) * each
        now: dict[tuple[str, str, str], tuple[float, float]] = {}
        for (symbol, _), (size, cost) in held.items():
            asset = asset_of(symbol)
            p = price(asset, day) if size else None
            if not p:
                continue
            if COIN_CONTRACT.match(symbol):
                key, amount, usd = ("coinm", asset, asset), cost - size / p, (cost - size / p) * p
            else:
                key, amount, usd = ("usdm", CASH, asset), size * p - cost, size * p - cost
            had = now.get(key, (0.0, 0.0))
            now[key] = (had[0] + amount, had[1] + usd)
        out[ms] = now
    return out


# ---- The days ----

def reading(exchange: str, day: str, accounts: Iterable[dict[str, Any]]) -> Snapshot:
    """A saved reading: rows of balance_days of one exchange and day (`read_ms`, account, total, coins)."""
    accounts = list(accounts)
    amounts: dict[tuple[str, str], float] = defaultdict(float)
    usd: dict[str, float] = defaultdict(float)
    for a in accounts:
        wallet = wallet_of(a["account"]) if exchange == "binance" else a["account"]
        for c in a["coins"]:
            coin = cash(c["coin"])
            amounts[(wallet, coin)] += c["usd"] if coin == CASH else c["amount"]
            usd[coin] += c["usd"]
        # A wallet that gives only its worth, or whose coins don't add up to it.
        rest = a["total"] - sum(c["usd"] for c in a["coins"])
        if abs(rest) > 1e-9:
            amounts[(wallet, CASH)] += rest
            usd[CASH] += rest
    return Snapshot(day, max(a["read_ms"] for a in accounts), dict(amounts), dict(usd), {f"{exchange}:{a['account']}": a["total"] for a in accounts}, True)


ACCOUNT = {"spot": "binance:spot", "usdm": "binance:futures", "coinm": "binance:COIN-M Futures"}


def days_between(since: str, until: str) -> list[str]:
    """`since` up to the day before `until`."""
    return [utc_day(ms) for ms in range(parse_ms(since), parse_ms(until), DAY_MS)]


def rebuild(first: Snapshot, events: list[Event], since: str, price: Price, opened: dict[int, dict[tuple[str, str, str], tuple[float, float]]]) -> list[Snapshot]:
    """The ends of the days before the first reading, back to `since`. Stops where a wallet would have held less than
    nothing: something before that day is missing. (USD futures can really be below zero: other coins stand for it.)"""
    have: dict[tuple[str, str], float] = defaultdict(float, first.amounts)
    for (wallet, coin, _), (amount, _) in opened.get(first.ms, {}).items():
        have[(wallet, coin)] -= amount
    todo = sorted((e for e in events if e.ms <= first.ms), key=lambda e: e.ms)
    out: list[Snapshot] = []
    for day in reversed(days_between(since, first.day)):
        end = parse_ms(day) + DAY_MS - 1
        while todo and todo[-1].ms > end:
            e = todo.pop()
            have[(e.wallet, e.coin)] -= e.amount
        amounts = {k: v for k, v in have.items() if abs(v) > 1e-9}
        for (wallet, coin, _), (amount, _) in opened.get(end, {}).items():
            amounts[(wallet, coin)] = amounts.get((wallet, coin), 0) + amount
        usd: dict[str, float] = defaultdict(float)
        parts: dict[str, float] = dict.fromkeys({**first.parts, **dict.fromkeys(ACCOUNT.values())}, 0.0)
        short = 0.0
        for (wallet, coin), amount in amounts.items():
            worth = amount * (1 if coin == CASH else price(coin, day) or 0)
            usd[coin] += worth
            parts[ACCOUNT[wallet]] += worth
            if wallet != "usdm":
                short = min(short, worth)
        snapshot = Snapshot(day, end, amounts, dict(usd), parts, False)
        if short < -max(5, 0.005 * abs(snapshot.total)) or snapshot.total < -5:
            break
        out.append(snapshot)
    return out[::-1]


# ---- What changed them ----

BUCKETS = ("in", "out", "result", "fee", "funding", "forced", "cost", "price", "other")


def explain(a: Snapshot, z: Snapshot, events: Iterable[Event], opened: dict[int, dict[tuple[str, str, str], tuple[float, float]]], rate: Callable[[str], float]) -> dict[str, Any]:
    """The change from one moment to the next, in the asked currency. `events` are the ones in between."""
    sums = dict.fromkeys(BUCKETS, 0.0)
    coins: dict[str, dict[str, float]] = defaultdict(lambda: dict.fromkeys(("price", "futures", "in", "out", "bought", "sold", "other"), 0.0))
    amount: dict[str, float] = defaultdict(float)
    known: dict[str, float] = defaultdict(float)  # dollars that events explain, by coin
    # A wallet read for the first time brings its money along: that is no growth.
    joined = {k: v for k, v in z.parts.items() if k not in a.parts}
    came = sum(joined.values()) if a.parts else 0.0
    for e in events:
        r = rate(utc_day(e.ms))
        amount[e.coin] += e.amount
        known[e.coin] += e.usd * r
        if e.kind in (IN, OUT):
            sums[e.kind] += abs(e.usd) * r
            coins[e.coin][e.kind] += abs(e.usd) * r
        elif e.kind in (RESULT, FEE, FUNDING, FORCED):
            sums[e.kind] += e.usd * r
            coins[e.asset or e.coin]["futures"] += e.usd * r
        elif e.kind in (COST, SWAP):
            sums["cost"] += e.usd * r
        elif e.kind == TRADE and e.coin == e.asset:
            coins[e.coin]["bought" if e.amount > 0 else "sold"] += abs(e.usd) * r
    # Open positions gained or lost too.
    for moment, sign in ((z, 1), (a, -1)):
        for (_, coin, asset), (n, usd) in opened.get(moment.ms, {}).items():
            amount[coin] += sign * n
            known[coin] += sign * usd * rate(moment.day)
            sums["result"] += sign * usd * rate(moment.day)
            coins[asset]["futures"] += sign * usd * rate(moment.day)
    ra, rz = rate(a.day), rate(z.day)
    held = [defaultdict(float), defaultdict(float)]
    for s, h in ((a, held[0]), (z, held[1])):
        for (_, coin), n in s.amounts.items():
            h[coin] += n
    for coin in {*a.usd, *z.usd, *known}:
        va, vz, na, nz = a.usd.get(coin, 0.0) * ra, z.usd.get(coin, 0.0) * rz, held[0][coin], held[1][coin]
        each = vz / nz if abs(nz) > 1e-12 else va / na if abs(na) > 1e-12 else 0.0
        off = (nz - na - amount[coin]) * each
        sums["other"] += off
        coins[coin]["other"] += off
        coins[coin]["price"] += vz - va - known[coin] - off
        sums["price"] += vz - va - known[coin] - off
    sums["other"] -= came
    return {**sums, "start": a.total * ra + came, "end": z.total * rz, "coins": coins}


def proof(first: Snapshot, sums: Iterable[dict[str, Any]], opened: dict[tuple[str, str, str], tuple[float, float]], price: Price) -> dict[str, float] | None:
    """The futures wallets added up from their very first day, against what the exchange says they hold.
    `sums` are totals by wallet and coin: `amount`, and `moved`, all of it in dollars without signs."""
    ours: dict[tuple[str, str], float] = defaultdict(float)
    moved = 0.0
    for s in sums:
        ours[(s["wallet"], cash(s["coin"]))] += s["amount"]
        moved += s["moved"]
    if not moved:
        return None
    for (wallet, coin, _), (amount, _) in opened.items():
        ours[(wallet, coin)] += amount
    off = sum(abs(ours[k] - first.amounts.get(k, 0.0)) * (1 if k[1] == CASH else price(k[1], first.day) or 0)
              for k in {*ours, *(k for k in first.amounts if k[0] != "spot")})
    return {"moved": moved, "off": off}
