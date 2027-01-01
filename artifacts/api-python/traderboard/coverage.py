"""What TraderBoard has of a customer's history, from when, and what is missing and why. Exchanges share some things
for only a few months, so without this a gap looks like a mistake of ours.

Sentences travel in English with their values apart ({"t": ..., "v": {...}}), so the site can show them in any language.
"""
from datetime import datetime, timezone
from typing import Any, Callable

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from .answers import answer
from .auth import viewer
from .clock import DAY_MS, from_ms, iso, now_ms, parse_ms, to_ms, utc_day

router = APIRouter()
Said = dict[str, Any]
# full: all there is; part: something is missing for good; reading: still arriving; refused: the key may not; none: never read.
STATES = ("full", "part", "reading", "refused", "none")
# State, everything from this moment on is here (None: all of it, or nothing), why, and what the customer can do about it.
Finding = tuple[str, int | None, Said, Said | None]

NAMES = {"binance": "Binance", "bybit": "Bybit", "okx": "OKX", "bitget": "Bitget", "kucoin": "KuCoin", "metatrader": "MetaTrader"}
P2P_DAYS = 179  # how far back Binance lists P2P deals (api-server lib/binance-money.ts)
OPENED_YEAR = {"usdm": 2019, "coinm": 2020}  # when Binance opened each futures market
KUCOIN_OPENED = parse_ms("2017-09-01")
OKX_FIRST = parse_ms("2021-02-01")
LEFT_OUT = {
    "binance": [("Earn interest, airdrops and rewards", "Not read yet. The coins themselves are in your balance."),
                ("Options, trading bots and copy trading", "Their trades are not read yet. The money in them is in your balance."),
                ("Transfers between a main account and its sub-accounts", "Not read yet.")],
    "okx": [("P2P and payments to other people", "Not read yet."), ("Earn interest and rewards", "Not read yet."), ("Options and trading bots", "Not read yet.")],
    "kucoin": [("P2P and KuCoin Pay", "Not read yet."), ("Earn interest and rewards", "Not read yet."), ("Trading bots", "Not read yet.")],
    "bybit": [("Deposits, withdrawals, P2P and payments", "Not read yet for Bybit."), ("Futures paid in the coin, and options", "Not read yet for Bybit.")],
    "bitget": [("Deposits, withdrawals, P2P and payments", "Not read yet for Bitget."), ("Futures paid in the coin or in USDC", "Not read yet for Bitget.")],
}


def says(text: str, **values: Any) -> Said:
    return {"t": text, "v": values} if values else {"t": text}


UPLOAD = says("Download the older trades from the exchange as a file and add it on the Import page.")
READ_ALL = says("To read everything, disconnect and connect again without a date or pairs.")
FROM_NOW_ON = says("Nothing can be read before that date. From now on every new one is kept, as long as you stay connected.")
CONNECT = says("Connect again on the Import page and choose everything the key can read.")
STARTED_LATE = says("You chose a start date when you connected, so nothing older was read.")
SOON = says("Reading starts within a minute.")
BINANCE_OLDER = says("The last 3 months are here. Binance is preparing the older years.")
OKX_LIMIT = says("OKX shares nothing from before February 2021 with a key.")


def typed_pairs(link: dict[str, Any]) -> str:
    """Pairs the customer typed. Those we found ourselves are kept with a star in front."""
    return "" if link["symbols"].startswith("*") else link["symbols"]


def okx_quarters(connected: int, since: int) -> int:
    """How many finished quarters there are to read, back to 2021."""
    day = from_ms(connected)
    year, quarter, n = day.year, (day.month - 1) // 3 + 1, 0
    while True:
        quarter -= 1
        if quarter < 1:
            year, quarter = year - 1, 4
        end = datetime(year + quarter // 4, quarter * 3 % 12 + 1, 1, tzinfo=timezone.utc)
        if year < 2021 or to_ms(end) <= since:
            return n
        n += 1


def older_left(link: dict[str, Any], now: int) -> dict[str, Any]:
    """How far reading a connection's older trades has come. Empty when there is nothing left to read."""
    h, connected = link["history"], link["created_ms"]
    if h.get("off"):
        return {}
    since = parse_ms(h["from"]) if h.get("from") else 0
    if link["exchange"] == "okx":
        okx = h.get("okx") or {}
        if okx.get("with") or okx.get("doneAt"):
            return {}
        return {"files": {"read": sum(f["state"] != "asked" for f in okx.get("files", [])), "total": okx_quarters(connected, since)}}
    if link["exchange"] == "kucoin" and link["market"] == "spot":
        kucoin = h.get("kucoin") or {}
        if kucoin.get("doneAt"):
            return {}
        oldest, until = max(KUCOIN_OPENED, since), parse_ms(kucoin["until"]) if kucoin.get("until") else connected
        return {"percent": min(99, max(0, (connected - until) * 100 // max(1, connected - oldest)))}
    if link["exchange"] != "binance":
        return {}
    if link["market"] == "spot":
        pairs, margin, auto = h.get("pairs") or {}, h.get("marginPairs"), not typed_pairs(link)
        reading = margin if margin and not margin.get("doneAt") and (not auto or pairs.get("doneAt")) else None
        if not reading:
            if not auto or pairs.get("again") or pairs.get("doneAt"):
                return {}
            reading = pairs
        return {"percent": min(99, reading["read"] * 100 // reading["total"]) if reading.get("total") else 0}
    if h.get("filesDone") and h.get("ledgerDone"):
        return {}
    files, month = [[*kinds] for part in ("files", "ledger") for kinds in (h.get(part) or {}).values()], utc_day(now)[:7]
    # Binance refused a file this month, so nothing more is asked before the next one.
    refused = any(f["state"] == "refused" and f["to"] and f.get("tries", 1) < 3 and f.get("at") and f["at"][:7] == month for fs in files for f in fs)
    if refused and not any(f["state"] == "asked" for fs in files for f in fs):
        d = from_ms(now)
        return {"waits": datetime(d.year + d.month // 12, d.month % 12 + 1, 1).date().isoformat()}
    return {}


def rebuild_since(links: list[dict[str, Any]], now: int) -> tuple[str | None, str]:
    """The first day Binance's balance can be worked out for, and what stands in the way of older ones (or of any).
    `links` have `created_ms`, symbols and history."""
    spot, futures = (next((l for l in links if l["exchange"] == "binance" and l["market"] == m), None) for m in ("spot", "futures"))
    if not spot or not futures:
        return None, "futures" if spot else "spot"
    if typed_pairs(spot) or typed_pairs(futures):
        return None, "pairs"
    h = spot["history"]
    if any(r in h.get("moneyRefused", ()) for r in ("deposits", "withdrawals", "p2p", "pay")):
        return None, "key"
    fresh = h.get("moneyUntil") and now - parse_ms(h["moneyUntil"]) < 2 * DAY_MS
    if not (fresh or h.get("moneyFirst")) or older_left(spot, now) or older_left(futures, now):
        return None, "reading"
    since, why = spot["created_ms"] - P2P_DAYS * DAY_MS, "p2p"
    for link in (spot, futures):
        chosen = parse_ms(link["history"]["from"]) if link["history"].get("from") else link["created_ms"] if link["history"].get("off") else 0
        if chosen > since:
            since, why = chosen, "chosen"
    return utc_day(since), why


def coverage(links: list[dict[str, Any]], stats: list[dict[str, Any]], now: int) -> dict[str, Any]:
    items: list[dict[str, Any]] = []

    def stat(exchange: str, *what: str) -> dict[str, Any]:
        mine = [s for s in stats if s["exchange"] == exchange and s["what"] in what and s["count"] > 0]
        first, last = [s["first"] for s in mine if s["first"]], [s["last"] for s in mine if s["last"]]
        return {"count": sum(s["count"] for s in mine), "first": min(first) if first else None, "last": max(last) if last else None}

    def put(exchange: str, group: str, name: str, label: str, what: tuple[str, ...], state: str, since: int | None, note: Said, fix: Said | None = None) -> None:
        items.append({"id": f"{exchange}:{name}", "exchange": exchange, "group": group, "name": label, "state": state,
                      "since": None if since is None else utc_day(since), **stat(exchange, *what), "note": note, **({"fix": fix} if fix else {})})

    def trades(link: dict[str, Any], name: str, label: str, what: tuple[str, ...], otherwise: Callable[[], Finding]) -> None:
        """Reasons of the customer's own go before any limit of the exchange: typed pairs, or a chosen start date."""
        h, finding = link["history"], None
        if typed_pairs(link):
            finding = "part", None, says("Only the pairs you typed: {pairs}.", pairs=", ".join(typed_pairs(link).split(",")[:8])), READ_ALL
        elif h.get("from"):
            finding = "part", parse_ms(h["from"]), says("You chose to start on {date}, so nothing older was read.", date=utc_day(parse_ms(h["from"]))), READ_ALL
        elif h.get("off"):
            first = stat(link["exchange"], what[0])["first"]
            finding = "part", parse_ms(first) if first else link["created_ms"], STARTED_LATE, READ_ALL
        put(link["exchange"], "trades", name, label, what, *(finding or otherwise()))

    for exchange in dict.fromkeys(l["exchange"] for l in links):
        own = [l for l in links if l["exchange"] == exchange]
        spot, futures = (next((l for l in own if l["market"] == m), None) for m in ("spot", "futures"))
        read = {"binance": _binance, "okx": _okx, "kucoin": _kucoin, "metatrader": _metatrader}.get(exchange, _others)
        read(own, spot, futures, now, stat, put, trades)
        if not futures and exchange != "metatrader":
            put(exchange, "trades", "futures", "Futures trades", ("usdm", "coinm"), "none", None, says("Futures are not connected."), CONNECT)
        if not spot and exchange != "metatrader":
            put(exchange, "trades", "spot", "Spot trades", ("spot", "margin"), "none", None, says("Spot is not connected."), CONNECT)
        since, note = stat(exchange, "balance")["first"], says("Exchanges do not share old balances, so the history starts on the day you connected.")
        built = rebuild_since(own, now)[0] if exchange == "binance" else None
        if since and built and built < since:
            since, note = built, says("Worked out from your own trades, fees, deposits and withdrawals, as far back as Binance lists all of them.")
        put(exchange, "balance", "balance", "Balance, day by day", ("balance",), "part" if since else "reading", parse_ms(since) if since else None,
            note if since else SOON)
        for label, note in LEFT_OUT.get(exchange, ()):
            put(exchange, "money", label, label, (), "none", None, says(note))

    # Trades from files or typed by hand, for exchanges that are not connected.
    for exchange in dict.fromkeys(s["exchange"] for s in stats):
        mine = stat(exchange, *(what := ("spot", "margin", "usdm", "coinm", "options")))
        if exchange and mine["count"] and not any(l["exchange"] == exchange for l in links):
            put(exchange, "trades", "files", "Trades you added", what, "part", parse_ms(mine["first"]) if mine["first"] else None,
                says("Only what was in your files or typed by hand. New trades do not arrive by themselves."),
                None if exchange in ("manual", "metatrader") else says("Connect this exchange on the Import page to fill the gaps."))
            # A MetaTrader report also tells the deposits, the withdrawals and the balance.
            for group, name, label, what in (("money", "bank", "Deposits and withdrawals", "bank"), ("balance", "balance", "Balance, day by day", "balance")):
                if exchange == "metatrader" and (told := stat(exchange, what))["count"]:
                    put(exchange, group, name, label, (what,), "full", None, says("Everything in your MetaTrader report, up to the day you saved it."))

    starts = [d for i in items for d in (i["first"], i["since"] if i["state"] == "part" else None) if d]
    return {
        "items": items, "start": min(starts, default=None), "today": utc_day(now), "counts": {s: sum(i["state"] == s for i in items) for s in STATES},
        "stopped": [{"exchange": l["exchange"], "market": l["market"], "status": l["status"], "since": l["last_ok"]} for l in links if l["status"] not in ("ok", "waiting")],
    }


def _binance(own: list, spot: dict | None, futures: dict | None, now: int, stat: Callable, put: Callable, trades: Callable) -> None:
    whole = "full", None, says("Every pair was checked, back to your first trade."), None
    if spot:
        h = spot["history"]
        pairs, margin = h.get("pairs") or {}, h.get("margin") or {}
        trades(spot, "spot", "Spot trades", ("spot",), lambda: whole if pairs.get("doneAt") or pairs.get("again") else
               ("reading", None, says("Still looking through every Binance pair: {n}% done.", n=spot["older"].get("percent", 0)), None))
        if margin.get("cross") or margin.get("isolated"):
            trades(spot, "margin", "Margin trades", ("margin",), lambda: whole if (h.get("marginPairs") or {}).get("doneAt") else
                   ("reading", None, says("Still looking through every margin pair."), None))
    if futures:
        h, waits = futures["history"], futures["older"].get("waits")
        for kind, label in (("usdm", "USD futures trades"), ("coinm", "COIN-M futures trades")):
            refused = [f for f in (h.get("files") or {}).get(kind, []) if f["state"] == "refused"]
            if kind == "coinm" and not stat("binance", "coinm")["count"] and (h.get("filesDone") or any(not f["to"] for f in refused)):
                continue  # never used

            def years(missing: list[dict[str, Any]] = [f for f in refused if f["to"]], kind: str = kind) -> Finding:
                since = max((f["to"] for f in missing), default=None)
                if not h.get("filesDone"):
                    return ("reading", since, says("Some older years are still missing: Binance allows only a few history files a month. The rest follows by itself from {date}.", date=waits), None) \
                        if waits else ("reading", None, BINANCE_OLDER, None)
                if missing:
                    names = ", ".join(f"{utc_day(f['from'])} – {utc_day(f['to'])}" for f in missing)
                    return "part", since, says("Binance refused the files of these years: {years}.", years=names), UPLOAD
                return "full", None, says("Everything since Binance opened this market in {year}.", year=str(OPENED_YEAR[kind])), None

            trades(futures, kind, label, (kind,), years)
        state, note = ("part", STARTED_LATE) if h.get("off") else ("full", says("Every year was read.")) if h.get("ledgerDone") else ("reading", BINANCE_OLDER)
        put("binance", "money", "funding", "Funding and liquidations", ("funding",), state, futures["created_ms"] if h.get("off") else None, note)
    if spot:
        h, connected = spot["history"], spot["created_ms"]
        busy = not h.get("off") and now - (parse_ms(h["moneyUntil"]) if h.get("moneyUntil") else 0) > 2 * DAY_MS
        for name, label, what, days, limit in (
            ("pay", "Binance Pay", ("pay",), 540, "Binance shares Pay only for the last 18 months."),
            ("p2p", "P2P deals", ("p2p",), 179, "Binance shares P2P only for the last 6 months."),
            ("crypto", "Crypto deposits and withdrawals", ("crypto",), None, ""), ("bank", "Bank and card", ("bank", "card"), None, ""),
        ):
            state, since, note, fix = "full", None, says("Everything since Binance opened in 2017."), None
            if any(r in h.get("moneyRefused", ()) for r in (("deposits", "withdrawals") if name == "crypto" else what)):
                state, note = "refused", says("Your key is not allowed to read this.")
                fix = says("On Binance, make sure the key has Enable Reading switched on, then press Check now on the Import page.")
            elif h.get("off"):
                state, since, note = "part", connected, STARTED_LATE
            elif busy and not (days and h.get("moneyFirst")):
                state, note = "reading", says("The last 18 months are here. The older years are on their way.") if h.get("moneyFirst") else SOON
            elif days:
                first = stat("binance", *what)["first"]
                state, since, note, fix = "part", min(connected - days * DAY_MS, parse_ms(first) if first else connected), says(limit), FROM_NOW_ON
            put("binance", "money", name, label, what, state, since, note, fix)


def _okx(own: list, spot: dict | None, futures: dict | None, now: int, stat: Callable, put: Callable, trades: Callable) -> None:
    # Two connections with one key: the first reads the files for both.
    main = next((l for l in own if not (l["history"].get("okx") or {}).get("with")), own[0])
    okx, files = main["history"].get("okx") or {}, main["older"].get("files", {"read": 0, "total": 0})
    done, lost = okx.get("doneAt"), [f["quarter"] for f in okx.get("files", []) if f["state"] == "refused"]

    def older() -> Finding:
        if not done:
            return "reading", None, says("The last 3 months are here. {n} of {total} older quarters were read; OKX prepares only some a day.", n=files["read"], total=files["total"]), None
        if lost:
            return "part", None, says("OKX did not give the files of: {quarters}.", quarters=", ".join(lost)), UPLOAD
        return "part", OKX_FIRST, OKX_LIMIT, UPLOAD

    if spot:
        trades(spot, "spot", "Spot and margin trades", ("spot", "margin"), older)
    if futures:
        trades(futures, "futures", "Futures trades", ("usdm", "coinm"), older)
        put("okx", "money", "funding", "Funding and liquidations", ("funding",), "part" if done else "reading", OKX_FIRST if done else None,
            OKX_LIMIT if done else says("The last 3 months are here. Older ones arrive with the older trades."))
    since = (spot or futures)["history"].get("from")
    read = any((l["history"].get("okx") or {}).get("moneyUntil") for l in own)
    put("okx", "money", "crypto", "Crypto deposits and withdrawals", ("crypto",), "reading" if not read else "part" if since else "full",
        parse_ms(since) if since else None, says("Everything OKX lists.") if read else SOON)


def _kucoin(own: list, spot: dict | None, futures: dict | None, now: int, stat: Callable, put: Callable, trades: Callable) -> None:
    if spot:
        kucoin = spot["history"].get("kucoin") or {}
        trades(spot, "spot", "Spot and margin trades", ("spot", "margin"), lambda:
               ("full", None, says("Read week by week back to 2017, as far as KuCoin still lists them."), None) if kucoin.get("doneAt") else
               ("reading", parse_ms(kucoin["until"]) if kucoin.get("until") else spot["created_ms"] - 7 * DAY_MS,
                says("Reading week by week, back to 2017: {n}% done.", n=spot["older"].get("percent", 0)), None))
    if futures:
        trades(futures, "futures", "Futures trades", ("usdm", "coinm"), lambda: ("part", futures["created_ms"] - 89 * DAY_MS, says("KuCoin shares futures trades only for the last 3 months."), FROM_NOW_ON))
    if spot:
        until = parse_ms(kucoin["moneyUntil"]) if kucoin.get("moneyUntil") else 0
        busy = now - until > 2 * DAY_MS
        put("kucoin", "money", "crypto", "Crypto deposits and withdrawals", ("crypto",), "reading" if busy else "part", parse_ms("2019-02-01"),
            says("Read since February 2019.") if not busy else says("Read up to {date} so far.", date=utc_day(until)) if until else SOON)


def _others(own: list, spot: dict | None, futures: dict | None, now: int, stat: Callable, put: Callable, trades: Callable) -> None:
    for link, label, what in ((spot, "Spot trades", ("spot",)), (futures, "Futures trades", ("usdm", "coinm"))):
        if link:
            name = link["exchange"]
            days, note = (729, says("Bybit shares trades only for the last 2 years.")) if name == "bybit" else \
                (89, says("{name} shares trades only for the last 3 months.", name=NAMES.get(name, name)))
            trades(link, link["market"], label, what, lambda since=link["created_ms"] - days * DAY_MS, note=note: ("part", since, note, UPLOAD))


def _metatrader(own: list, spot: dict | None, futures: dict | None, now: int, stat: Callable, put: Callable, trades: Callable) -> None:
    """The add-on sends all that MetaTrader lists, first the history and then each change (api-server routes/metatrader.ts)."""
    accounts = [a for name, a in own[0]["history"].items() if name.startswith("mt:")]
    if not accounts or not all(a["until"] for a in accounts):
        state, note = "reading", says("Your trades arrive as soon as the TraderBoard add-on runs in your MetaTrader.")
    elif any(a["mt"] == 4 for a in accounts):
        state, note = "full", says("MetaTrader 4 sends the period chosen in its Account History tab. Choose All History there to send every trade.")
    else:
        state, note = "full", says("Everything your MetaTrader lists. New trades arrive by themselves while it is open.")
    put("metatrader", "trades", "futures", "Trades", ("usdm", "coinm"), state, None, note)
    put("metatrader", "money", "bank", "Deposits and withdrawals", ("bank",), state, None, note)


async def read_coverage(pool: Any, user: str, now: int) -> dict[str, Any]:
    links = [{**r, "symbols": r["symbols"] or "", "history": r["history"] or {}, "created_ms": to_ms(r["created_at"]), "last_ok": iso(to_ms(r["last_ok_at"])) if r["last_ok_at"] else None}
             for r in await pool.fetch("select exchange, market, status, symbols, history, created_at, last_ok_at from exchange_links where user_id = $1 order by id", user)]
    for link in links:
        link["older"] = older_left(link, now)
    # Contracts paid in the coin are named like BTCUSD_PERP.
    stats = await pool.fetch("""
        select exchange, case when instrument_type = 'futures' then case when symbol ~ 'USD_(PERP|[0-9]{6})$' then 'coinm' else 'usdm' end else instrument_type end as what,
          count(*), min(timestamp) as first, max(coalesce(closed_at, timestamp)) as last from trades where user_id = $1 group by 1, 2
        union all
        select exchange, case when wallet = 'account' then via when kind in ('funding', 'liquidation', 'liquidation_fee', 'adl') then 'funding' else 'other' end,
          count(*), min(at), max(at) from account_flows where user_id = $1 group by 1, 2
        union all
        select exchange, 'balance', count(distinct day), min(day)::timestamp at time zone 'UTC', max(day)::timestamp at time zone 'UTC' from balance_days where user_id = $1 group by 1""", user)
    return coverage(links, [{**s, "first": utc_day(to_ms(s["first"])), "last": utc_day(to_ms(s["last"]))} for s in stats], now)


@router.get("/api/coverage")
async def get_coverage(request: Request, user: str = Depends(viewer)) -> Response:
    return answer(request, await read_coverage(request.app.state.pool, user, now_ms()), cache="no-store")
