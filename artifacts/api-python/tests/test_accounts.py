"""What is known of each exchange, how accurate it is, balances, long-open trades and who may see what."""
from types import SimpleNamespace

import pytest
from pytest import approx

from traderboard import auth
from traderboard.accuracy import accuracy, whole_days, wrong_records
from traderboard.balance import account_of, coins_gone
from traderboard.clock import DAY_MS, iso, parse_ms
from traderboard.coverage import coverage, older_left
from traderboard.guide import progress
from traderboard.long_open import long_open

NOW, HOUR = parse_ms("2026-12-24"), 3_600_000


def link(**more):
    l = {"exchange": "binance", "market": "spot", "status": "ok", "symbols": "*BTCUSDT", "created_ms": NOW - DAY_MS, "last_ok": iso(NOW), "history": {}, **more}
    return {**l, "older": more.get("older", older_left(l, NOW))}


def stat(exchange, what, count, first, last):
    return {"exchange": exchange, "what": what, "count": count, "first": first, "last": last}


def look(links, stats=()):
    r = coverage(links, list(stats), NOW)
    return r, {i["id"]: i for i in r["items"]}


# ---- Coverage ----

def test_binance_says_from_when_each_thing_is_known():
    files = [{"from": 1, "to": 2, "state": "done"}]
    r, by = look([link(history={"pairs": {"read": 9, "total": 9, "doneAt": "x"}, "moneyUntil": iso(NOW)}),
                  link(market="futures", symbols="", history={"files": {"usdm": files, "coinm": files}, "filesDone": True, "ledgerDone": True})],
                 [stat("binance", "spot", 14, "2025-02-11", "2026-08-02"), stat("binance", "usdm", 1500, "2021-01-10", "2026-12-18"), stat("binance", "coinm", 500, "2021-03-27", "2026-12-01"),
                  stat("binance", "p2p", 98, "2026-07-08", "2026-12-18"), stat("binance", "pay", 369, "2025-07-01", "2026-12-07"), stat("binance", "crypto", 88, "2019-07-25", "2026-05-11")])
    assert {by[f"binance:{k}"]["state"] for k in ("spot", "usdm", "coinm", "crypto", "funding", "bank")} == {"full"}
    assert (by["binance:p2p"]["state"], by["binance:p2p"]["since"]) == ("part", "2026-06-27")
    assert (by["binance:pay"]["state"], by["binance:pay"]["since"], by["binance:pay"]["count"]) == ("part", "2025-07-01", 369)
    assert by["binance:usdm"]["note"]["v"] == {"year": "2019"}
    assert r["start"] == "2019-07-25" and "binance:margin" not in by and r["counts"]["reading"] == 1  # the balance


def test_binance_still_reading_refused_lists_and_lost_years():
    r, by = look([link(status="bad_key", history={"pairs": {"read": 5, "total": 10}, "moneyUntil": "2021-05-01T00:00:00Z", "moneyRefused": ["pay"]}),
                  link(market="futures", symbols="", history={"filesDone": True, "files": {
                      "usdm": [{"from": parse_ms("2023-01-01"), "to": parse_ms("2024-01-01"), "state": "refused", "tries": 3}], "coinm": [{"from": 0, "to": 0, "state": "refused"}]}})])
    assert (by["binance:spot"]["state"], by["binance:spot"]["note"]["v"]) == ("reading", {"n": 50})
    assert (by["binance:pay"]["state"], by["binance:p2p"]["state"], "v" in by["binance:p2p"]["note"]) == ("refused", "reading", False)
    assert (by["binance:usdm"]["state"], by["binance:usdm"]["since"], by["binance:usdm"]["note"]["v"]) == ("part", "2024-01-01", {"years": "2023-01-01 – 2024-01-01"})
    assert "binance:coinm" not in by  # never opened
    assert r["stopped"] == [{"exchange": "binance", "market": "spot", "status": "bad_key", "since": "2026-12-24T00:00:00.000Z"}]
    _, newest = look([link(history={"moneyFirst": True})])  # the last 18 months come first
    assert [newest[f"binance:{k}"]["state"] for k in ("p2p", "pay", "crypto")] == ["part", "part", "reading"]
    _, waiting = look([link(market="futures", symbols="", history={"files": {"usdm": [{"from": 1, "to": parse_ms("2022-01-01"), "state": "refused", "at": "2026-12-03T00:00:00Z"}]}})])
    assert (waiting["binance:usdm"]["state"], waiting["binance:usdm"]["since"], waiting["binance:usdm"]["note"]["v"]) == ("reading", "2022-01-01", {"date": "2027-01-01"})


def test_a_start_or_pairs_the_customer_chose():
    _, by = look([link(exchange="okx", symbols="", history={"from": "2025-01-01T00:00:00Z"})])
    assert [by[f"okx:{k}"]["state"] for k in ("spot", "futures")] == ["part", "none"] and by["okx:spot"]["since"] == "2025-01-01"
    _, by = look([link(symbols="BTCUSDT,ETHUSDT")])
    assert by["binance:spot"]["note"]["v"] == {"pairs": "BTCUSDT, ETHUSDT"} and "without a date" in by["binance:spot"]["fix"]["t"]
    _, by = look([link(history={"off": True})], [stat("binance", "spot", 3, "2026-12-01", "2026-12-05")])
    assert (by["binance:spot"]["since"], by["binance:crypto"]["since"]) == ("2026-12-01", "2026-12-23")


def test_the_other_exchanges_and_files():
    _, by = look([link(exchange="kucoin", market="futures", symbols=""), link(exchange="bybit", symbols="")],
                 [stat("okx", "spot", 5, "2022-02-02", "2022-03-03"), stat("manual", "spot", 1, "2020-01-01", "2020-01-01")])
    assert by["kucoin:futures"]["since"] == "2026-09-25" and by["bybit:spot"]["state"] == "part"
    assert (by["okx:files"]["since"], by["okx:files"]["last"], by["manual:files"]["count"], "fix" in by["manual:files"]) == ("2022-02-02", "2022-03-03", 1, False)
    assert look([])[0]["items"] == []


def test_how_far_reading_older_trades_has_come():
    left = lambda **h: older_left({"exchange": "okx", "market": "spot", "symbols": "", "created_ms": NOW, "history": h}, NOW)
    # The quarters from the first of 2021 to the third of 2026, or only those after a chosen date.
    assert left() == {"files": {"read": 0, "total": 23}}
    assert left(**{"from": "2026-04-01T00:00:00Z"}, okx={"files": [{"state": "done"}, {"state": "asked"}]}) == {"files": {"read": 1, "total": 2}}
    kucoin = {"exchange": "kucoin", "market": "spot", "symbols": "", "created_ms": NOW, "history": {"kucoin": {"until": iso(NOW - 1000 * DAY_MS)}}}
    assert older_left(kucoin, NOW) == {"percent": 29}


# ---- Accuracy ----

YEAR = [(w, parse_ms("2025-01-01"), parse_ms("2026-01-01")) for w in ("usdm", "coinm")]


def l(day, symbol, pnl, fee, wallet="usdm", price=1):
    return {"wallet": wallet, "day": day, "symbol": symbol, "pnl": pnl, "fee": fee, "pnl_usd": pnl * price, "fee_usd": fee * price}


def f(day, symbol, pnl, fee, wallet="usdm", price=1):
    return {"wallet": wallet, "day": day, "symbol": symbol, "pnl": pnl * price, "fee": fee * price, "pnl_coin": pnl, "fee_coin": fee}


def test_everything_agrees_also_when_the_coins_price_moved_within_the_day():
    a = accuracy([l("2025-02-01", "BTCUSDT", 100, 2), l("2025-02-01", "BTCUSD_PERP", 0.01, 0.001, "coinm", 90_100)],
                 [f("2025-02-01", "BTCUSDT", 100, 2), f("2025-02-01", "BTCUSD_PERP", 0.01, 0.001, "coinm", 90_000)], YEAR, {"BTCUSDT": 98}, {"BTCUSDT": 98})
    assert (a["percent"], a["days"], a["daysExact"], a["differences"]) == (100, 1, 1, [])


def test_differences_lower_it_and_never_cancel_out():
    a = accuracy([l("2025-02-01", "A", 100, 0), l("2025-02-02", "A", -100, 0)], [f("2025-02-01", "A", 110, 0), f("2025-02-02", "A", -110, 0)], YEAR, {}, {})
    assert (a["percent"], a["daysExact"], a["compared"], a["different"]) == (90.9, 0, 220, 20)
    missing = accuracy([l("2025-02-01", "A", 100, 0), l("2025-02-02", "A", 50, 0)], [f("2025-02-01", "A", 100, 0)], YEAR, {}, {})
    assert (missing["percent"], missing["differences"][0]["day"]) == (66.6, "2025-02-02")
    shown = accuracy([l("2025-02-01", "A", 100, 0)], [f("2025-02-01", "A", 100, 0)], YEAR, {"A": 80}, {"A": 100})
    assert (shown["percent"], shown["differences"][0]["kind"]) == (80, "trades")
    assert accuracy([l("2025-02-01", "A", 10_000, 0)], [f("2025-02-01", "A", 9_999, 0)], YEAR, {}, {})["percent"] == 99.9  # never rounded up to 100


def test_only_days_the_ledger_covers_whole():
    d = parse_ms("2025-06-10")
    covered = whole_days([("usdm", d + 2 * DAY_MS + 1, d + 5 * DAY_MS), ("usdm", d + 5, d + 2 * DAY_MS)])
    assert [covered("usdm", f"2025-06-{n}") for n in (10, 11, 12, 14, 15)] == [False, True, True, True, False] and not covered("coinm", "2025-06-12")
    assert accuracy([], [f("2025-02-01", "A", 5, 0)], [], {"A": 5}, {})["percent"] is None


def test_records_that_look_wrong():
    t = lambda at, **more: {"opened_ms": at, "closed_ms": at + 20_000, "is_open": False, "realized_pnl": 1, "exchange": "binance", "symbol": "BTCUSDT", "direction": "long",
                            "position_size": 1, "entry_price": 5, "source_key": None, **more}
    assert wrong_records([t(0), t(60_000), t(200_000)]) == 1  # the second looks like the first
    assert wrong_records([t(0), t(60_001), t(70_000, position_size=2)]) == 0
    assert wrong_records([t(0, source_key="fill:a"), t(20_000, source_key="fill:b")]) == 0  # one after the other: two real trades
    assert wrong_records([t(0, source_key="fill:a"), t(19_999, source_key="fill:b")]) == 1
    assert wrong_records([t(0, closed_ms=None), t(100_000, realized_pnl=None, closed_ms=None), t(200_000, is_open=True, realized_pnl=None, closed_ms=None)]) == 2


# ---- Balance ----

def read(exchange, account, day, total, **more):
    return {"exchange": exchange, "account": account, "day": day, "total": total, "read_ms": parse_ms(day) + 12 * HOUR, **more}


def test_coins_that_left_binance():
    coin = lambda name, amount: {"coin": name, "amount": amount, "usd": 1}
    wallets = {"a": read("binance", "spot", "2026-12-01", 10, coins=[coin("LDBTC", 1)]), "b": read("binance", "Funding", "2026-12-01", 10, coins=[coin("ETH", 1)])}
    trades = [{"asset": a, "symbol": a + "USDT", "position_size": s, "id": i} for i, (a, s) in enumerate([("BTC", 1), ("ETH", 1.5), ("ETH", 1), ("SOL", 1)])]
    assert coins_gone(wallets, {"binance:spot"}, trades) == [{"asset": "ETH", "symbol": "ETHUSDT", "id": 2}, {"asset": "SOL", "symbol": "SOLUSDT", "id": 3}]
    wallets["b"]["coins"] = []  # a wallet that did not say what it holds
    assert coins_gone(wallets, {"binance:spot"}, trades) == []
    assert (account_of("bybit", "spot"), account_of("okx", "futures"), account_of("binance", "spot")) == ("all", "all", "spot")


# ---- Trades open for long ----

def held(id, hours, net, back=30):
    opened = NOW - back * DAY_MS
    return {"id": id, "symbol": "BTCUSDT", "exchange": "binance", "direction": "long", "opened_ms": opened, "closed_ms": opened + int(hours * HOUR), "is_open": False, "net": net}


def still(id, hours):
    return {"id": id, "symbol": "ETHUSDT", "exchange": "binance", "direction": "sell", "opened_ms": NOW - int(hours * HOUR), "closed_ms": None, "is_open": True, "net": None}


def test_trades_open_past_nine_in_ten_winners():
    winners = [held(i, i + 1, 10) for i in range(10)]  # nine in ten closed within 9 hours
    r = long_open([*winners, held(11, 30, -200), held(12, 5, -5), still(100, 9.5), still(101, 8)], NOW)
    assert r["limitHours"] == 9 and r["past"] == {"trades": 2, "wins": 1, "net": -190}
    assert [(t["id"], t["hoursOpen"], t["long"]) for t in r["open"]] == [(100, approx(9.5), False)]
    assert long_open([*winners[1:], still(1, 900)], NOW) == {"limitHours": None, "past": {"trades": 0, "wins": 0, "net": 0}, "open": []}


# ---- The getting-started guide ----

def test_the_guide_is_ready_with_20_wins_and_20_losses_on_10_days():
    def book(wins, losses, days, **first):
        trades = [{"opened_ms": i * HOUR, "closed_ms": i * HOUR + 1, "day": f"2026-11-{i % days + 1:02d}", "net": 5 if i < wins else -5} for i in range(wins + losses)]
        return progress([{**t, **first} if i == 0 else t for i, t in enumerate(trades)])["ready"]

    assert book(20, 20, 10) and not any((book(19, 40, 10), book(40, 19, 10), book(30, 30, 9), book(0, 0, 1)))
    assert not book(20, 20, 10, closed_ms=None) and not book(20, 20, 10, net=0)


# ---- Who may see what ----

@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_the_example_can_be_seen_by_anyone_and_changed_by_nobody():
    async def fresh(_which):
        pass

    def ask(method="GET", **headers):
        return SimpleNamespace(method=method, headers={k.replace("_", "-"): v for k, v in headers.items()}, cookies={}, client=None,
                               app=SimpleNamespace(state=SimpleNamespace(old=SimpleNamespace(fresh_example=fresh))))

    assert await auth.viewer(ask(x_example="1")) == "example" and await auth.viewer(ask(x_example="mt")) == "example-mt"
    for who, request, status in ((auth.viewer, ask("POST", x_example="1"), 403), (auth.signed_in, ask(x_example="1"), 403), (auth.viewer, ask("PUT", x_example="mt"), 403), (auth.signed_in, ask(x_example="mt"), 403), (auth.viewer, ask(), 401),
                                 (auth.viewer, ask(x_example="2"), 401), (auth.viewer, ask(authorization="Bearer a.b.c"), 401)):
        with pytest.raises(auth.Refused) as refused:
            await who(request)
        assert refused.value.status == status
    assert auth.visitor_address(ask(x_forwarded_for="1.2.3.4, 5.6.7.8")) == "1.2.3.4" and auth.visitor_address(ask()) == "unknown"


def test_a_metatrader_report_also_tells_deposits_and_the_balance():
    _, by = look([], [stat("metatrader", "usdm", 9, "2026-02-01", "2026-12-20"), stat("metatrader", "bank", 3, "2026-02-01", "2026-12-01"), stat("metatrader", "balance", 300, "2026-02-01", "2026-12-20")])
    assert (by["metatrader:bank"]["count"], by["metatrader:balance"]["state"], by["metatrader:balance"]["last"]) == (3, "full", "2026-12-20")
    _, by = look([], [stat("metatrader", "usdm", 9, "2026-02-01", "2026-12-20")])
    assert [k for k in by if k.startswith("metatrader")] == ["metatrader:files"]  # a report without them says nothing of them


def test_how_far_reading_older_trades_has_come():
    left = lambda **h: older_left({"exchange": "okx", "market": "spot", "symbols": "", "created_ms": NOW, "history": h}, NOW)
    # The quarters from the first of 2021 to the third of 2026, or only those after a chosen date.
    assert left() == {"files": {"read": 0, "total": 23}}
    assert left(**{"from": "2026-04-01T00:00:00Z"}, okx={"files": [{"state": "done"}, {"state": "asked"}]}) == {"files": {"read": 1, "total": 2}}
    kucoin = {"exchange": "kucoin", "market": "spot", "symbols": "", "created_ms": NOW, "history": {"kucoin": {"until": iso(NOW - 1000 * DAY_MS)}}}
    assert older_left(kucoin, NOW) == {"percent": 29}


# ---- Accuracy ----

YEAR = [(w, parse_ms("2025-01-01"), parse_ms("2026-01-01")) for w in ("usdm", "coinm")]


def l(day, symbol, pnl, fee, wallet="usdm", price=1):
    return {"wallet": wallet, "day": day, "symbol": symbol, "pnl": pnl, "fee": fee, "pnl_usd": pnl * price, "fee_usd": fee * price}


def f(day, symbol, pnl, fee, wallet="usdm", price=1):
    return {"wallet": wallet, "day": day, "symbol": symbol, "pnl": pnl * price, "fee": fee * price, "pnl_coin": pnl, "fee_coin": fee}


def test_everything_agrees_also_when_the_coins_price_moved_within_the_day():
    a = accuracy([l("2025-02-01", "BTCUSDT", 100, 2), l("2025-02-01", "BTCUSD_PERP", 0.01, 0.001, "coinm", 90_100)],
                 [f("2025-02-01", "BTCUSDT", 100, 2), f("2025-02-01", "BTCUSD_PERP", 0.01, 0.001, "coinm", 90_000)], YEAR, {"BTCUSDT": 98}, {"BTCUSDT": 98})
    assert (a["percent"], a["days"], a["daysExact"], a["differences"]) == (100, 1, 1, [])


def test_differences_lower_it_and_never_cancel_out():
    a = accuracy([l("2025-02-01", "A", 100, 0), l("2025-02-02", "A", -100, 0)], [f("2025-02-01", "A", 110, 0), f("2025-02-02", "A", -110, 0)], YEAR, {}, {})
    assert (a["percent"], a["daysExact"], a["compared"], a["different"]) == (90.9, 0, 220, 20)
    missing = accuracy([l("2025-02-01", "A", 100, 0), l("2025-02-02", "A", 50, 0)], [f("2025-02-01", "A", 100, 0)], YEAR, {}, {})
    assert (missing["percent"], missing["differences"][0]["day"]) == (66.6, "2025-02-02")
    shown = accuracy([l("2025-02-01", "A", 100, 0)], [f("2025-02-01", "A", 100, 0)], YEAR, {"A": 80}, {"A": 100})
    assert (shown["percent"], shown["differences"][0]["kind"]) == (80, "trades")
    assert accuracy([l("2025-02-01", "A", 10_000, 0)], [f("2025-02-01", "A", 9_999, 0)], YEAR, {}, {})["percent"] == 99.9  # never rounded up to 100


def test_only_days_the_ledger_covers_whole():
    d = parse_ms("2025-06-10")
    covered = whole_days([("usdm", d + 2 * DAY_MS + 1, d + 5 * DAY_MS), ("usdm", d + 5, d + 2 * DAY_MS)])
    assert [covered("usdm", f"2025-06-{n}") for n in (10, 11, 12, 14, 15)] == [False, True, True, True, False] and not covered("coinm", "2025-06-12")
    assert accuracy([], [f("2025-02-01", "A", 5, 0)], [], {"A": 5}, {})["percent"] is None


def test_records_that_look_wrong():
    t = lambda at, **more: {"opened_ms": at, "closed_ms": at + 20_000, "is_open": False, "realized_pnl": 1, "exchange": "binance", "symbol": "BTCUSDT", "direction": "long",
                            "position_size": 1, "entry_price": 5, "source_key": None, **more}
    assert wrong_records([t(0), t(60_000), t(200_000)]) == 1  # the second looks like the first
    assert wrong_records([t(0), t(60_001), t(70_000, position_size=2)]) == 0
    assert wrong_records([t(0, source_key="fill:a"), t(20_000, source_key="fill:b")]) == 0  # one after the other: two real trades
    assert wrong_records([t(0, source_key="fill:a"), t(19_999, source_key="fill:b")]) == 1
    assert wrong_records([t(0, closed_ms=None), t(100_000, realized_pnl=None, closed_ms=None), t(200_000, is_open=True, realized_pnl=None, closed_ms=None)]) == 2


# ---- Balance ----

def read(exchange, account, day, total, **more):
    return {"exchange": exchange, "account": account, "day": day, "total": total, "read_ms": parse_ms(day) + 12 * HOUR, **more}


def test_coins_that_left_binance():
    coin = lambda name, amount: {"coin": name, "amount": amount, "usd": 1}
    wallets = {"a": read("binance", "spot", "2026-12-01", 10, coins=[coin("LDBTC", 1)]), "b": read("binance", "Funding", "2026-12-01", 10, coins=[coin("ETH", 1)])}
    trades = [{"asset": a, "symbol": a + "USDT", "position_size": s, "id": i} for i, (a, s) in enumerate([("BTC", 1), ("ETH", 1.5), ("ETH", 1), ("SOL", 1)])]
    assert coins_gone(wallets, {"binance:spot"}, trades) == [{"asset": "ETH", "symbol": "ETHUSDT", "id": 2}, {"asset": "SOL", "symbol": "SOLUSDT", "id": 3}]
    wallets["b"]["coins"] = []  # a wallet that did not say what it holds
    assert coins_gone(wallets, {"binance:spot"}, trades) == []
    assert (account_of("bybit", "spot"), account_of("okx", "futures"), account_of("binance", "spot")) == ("all", "all", "spot")


# ---- Trades open for long ----

def held(id, hours, net, back=30):
    opened = NOW - back * DAY_MS
    return {"id": id, "symbol": "BTCUSDT", "exchange": "binance", "direction": "long", "opened_ms": opened, "closed_ms": opened + int(hours * HOUR), "is_open": False, "net": net}


def still(id, hours):
    return {"id": id, "symbol": "ETHUSDT", "exchange": "binance", "direction": "sell", "opened_ms": NOW - int(hours * HOUR), "closed_ms": None, "is_open": True, "net": None}


def test_trades_open_past_nine_in_ten_winners():
    winners = [held(i, i + 1, 10) for i in range(10)]  # nine in ten closed within 9 hours
    r = long_open([*winners, held(11, 30, -200), held(12, 5, -5), still(100, 9.5), still(101, 8)], NOW)
    assert r["limitHours"] == 9 and r["past"] == {"trades": 2, "wins": 1, "net": -190}
    assert [(t["id"], t["hoursOpen"], t["long"]) for t in r["open"]] == [(100, approx(9.5), False)]
    assert long_open([*winners[1:], still(1, 900)], NOW) == {"limitHours": None, "past": {"trades": 0, "wins": 0, "net": 0}, "open": []}


# ---- The getting-started guide ----

def test_the_guide_is_ready_with_20_wins_and_20_losses_on_10_days():
    def book(wins, losses, days, **first):
        trades = [{"opened_ms": i * HOUR, "closed_ms": i * HOUR + 1, "day": f"2026-11-{i % days + 1:02d}", "net": 5 if i < wins else -5} for i in range(wins + losses)]
        return progress([{**t, **first} if i == 0 else t for i, t in enumerate(trades)])["ready"]

    assert book(20, 20, 10) and not any((book(19, 40, 10), book(40, 19, 10), book(30, 30, 9), book(0, 0, 1)))
    assert not book(20, 20, 10, closed_ms=None) and not book(20, 20, 10, net=0)


# ---- Who may see what ----

@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_the_example_can_be_seen_by_anyone_and_changed_by_nobody():
    async def fresh(_which):
        pass

    def ask(method="GET", **headers):
        return SimpleNamespace(method=method, headers={k.replace("_", "-"): v for k, v in headers.items()}, cookies={}, client=None,
                               app=SimpleNamespace(state=SimpleNamespace(old=SimpleNamespace(fresh_example=fresh))))

    assert await auth.viewer(ask(x_example="1")) == "example" and await auth.viewer(ask(x_example="mt")) == "example-mt"
    for who, request, status in ((auth.viewer, ask("POST", x_example="1"), 403), (auth.signed_in, ask(x_example="1"), 403), (auth.viewer, ask("PUT", x_example="mt"), 403), (auth.signed_in, ask(x_example="mt"), 403), (auth.viewer, ask(), 401),
                                 (auth.viewer, ask(x_example="2"), 401), (auth.viewer, ask(authorization="Bearer a.b.c"), 401)):
        with pytest.raises(auth.Refused) as refused:
            await who(request)
        assert refused.value.status == status
    assert auth.visitor_address(ask(x_forwarded_for="1.2.3.4, 5.6.7.8")) == "1.2.3.4" and auth.visitor_address(ask()) == "unknown"
