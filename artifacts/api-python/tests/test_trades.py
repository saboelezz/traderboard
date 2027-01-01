"""Trades typed in by hand, the trades list, one trade's page and chart, days and the Strategy & Assets page."""
import pytest
from pytest import approx

from test_money import UTC, trade
from traderboard.clock import iso, parse_ms, to_ms
from traderboard.currency import places
from traderboard.days import asked_note
from traderboard.rounding import cents, fixed, whole
from traderboard.strategy import asset_move, money_moves
from traderboard.symbols import read_symbol
from traderboard.trade_chart import MOST, SHOWN, chart_span, held_after, reached, simple_hold, size_for
from traderboard.trade_list import asked_trades, by_amount, summary
from traderboard.trade_story import asked_journal, coin_record, compared, reasons
from traderboard.trades import trade_number
from traderboard.typed_trades import problems, row_of, wrong_fields

HOUR, DAY = 3_600_000, 86_400_000


# ---- Trades typed in by hand ----

NOW = parse_ms("2026-12-16T12:00:00Z")
TYPED = {"exchange": "binance", "market": "futures", "side": "long", "symbol": "btc/usdt", "openedAt": "2026-12-10T09:00:00+03:00", "quantity": 0.5, "entryPrice": 40000}
CLOSED = {**TYPED, "closedAt": "2026-12-10T12:30:00+03:00", "exitPrice": 41000}


def test_a_closed_long_works_out_its_result_from_the_prices():
    typed = {**CLOSED, "fees": 12.5, "leverage": 10, "notes": "  waited  "}
    assert wrong_fields(typed) == [] and problems(typed, NOW) == []
    row = row_of(typed)
    assert (row["symbol"], row["asset"], row["direction"], row["realized_pnl"], row["is_open"], row["margin_used"], row["remarks"]) == ("BTCUSDT", "BTC", "buy", 500, False, 2000, "waited")
    assert iso(to_ms(row["timestamp"])) == "2026-12-10T06:00:00.000Z"


def test_a_short_gains_when_the_price_falls_and_the_exchanges_own_result_wins():
    row = row_of({**CLOSED, "side": "short", "exitPrice": 39000})
    assert (row["direction"], row["realized_pnl"]) == ("sell", 500)
    assert row_of({**CLOSED, "pnl": 480.25})["realized_pnl"] == 480.25
    still_open = row_of(TYPED)
    assert (still_open["is_open"], still_open["realized_pnl"], still_open["closed_at"]) == (True, None, None)


@pytest.mark.parametrize("change, code", [
    ({"closedAt": "2026-12-10T05:00:00Z", "exitPrice": 1}, "closeBeforeOpen"), ({"exitPrice": 41000}, "closeMissing"), ({"closedAt": "2026-12-10T10:00:00Z"}, "exitMissing"),
    ({"openedAt": "2026-12-17T12:00:00Z"}, "future"), ({"openedAt": "2008-06-01T00:00:00Z"}, "tooOld"), ({"market": "spot", "side": "short"}, "spotShort"),
    ({"market": "spot", "leverage": 5}, "spotLeverage"), ({"pnl": 10}, "pnlOpen"), ({"symbol": "<b>"}, "symbol")])
def test_mistakes_are_named(change, code):
    assert problems({**TYPED, **change}, NOW) == [code]


@pytest.mark.parametrize("change", [{"quantity": 0}, {"entryPrice": -1}, {"fees": -2}, {"leverage": 0.5}, {"leverage": None}, {"symbol": ""}, {"market": "options"}, {"extra": 1},
                                    {"openedAt": "yesterday"}, {"openedAt": "2026-12-10T09:00:00"}, {"openedAt": "2026-02-31T09:00:00Z"}, {"quantity": True}, {"quantity": float("nan")}, {"notes": "x" * 1001}])
def test_the_shape_is_checked_before_the_sense(change):
    assert wrong_fields({**TYPED, **change})
    assert wrong_fields(None) and wrong_fields([])


@pytest.mark.parametrize("raw, exchange, symbol, coin", [
    ("btc/usdt", "binance", "BTCUSDT", "BTC"), ("BTC-USDT-SWAP", "okx", "BTCUSDT", "BTC"), ("BTCUSDT PERPETUAL", "binance", "BTCUSDT", "BTC"), ("BTC-USD_UM-261225", "okx", "BTC-USD-261225", "BTC"),
    ("ETHBTC", "binance", "ETHBTC", "ETH"), ("GBPEUR", "manual", "GBPEUR", "GBPEUR"), ("XAUUSD", "manual", "XAUUSD", "XAU"), ("USDT", "binance", "USDT", "USDT"), ("BTCUSD_PERP", "binance", "BTCUSD", "BTC")])
def test_names_of_what_was_traded(raw, exchange, symbol, coin):
    assert read_symbol(raw, exchange) == (symbol, coin)


def test_only_real_trade_numbers():
    assert trade_number("12") == 12
    assert not any(trade_number(x) for x in ("0", "-1", "1.5", "x", "", "99999999999", "2147483648", "١"))


# ---- The list ----

def test_filters_become_conditions_and_nonsense_is_refused():
    where, values = asked_trades({"result": "won", "pnlMin": "-5.5", "asset": " so_l ", "tags": "FOMO, ,Plan", "dateTo": "2026-01-31", "direction": "short"}, "u", UTC)
    assert values[0] == "u" and -5.5 in values and "SO_L" in values and ["FOMO", "Plan"] in values
    assert all(f"${i + 1}" in where for i in range(len(values))) and "SO_L" not in where and "?" not in where
    assert "not exists (select from trade_tags" in asked_trades({"tagged": "no"}, "u", UTC)[0]
    for bad in ({"tagged": "x"}, {"result": "x"}, {"pnlMin": "abc"}, {"pnlMin": "nan"}, {"valueMax": "1e999"}, {"dateFrom": "2026-02-31"}, {"held": "won"}):
        assert asked_trades(bad, "u", UTC) is None


def listed(*nets, **more):
    return [trade(f"2026-12-0{i + 1}T10:00", 60, n, asset="BTC", is_open=n is None, leverage=1, **more) for i, n in enumerate(nets)]


def test_the_summary_counts():
    s = summary(listed(100, -30, None))
    assert {k: s["stats"][k] for k in ("totalTrades", "closedTrades", "openTrades", "winners", "losers", "netPnl", "totalFees", "winRate", "avgWin", "avgLoss")} == {
        "totalTrades": 3, "closedTrades": 2, "openTrades": 1, "winners": 1, "losers": 1, "netPnl": 70, "totalFees": 2, "winRate": 50, "avgWin": 100, "avgLoss": -30}
    assert summary([])["stats"] is None


def test_totals_in_bitcoin_keep_their_decimals():
    small = listed(0.002, -0.0005, fees=0.0001)
    assert [summary(small, decimals)["stats"]["netPnl"] for decimals in (places("USD"), places("BTC"), places("XAU"))] == [0, 0.0015, 0.0015]
    assert summary(small, places("BTC"))["stats"]["totalFees"] == 0.0002


def test_shown_amounts_decide_the_order():
    trades = [{"id": 1, "net": 5}, {"id": 2, "net": None}, {"id": 3, "net": -2}, {"id": 4, "net": 5}]
    assert [t["id"] for t in by_amount(trades, "net", True)] == [1, 4, 3, 2]
    assert [t["id"] for t in by_amount(trades, "net", False)] == [3, 1, 4, 2]


def test_rounding():
    assert (fixed(0.25, 1), fixed(-0.25, 1), fixed(3, 1), whole(2.5), whole(-2.5), cents(1.005), cents(0.000123456, 8)) == ("0.3", "-0.3", "3.0", 3, -2, 1.0, 0.00012346)


# ---- One trade ----

def test_a_quick_bigger_trade_after_a_loss_is_explained():
    rows = [trade("2026-01-01T10:00", 60, 20, 100), trade("2026-01-02T10:00", 120, -30, 100), trade("2026-01-02T12:05", 180, -50, 300)]
    normal = compared(rows[2], rows, UTC)
    why = reasons(rows[2], rows, ["quick_after_loss", "bigger_after_loss", "held_losers", "late_night"], normal)
    assert why["quick_after_loss"]["v"] == {"m": 5, "money": {"amount": -30}, "symbol": "BTCUSDT"}
    assert why["bigger_after_loss"]["v"] == {"x": "3.0", "money": {"amount": -30}}
    assert why["held_losers"]["v"] == {"a": "3.0", "b": "1.0"} and why["late_night"]["v"] == {"hour": "12:00"}
    assert normal["size"]["times"] == 3 and normal["day"] == {"trades": 2, "usual": 1}


def test_a_first_trade_has_nothing_to_be_compared_with():
    me = trade("2026-01-01T10:00", None, None)
    normal = compared(me, [me], UTC)
    assert normal["size"] is None and normal["hold"] is None and normal["day"] == {"trades": 1, "usual": 0}
    assert reasons(me, [me], ["quick_after_loss", "bigger_after_loss", "held_losers"], normal) == {}


def test_the_record_on_a_coin():
    same = [trade(f"2026-01-0{i + 1}T10:00", 60, n) for i, n in enumerate((5, 50, -10, None, 20))]
    r = coin_record(same[4], same)
    assert (r["trades"], r["closed"], r["wins"], r["net"], r["avgHoldMin"], r["rank"]) == (5, 4, 3, 65, 60, 2)
    assert [t["id"] for t in r["recent"]] == [t["id"] for t in reversed(same[:4])]


def test_only_the_journal_fields_that_were_sent_are_changed():
    assert asked_journal({"mood": "focused"}) == {"mood": "focused"} and asked_journal({"planFollowed": False}) == {"plan_followed": False}
    assert asked_journal({"mood": None, "planFollowed": None}) == {"mood": None, "plan_followed": None}
    for bad in (None, "focused", {}, {"mood": "rich"}, {"mood": 1}, {"planFollowed": "yes"}, {"mood": "focused", "planFollowed": 1}):
        assert asked_journal(bad) is None


def test_a_days_note_is_saved_whole():
    assert asked_note({"notes": "calm", "planFollowed": False}) == {"notes": "calm", "emotional_state": None, "plan_followed": False, "sleep_quality": None, "market_context": None}
    for bad in (None, [], {"notes": 5}, {"emotionalState": "rich"}, {"planFollowed": 1}, {"sleepQuality": "deep"}):
        assert asked_note(bad) is None


def test_the_candle_size_follows_the_length_of_the_trade():
    t, spans = parse_ms("2026-01-01"), (20 * 60_000, 3 * HOUR, 2 * DAY, 40 * DAY, 316 * DAY, 900 * DAY)
    assert [size_for(b - a, SHOWN) for a, b in (chart_span(t, t + n) for n in spans)] == ["1m", "5m", "1h", "1d", "3d", "1w"]
    # Even ten years fit in one answer, so the end of a long trade is never cut off.
    a, b = chart_span(t, t + 3650 * DAY)
    assert (b - a) / (7 * DAY) < MOST


CANDLES = [dict(zip("tohlc", c)) for c in ((0, 100, 130, 80, 101), (60, 101, 112, 98, 110), (120, 110, 111, 94, 95), (180, 95, 130, 90, 120))]


def fill(at, side, price, quantity=2, fee=0):
    return {"at": at, "side": side, "price": price, "quantity": quantity, "fee": fee}


def test_best_and_worst_point_of_a_long_and_a_short():
    # The first candle's high and low may be from before the entry, the last one's from after the exit.
    long = reached(CANDLES, 60, held_after([fill(10, "buy", 100), fill(190, "sell", 96)], 2, True, False), True, 190)
    short = reached(CANDLES, 60, held_after([fill(10, "sell", 100), fill(190, "buy", 96)], 2, False, False), False, 190)
    assert [long[k] for k in ("bestPrice", "bestAt", "bestPnl", "worstPrice", "worstPnl")] == [112, 60, 24, 94, -12]
    assert [short[k] for k in ("bestPrice", "bestPnl", "worstPrice", "worstPnl")] == [94, 12, 112, -24]
    # Ahead at the first two closes, behind at the third: 50 + 60 of 170.
    assert long["inProfit"] == approx(110 / 170) and short["inProfit"] == approx(60 / 170)


def test_the_best_point_counts_only_what_was_held_then():
    held = held_after([fill(10, "buy", 100, 1), fill(130, "buy", 94, 9), fill(190, "sell", 100, 10)], 10, True, False)
    assert held[1].price == approx(94.6) and held[2].size == 0 and held[2].banked == approx(54)
    # At 112 only one of the ten was held: 12, not 174. The best was the close itself.
    assert reached(CANDLES, 60, held, True, 190)["bestPnl"] == approx(54)


def test_money_is_settled_part_by_part_after_fees():
    held = held_after([fill(0, "sell", 100, 4, 1), fill(1, "buy", 90, 1, 1), fill(2, "buy", 110, 3, 1)], 4, False, False)
    assert [(h.size, h.banked) for h in held] == [(4, -1), (3, 8), (0, approx(-23))]
    assert held[1].worth(80, False) == 68


def test_contracts_settled_in_the_coin():
    # 1,000 dollars' worth at 100 is 10 coins; sold at 125 it brings 1,250.
    held = held_after([fill(0, "buy", 100, 1000), fill(1, "sell", 125, 500), fill(2, "sell", 125, 500)], 10, True, True)
    assert [(h.size, h.banked) for h in held] == [(10, 0), (approx(5), approx(125)), (0, approx(250))]


def test_a_part_of_a_position_and_missing_fills():
    # Ten bought, four sold: the closed trade is of four.
    part = held_after([fill(0, "buy", 100, 10, 10), fill(1, "sell", 110, 4)], 4, True, False)
    assert (part[0].size, part[1].size, part[1].banked) == (4, 0, approx(36))
    assert held_after([fill(1, "sell", 110, 4)], 4, True, False) is None and held_after([fill(0, "buy", 100, 1)], 4, True, False) is None
    plain = simple_hold({"position_size": -4, "opened_ms": 0, "closed_ms": 9, "entry_price": 100, "exit_price": 90, "long": False, "fees": 5})
    assert [(h.at, h.size, h.banked) for h in plain] == [(0, 4, 0), (9, 0, 35)]


# ---- Strategy & Assets ----

FROM, TO = parse_ms("2026-10-01"), parse_ms("2026-11-01")


def held(opened, closed, gross=-20):
    ms = parse_ms(opened) + 12 * HOUR
    return {"opened_ms": ms, "closed_ms": parse_ms(closed) + 12 * HOUR if closed else None, "is_open": gross is None, "notional": 1000, "realized_pnl": gross, "fees": 3}


@pytest.mark.parametrize("t, want", [
    (held("2026-10-05", "2026-10-06"), (0, 1000, 980, -20, 3, 0, True, True)), (held("2026-09-20", "2026-10-06"), (1000, 0, 980, -20, 3, 0, False, True)),
    (held("2026-10-05", "2026-11-06"), (0, 1000, 0, 0, 0, 1000, True, False)), (held("2026-10-05", None, None), (0, 1000, 0, 0, 0, 1000, True, False)),
    (held("2026-09-20", "2026-11-06"), (1000, 0, 0, 0, 0, 1000, False, False)), (held("2026-09-20", "2026-09-21"), None), (held("2026-11-02", None, None), None),
    (held("2026-10-05", None, 40), (0, 1000, 1040, 40, 3, 0, True, True))])  # the last: its close time is unknown, so its opening time is used
def test_what_a_trade_held_put_in_and_gave_back(t, want):
    m = asset_move(t, FROM, TO)
    assert (m and tuple(m.values())) == want
    if m:
        assert m["start"] + m["in"] + m["result"] - m["out"] == approx(m["end"])


def test_the_edges_belong_to_one_span_only():
    t = {**held("2026-09-20", None, 10), "closed_ms": TO}
    assert not asset_move(t, FROM, TO)["closed"] and asset_move(t, TO, None)["closed"] and asset_move(t, None, None)["in"] == 1000
    assert asset_move({**held("2026-10-05", "2026-10-06"), "realized_pnl": None}, FROM, TO) is None


def test_money_in_and_out_of_the_account_and_between_its_wallets():
    def flow(day, usd, wallet="account", kind="deposit"):
        return {"id": 1, "ms": parse_ms(day), "wallet": wallet, "kind": kind, "via": "crypto", "coin": "USDT", "amount": usd or 1, "usd": usd, "worth": usd or 0}

    flows = [flow("2026-10-20", None), flow("2026-10-10", -300), flow("2026-10-09", 40, "usdm", "transfer"), flow("2026-10-08", -5, "usdm", "funding"), flow("2026-10-07", -7, "usdm", "liquidation_fee"),
             flow("2026-10-05", 1000), {**flow("2026-10-04", 3, "usdm", "other"), "via": "REFERRAL_KICKBACK"}, {**flow("2026-10-04", 2, "usdm", "other"), "via": "COMMISSION_REBATE"}, flow("2026-01-01", 500)]
    m = money_moves(flows, [{"id": 9, "symbol": "BTCUSDT", "side": "long", "at": parse_ms("2026-10-07"), "net": -80}, {"id": 8, "symbol": "X", "side": "long", "at": TO, "net": -1}], FROM, TO)
    assert m["all"] == {"in": 1500, "out": 300} and (m["in"], m["out"], m["count"]) == (1000, 300, 3) and m["since"].startswith("2026-01-01")
    assert m["futures"] == {"usdm": {"in": 40, "out": 0}, "coinm": {"in": 0, "out": 0}} and m["funding"] == {"paid": 5, "received": 0}
    assert (m["referral"], m["rebate"]) == (3, 2)
    assert (m["liquidations"]["count"], m["liquidations"]["net"], m["liquidations"]["fees"]) == (1, -80, 7) and m["unpriced"] == ["USDT"]
