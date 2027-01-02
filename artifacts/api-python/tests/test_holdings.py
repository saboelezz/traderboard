"""The balance, worked out day by day from trades, fees, deposits and withdrawals, and why it changed."""
from datetime import datetime

import pytest

from traderboard.balance import balance_history, history, read_accounts, steps_of, top_coins
from traderboard.clock import DAY_MS, from_ms, parse_ms
from traderboard.coverage import rebuild_since
from traderboard.holdings import (CASH, asset_of, explain, flow_events, future_events, ledger_events, open_profits, proof, reading, rebuild,
                                  sides_of, spot_events, trade_events)
from traderboard.positions import example_prices

HOUR = 3_600_000
PRICES = {"BTC": {"2026-12-01": 100, "2026-12-02": 110, "2026-12-03": 120, "2026-12-04": 90}, "ETH": {f"2026-12-0{n}": 10 for n in range(1, 5)}}
price = lambda coin, day: PRICES.get(coin, {}).get(day)
one = lambda day: 1.0


def flow(at, kind, coin, amount, usd=None, wallet="account", via="crypto", symbol=None):
    return {"ms": parse_ms(at), "exchange": "binance", "wallet": wallet, "kind": kind, "via": via, "coin": coin, "amount": amount, "usd": amount if usd is None else usd, "symbol": symbol}


def fill(at, side, quantity, price, symbol="BTCUSDT", fee=0.0, **more):
    return {"ms": parse_ms(at), "exchange": "binance", "symbol": symbol, "asset": asset_of(symbol), "side": side, "position_side": "", "quantity": quantity, "price": price,
            "fee": fee, "fee_in_coin": 0.0, "pnl": None, **more}


def account(name, total, coins, at="2026-12-04T12:00"):
    return {"exchange": "binance", "account": name, "read_ms": parse_ms(at), "total": total, "coins": [{"coin": c, "amount": n, "usd": usd} for c, n, usd in coins]}


def adds_up(s):
    return s["start"] + s["in"] - s["out"] + sum(s[k] for k in ("result", "fee", "funding", "forced", "cost", "price", "other")) == pytest.approx(s["end"])


def test_walking_back_from_a_reading_gives_the_days_before_it():
    events = flow_events([flow("2026-12-02T09:00", "deposit", "USDT", 500), flow("2026-12-04T09:00", "withdrawal", "USDC", -100)]) + \
        spot_events([fill("2026-12-03T10:00", "buy", 2, 115, fee=1)], price)
    first = reading("binance", "2026-12-04", [account("spot", 349, [("BTC", 2, 180), ("USDT", 169, 169)]), account("Funding", 0, [])])
    days = rebuild(first, events, "2026-12-01", price, {})
    assert [(d.day, d.total) for d in days] == [("2026-12-01", 0), ("2026-12-02", 500), ("2026-12-03", 509)]
    assert days[2].usd == {"BTC": 240, CASH: 269} and not days[0].real
    steps = steps_of({"snapshots": {"binance": [*days, first]}, "events": events, "opened": {}}, one)
    bought = steps[("binance", "2026-12-03")]
    assert (bought["price"], bought["cost"], bought["other"]) == (10, -1, 0) and bought["coins"]["BTC"]["bought"] == 230
    assert all(adds_up(s) for (_, day), s in steps.items() if day != "2026-12-01")
    h = balance_history({"binance": [*days, first]}, steps, "2026-12-02", "2026-12-31")
    c = h["change"]
    assert (c["start"], c["in"], c["out"], c["cost"], c["price"], c["other"], c["end"]) == (0, 500, 100, -1, -50, 0, 349) and adds_up(c)
    assert [d["total"] for d in h["days"]] == [500, 509, 349] and [x["coin"] for x in h["coins"]] == ["BTC", CASH]


def test_a_missing_record_stops_the_walk_or_is_named():
    # 300 left on the 3rd, but nothing says where it came from.
    events = flow_events([flow("2026-12-03T09:00", "deposit", "USDT", 900)])
    first = reading("binance", "2026-12-04", [account("spot", 600, [("USDT", 600, 600)])])
    assert [d.day for d in rebuild(first, events, "2026-12-01", price, {})] == ["2026-12-03"]
    later = reading("binance", "2026-12-05", [account("spot", 650, [("USDT", 650, 650)], "2026-12-05T12:00")])
    s = explain(first, later, [], {}, one)
    assert (s["other"], s["price"]) == (50, 0) and adds_up(s)


def test_a_wallet_read_for_the_first_time_joins_in_the_shown_currency():
    first = reading("binance", "2026-12-04", [account("spot", 500, [("USDT", 500, 500)])])
    later = reading("binance", "2026-12-05", [account("spot", 500, [("USDT", 500, 500)], "2026-12-05T12:00"), account("futures", 1000, [("USDT", 1000, 1000)], "2026-12-05T12:00")])
    s = explain(first, later, [], {}, lambda day: 3.75)
    assert (s["start"], s["other"], s["end"]) == (5625, 0, 5625) and adds_up(s)


def test_futures_wallets_and_open_positions():
    fills = [fill("2026-12-01T10:00", "buy", 1, 100), fill("2026-12-03T10:00", "sell", 1, 118, pnl=18, fee=2),
             fill("2026-12-01T11:00", "sell", 200, 100, "BTCUSD_PERP"), fill("2026-12-04T10:00", "buy", 200, 90, "BTCUSD_PERP", pnl=20)]
    fills.sort(key=lambda f: f["ms"])
    ends = [(parse_ms(f"2026-12-0{n}") + DAY_MS - 1, f"2026-12-0{n}") for n in range(1, 5)]
    opened = open_profits(fills, ends, price)
    assert opened[ends[1][0]][("usdm", CASH, "BTC")] == (10, 10)
    assert opened[ends[1][0]][("coinm", "BTC", "BTC")][1] == pytest.approx(-20) and opened[ends[3][0]] == {}
    turned = open_profits([fill("2026-12-01", "buy", 1, 100), fill("2026-12-02", "sell", 3, 110)], ends[1:2], lambda c, d: 100)
    assert turned[ends[1][0]][("usdm", CASH, "BTC")] == (20, 20)
    result, fee, coin = future_events(fills)
    assert (result.usd, fee.usd, coin.wallet, coin.coin) == (18, -2, "coinm", "BTC") and coin.amount == pytest.approx(20 / 90)
    first = reading("binance", "2026-12-04", [account("spot", 50, [("USDT", 50, 50)]), account("futures", 116, [("USDT", 116, 116)]), account("COIN-M Futures", 90 * (1 + 20 / 90), [("BTC", 1 + 20 / 90, 110)])])
    opened[first.ms] = {}
    moves = flow_events([flow("2026-12-02T08:00", "transfer", "USDT", 60, wallet="usdm", via="TRANSFER")])
    events = moves + future_events(fills)
    days = rebuild(first, events, "2026-12-01", price, opened)
    # The profit of an open position belongs to the days it was open.
    assert [round(d.total, 6) for d in days] == [250, 250, 246]
    steps = steps_of({"snapshots": {"binance": [*days, first]}, "events": events, "opened": {"binance": opened}}, one)
    assert all(adds_up(s) and abs(s["other"]) < 1e-9 for (_, day), s in steps.items() if day != "2026-12-01")
    assert steps[("binance", "2026-12-02")]["result"] == pytest.approx(-10) and steps[("binance", "2026-12-02")]["price"] == pytest.approx(10)


def test_the_ledger_and_the_check_against_the_exchange():
    rows = [{"exchange": "binance", "wallet": "usdm", "day": "2026-12-01", "symbol": "BTCUSDT", "coin": "USDT", "pnl": 40, "fee": 0, "pnl_usd": 40, "fee_usd": 0},
            {"exchange": "binance", "wallet": "usdm", "day": "2026-12-01", "symbol": "BTCUSDT", "coin": "BNB", "pnl": 0, "fee": 0.01, "pnl_usd": 0, "fee_usd": 6}]
    result, fee = ledger_events(rows)
    assert (result.coin, result.amount, fee.coin, fee.amount, fee.usd, fee.asset) == (CASH, 40, "BNB", -0.01, -6, "BTC")
    first = reading("binance", "2026-12-04", [account("futures", 98, [("USDT", 98, 98)]), account("spot", 7, [("USDT", 7, 7)])])
    sums = [{"wallet": "usdm", "coin": "USDT", "amount": 60, "moved": 500}, {"wallet": "usdm", "coin": "USDC", "amount": 40, "moved": 300}, {"wallet": "coinm", "coin": "BTC", "amount": 0.01, "moved": 200}]
    assert proof(first, sums, {}, price) == {"moved": 1000, "off": pytest.approx(2.9)} and proof(first, [], {}, price) is None


def test_what_the_other_moves_count_as():
    kinds = lambda *a, **k: [(e.wallet, e.coin, e.amount, e.kind) for e in flow_events([flow("2026-12-01", *a, **k)])]
    assert kinds("deposit", "TRY", 400, 10, via="bank") == [("spot", CASH, 10, "in")]
    assert kinds("transfer", "BTC", 1, 100, wallet="coinm", via="DEPOSIT") == [("coinm", "BTC", 1, "inner"), ("spot", "BTC", -1, "inner")]
    assert kinds("transfer", "BTC", 1, 100, wallet="usdm", via="COIN_SWAP_DEPOSIT") == [("usdm", "BTC", 1, "swap")]
    assert kinds("funding", "USDT", -1, wallet="usdm", via="FUNDING_FEE", symbol="ETHUSDT") == [("usdm", CASH, -1, "funding")]
    quote = spot_events([fill("2026-12-01", "buy", 5, 10, "ETHBTC")], price)
    assert [(e.coin, e.amount, e.usd) for e in quote] == [("ETH", 5, 50), ("BTC", -0.5, -50)]


def test_a_trade_without_single_orders_counts_as_its_buy_and_its_sell():
    at = lambda text: from_ms(parse_ms(text))
    t = {"exchange": "binance", "symbol": "BTCUSDT", "asset": "BTC", "position_size": 2.0, "entry_price": 100.0, "exit_price": 115.0, "fees": 1.0, "is_open": False,
         "timestamp": at("2026-12-01T22:00"), "closed_at": at("2026-12-02T03:00")}
    events = spot_events(sides_of([t, {**t, "is_open": True, "closed_at": None, "exit_price": None, "timestamp": at("2026-12-02T05:00")}]), price)
    held = lambda coin, until: sum(e.amount for e in events if e.coin == coin and e.ms <= parse_ms(until))
    assert (held("BTC", "2026-12-02"), held(CASH, "2026-12-02")) == (2, -200.5)  # half the fee so far
    assert (held("BTC", "2026-12-02T04:00"), held(CASH, "2026-12-02T04:00")) == (0, 29)
    assert (held("BTC", "2026-12-03"), held(CASH, "2026-12-03")) == (2, 29 - 201)  # an open trade has paid its whole fee


def test_an_exchange_connected_later_is_not_growth_and_quiet_days_keep_the_last_reading():
    r = lambda exchange, day, total: reading(exchange, day, [{**account("all", total, [("USDT", total, total)], day), "exchange": exchange}])
    snapshots = {"bybit": [r("bybit", "2026-12-01", 1000), r("bybit", "2026-12-03", 1010)], "okx": [r("okx", "2026-12-02", 500), r("okx", "2026-12-03", 500)]}
    steps = steps_of({"snapshots": snapshots, "events": [], "opened": {}}, one)
    h = balance_history(snapshots, steps, "2026-12-01", "2026-12-31")
    assert [d["total"] for d in h["days"]] == [1000, 1500, 1510] and (h["change"]["change"], h["change"]["other"]) == (10, 10)
    late = balance_history(snapshots, steps, "2026-12-03", "2026-12-31")
    assert [d["total"] for d in late["days"]] == [1510] and late["change"]["start"] == 1500
    assert balance_history({"okx": snapshots["okx"][:1]}, steps, "2026-12-01", "2026-12-31")["change"] is None
    # The same days in a currency where a dollar is a small part: nothing is dropped.
    tiny = balance_history(snapshots, steps_of({"snapshots": snapshots, "events": [], "opened": {}}, lambda day: 0.00001), "2026-12-01", "2026-12-31")
    assert len(tiny["days"][-1]["parts"]) == 2 and abs(tiny["days"][-1]["total"] - 0.0151) < 1e-9
    assert balance_history({}, {}, "2026-12-01", "2026-12-31") == {"days": [], "change": None, "coins": []}


def test_what_open_trades_stand_at_is_a_result_and_every_step_adds_up():
    r = lambda day, balance, worth: reading("metatrader", day, [{"exchange": "metatrader", "account": "777", "read_ms": parse_ms(day), "total": worth, "coins": [{"coin": "USD", "amount": balance, "usd": balance}]}])
    list_ = [r("2026-12-01", 1000, 1000), r("2026-12-02", 1500, 1700), r("2026-12-03", 1700, 1700)]
    up = {s.ms: {("all", CASH, CASH): (200, 200)} for s in list_[1:2]}
    events = flow_events([{**flow("2026-12-01T09:00", "deposit", "USD", 500, via="bank"), "exchange": "metatrader"}]) + \
        trade_events([{"exchange": "metatrader", "asset": "XAU", "closed_ms": parse_ms("2026-12-02T10:00"), "realized_pnl": 210, "fees": 10}])
    steps = steps_of({"snapshots": {"metatrader": list_}, "events": events, "opened": {"metatrader": up}}, one)
    second, third = steps[("metatrader", "2026-12-02")], steps[("metatrader", "2026-12-03")]
    assert (second["in"], second["result"], second["other"], third["result"], third["fee"], third["other"]) == (500, 200, 0, 10, -10, 0) and adds_up(second) and adds_up(third)


def test_only_the_largest_coins_have_a_name():
    days = top_coins([{"coins": {f"C{n}": n + 1.0 for n in range(8)}}], 1.0)
    assert list(days[0]["coins"]) == ["C7", "C6", "C5", "C4", "C3", ""] and days[0]["coins"][""] == 6
    # In bitcoin the same money is a small number, and the coins keep their names.
    assert list(top_coins([{"coins": {"BTC": 0.03, "ADA": 0.000001}}], 0.00001)[0]["coins"]) == ["BTC", ""]


def test_how_far_back_binance_can_be_worked_out():
    now = parse_ms("2026-12-24")
    link = lambda market, **history: {"exchange": "binance", "market": market, "symbols": "", "created_ms": parse_ms("2026-12-20"),
                                      "history": {"filesDone": True, "ledgerDone": True, "pairs": {"doneAt": "x"}, "moneyUntil": "2026-12-23T12:00", **history}}
    both = [link("spot"), link("futures")]
    assert rebuild_since(both, now) == ("2026-06-24", "p2p") and rebuild_since(both[:1], now) == (None, "futures") and rebuild_since([], now) == (None, "spot")
    assert rebuild_since([link("spot", moneyRefused=["p2p"]), both[1]], now) == (None, "key")
    assert rebuild_since([link("spot", moneyUntil=None), both[1]], now) == (None, "reading")
    assert rebuild_since([{**both[0], "symbols": "BTCUSDT"}, both[1]], now) == (None, "pairs")
    assert rebuild_since([link("spot", **{"from": "2026-10-01"}), both[1]], now) == ("2026-10-01", "chosen")


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_metatrader_reports_give_a_balance_without_a_connection():
    row = lambda name, day, total: {"exchange": "metatrader", "account": name, "day": day, "read_at": datetime.fromisoformat(day + "T20:00+00:00"), "total": total, "coins": [{"coin": "USD", "amount": total, "usd": total}], "unpriced": []}

    class Pool:
        async def fetch(self, sql, *_):
            return [row("1", "2026-12-01", 100), row("2", "2026-12-02", 50), row("1", "2026-12-03", 120)] if "from balance_days" in sql else []
    links, _, readings = await read_accounts(Pool(), "someone")
    found = (await history(Pool(), "someone", links, readings))["snapshots"]["metatrader"]
    # The report of the second account ends on the 2nd. Its money is still there on the 3rd.
    assert links == [] and [(s.day, s.total) for s in found] == [("2026-12-01", 100), ("2026-12-02", 150), ("2026-12-03", 170)]


@pytest.mark.anyio
async def test_the_example_counts_its_open_coins_at_its_own_invented_prices():
    class Pool:
        async def fetch(self, *_):
            return [{"coins": [{"coin": "XRP", "amount": 800, "usd": 1000}, {"coin": "BTC", "amount": 0, "usd": 0}]}, {"coins": None}]
    assert await example_prices(Pool(), "example") == {"XRP": 1.25}
