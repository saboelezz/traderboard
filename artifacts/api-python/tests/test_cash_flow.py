"""The cash flow statement: every column adds up, and starts with what the one before it ended with."""
from pytest import approx

from test_holdings import account, fill, flow as move, one, price
from traderboard.balance import steps_of
from traderboard.cash_flow import CHANGES, flow
from traderboard.clock import DAY_MS, parse_ms
from traderboard.holdings import CASH, flow_events, future_events, open_profits, reading, rebuild, spot_events


def adds_up(c):
    return c["start"] + c["joined"] + c["in"] - c["out"] + sum(c[k] for k in CHANGES[2:]) == approx(c["end"])


def columns(h, *spans, rate=one):
    steps = steps_of(h, rate)
    return [flow(h["snapshots"], steps, h["events"], rate, a, z) for a, z in spans]


def test_columns_add_up_and_follow_each_other():
    fills = [fill("2026-12-03T10:00", "buy", 1, 100), fill("2026-12-04T09:00", "sell", 1, 118, pnl=18, fee=2)]
    events = flow_events([move("2026-12-01T09:00", "deposit", "USDT", 500), move("2026-12-02T09:00", "transfer", "USDT", 200, wallet="usdm", via="TRANSFER"),
                          move("2026-12-04T10:00", "transfer", "USDT", -50, wallet="usdm", via="TRANSFER"), move("2026-12-04T11:00", "withdrawal", "USDT", -30)]) + \
        spot_events([fill("2026-12-02T10:00", "buy", 2, 105, fee=1)], price) + future_events(fills)
    first = reading("binance", "2026-12-04", [account("spot", 289, [("BTC", 2, 180), ("USDT", 109, 109)]), account("futures", 166, [("USDT", 166, 166)])])
    ends = [(parse_ms(f"2026-12-0{n}") + DAY_MS - 1, f"2026-12-0{n}") for n in range(1, 4)]
    opened = {**open_profits(fills, ends, price), first.ms: {}}
    h = {"snapshots": {"binance": [*rebuild(first, events, "2026-12-01", price, opened), first]}, "events": events, "opened": {"binance": opened}}
    a, b, whole = columns(h, ("2026-12-02", "2026-12-03"), ("2026-12-04", "2026-12-04"), ("2026-12-02", "2026-12-04"))
    assert all(c["known"] and c["joined"] == approx(0) and adds_up(c) for c in (a, b, whole))
    assert (a["start"], b["start"], whole["end"]) == (approx(500), approx(a["end"]), approx(455))
    assert (whole["toFutures"], whole["toSpot"], whole["out"], whole["fee"], whole["cost"]) == (200, 50, 30, -2, -1)
    assert all(a[k] + b[k] == approx(whole[k]) for k in (*CHANGES, "toFutures", "toSpot"))
    assert a["low"] <= a["average"] <= a["high"] and whole["high"] == approx(max(a["high"], b["high"]))
    for c in (a, b, whole):
        for side in ("start", "end"):
            assert sum(x[side] for x in c["accounts"]) == approx(c[side]) == sum(x.get(side, 0) for x in c["coins"])
        coins = {x["coin"]: x for x in c["coins"]}
        assert sum(x.get("price", 0) for x in coins.values()) == approx(c["price"])
        assert sum(x.get("futures", 0) for x in coins.values()) == approx(c["result"] + c["fee"] + c["funding"] + c["forced"])
    btc = {x["coin"]: x for x in whole["coins"]}["BTC"]
    assert (btc["bought"], btc["endAmount"], btc["futures"], btc["price"]) == (210, 2, approx(16), approx(-30))


def test_what_is_not_known_is_left_out():
    first, later = (reading("binance", day, [account("spot", n, [("USDT", n, n)], day)]) for day, n in (("2026-12-03", 100), ("2026-12-04", 130)))
    h = {"snapshots": {"binance": [first, later]}, "events": [], "opened": {}}
    never, begins, next_, whole = columns(h, ("2026-12-01", "2026-12-02"), ("2026-12-02", "2026-12-04"), ("2026-12-05", "2026-12-06"), ("2026-12-03", "2026-12-04"))
    assert (never["start"], never["end"], never["coins"], never["accounts"]) == (None, None, [], [])
    assert (begins["known"], begins["start"], begins["in"], begins["end"]) == (False, None, None, 130) and begins["coins"] == [{"coin": CASH, "end": 130, "endAmount": 130}]
    assert (next_["known"], next_["start"], next_["end"]) == (False, 130, None)  # nothing was read yet
    # The records begin on the first day of the column: that day's balance opens it.
    assert (whole["known"], whole["start"], whole["joined"], whole["end"]) == (True, 100, 0, 130) and adds_up(whole)
    assert columns({"snapshots": {}, "events": [], "opened": {}}, ("2026-12-01", "2026-12-02"))[0]["end"] is None


def test_a_metatrader_account_starts_with_nothing_before_its_first_deposit():
    def h(first, exchange="metatrader"):
        days = [reading(exchange, day, [{**account("77", n, [("USD", n, n)], day), "exchange": exchange}]) for day, n in (("2026-12-02", first), ("2026-12-03", first + 480))]
        events = flow_events([{**move("2026-12-02T09:00", "deposit", "USD", 500), "exchange": exchange}])
        return {"snapshots": {exchange: days}, "events": events, "opened": {}}
    never, c = columns(h(0), ("2026-11-01", "2026-11-30"), ("2026-12-01", "2026-12-31"))
    assert (c["known"], c["start"], c["in"], c["end"]) == (True, 0, 500, 480) and adds_up(c) and never["end"] is None
    # A balance from before the report, or an exchange that was read for the first time, stays unknown.
    assert [columns(x, ("2026-12-01", "2026-12-31"))[0]["start"] for x in (h(70), h(0, "bybit"))] == [None, None]


def test_an_account_connected_later_has_a_line_of_its_own():
    r = lambda exchange, day, total, name="all": {**account(name, total, [("USDT", total, total)], day), "exchange": exchange}
    snapshots = {"bybit": [reading("bybit", "2026-12-01", [r("bybit", "2026-12-01", 1000)]), reading("bybit", "2026-12-03", [r("bybit", "2026-12-03", 1010), r("bybit", "2026-12-03", 70, "Earn")])],
                 "okx": [reading("okx", "2026-12-02", [r("okx", "2026-12-02", 500)]), reading("okx", "2026-12-03", [r("okx", "2026-12-03", 505)])]}
    c, = columns({"snapshots": snapshots, "events": [], "opened": {}}, ("2026-12-02", "2026-12-03"))
    assert (c["start"], c["joined"], c["other"], c["end"]) == (1000, 570, 15, 1585) and adds_up(c)
