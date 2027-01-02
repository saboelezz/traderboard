"""What a trade's fees are made of, found again from its buys and sells."""
from pytest import approx

from traderboard.fee_parts import KINDS, Order, kind_of, parts_of as all_parts, total_parts


def parts_of(t, orders):
    """When the fees were paid. Whatever they are, their kinds add up to the same."""
    p = all_parts(t, orders)
    if p is None:
        return None
    assert sum(p[k] for k in KINDS) == approx(p["open"] + p["close"])
    return {k: p[k] for k in ("open", "close", "liquidation")}


def trade(fees, size=2, key="fill:binance:futures:BTCUSDT::abc.0", **more):
    return {"source_key": key, "fees": fees, "is_open": False, "liquidated": False, "long": True, "opened_ms": 100, "closed_ms": 900,
            "position_size": size, "entry_price": 50.0, "exit_price": 60.0, "symbol": "BTCUSDT", **more}


ORDERS = [Order(100, "buy", 1, 50, 0.3), Order(200, "buy", 1, 50, 0.2), Order(900, "sell", 2, 60, 1.0)]


def test_opening_and_closing_add_up_to_the_fee():
    assert parts_of(trade(1.5), ORDERS) == approx({"open": 0.5, "close": 1.0, "liquidation": 0})


def test_what_the_orders_do_not_explain_on_a_liquidated_trade_is_the_liquidation():
    assert parts_of(trade(11.5, liquidated=True), ORDERS) == approx({"open": 0.5, "close": 1.0, "liquidation": 10})


def test_an_order_that_also_opens_the_next_trade_counts_for_its_share():
    # Sold 6: 2 closed this long, 4 opened a short.
    turned = [*ORDERS[:2], Order(900, "sell", 6, 60, 3.0)]
    assert parts_of(trade(1.5), turned) == approx({"open": 0.5, "close": 1.0, "liquidation": 0})


def test_orders_of_other_trades_are_left_out():
    more = [Order(10, "buy", 5, 50, 9), *ORDERS, Order(1000, "sell", 5, 50, 9)]
    assert parts_of(trade(11.5, liquidated=True), more) == approx({"open": 0.5, "close": 1.0, "liquidation": 10})


def test_a_part_paid_back_by_the_exchange_is_below_zero():
    assert parts_of(trade(0.8), [Order(100, "buy", 2, 50, -0.2), ORDERS[2]]) == approx({"open": -0.2, "close": 1.0, "liquidation": 0})


def test_parts_follow_the_currency_on_screen():
    t = trade(1.5 * 40, usd_rate=40, entry_price=2000.0)
    assert parts_of(t, ORDERS) == approx({"open": 20, "close": 40, "liquidation": 0})


def test_contracts_settled_in_the_coin_are_counted_in_dollars():
    t = trade(1.5, symbol="BTCUSD_PERP", size=4, key="fill:binance:futures:BTCUSD_PERP::a.0")
    orders = [Order(100, "buy", 200, 50, 0.5), Order(900, "sell", 400, 60, 2.0)]
    assert parts_of(t, orders) == approx({"open": 0.5, "close": 1.0, "liquidation": 0})


def test_a_trade_still_open_only_paid_for_its_opening_and_a_lost_opening_only_for_its_closing():
    assert parts_of(trade(0.5, is_open=True, closed_ms=None), []) == {"open": 0.5, "close": 0, "liquidation": 0}
    assert parts_of(trade(1.0, key="fill:binance:futures:BTCUSDT::abc.0:close"), [ORDERS[2]]) == {"open": 0, "close": 1.0, "liquidation": 0}


def test_without_its_orders_only_the_whole_fee_is_known():
    typed, row = trade(3, key=None), trade(4, key="bybit:row:1")
    assert parts_of(typed, []) is None and parts_of(row, []) is None and parts_of(trade(5), []) is None
    done = [{**trade(1.5), "fee_parts": {"open": 0.5, "close": 1.0, "liquidation": 0, "maker": 0, "taker": 1.5, "rebate": 0, "other": 0}}, {**typed, "fee_parts": None}]
    assert total_parts(done) == {"open": 0.5, "close": 1.0, "liquidation": 0, "maker": 0, "taker": 1.5, "rebate": 0, "other": 0, "unknown": 3}


def test_the_rate_tells_a_maker_from_a_taker():
    def kind(rate, symbol="BTCUSDT", market="futures"):
        return kind_of(market, symbol, 2, 50, rate)  # an order of 100

    assert [kind(r) for r in (0.05, 0.045, 0.0275, 0.02, 0.018, -0.01)] == ["taker", "taker", "taker", "maker", "maker", "rebate"]
    assert [kind(r, "BTCBUSD") for r in (0.03, 0.0207, 0.0153, 0.012, 0.0108)] == ["taker", "taker", "taker", "maker", "maker"]
    assert kind(0.1, "BTCUSDT", "spot") == "other"
    # A contract settled in the coin: its quantity is the amount in dollars.
    assert [kind_of("futures", "BTCUSD_PERP", 100, 60_000, f) for f in (0.02, 0.05)] == ["maker", "taker"]


def test_a_trade_opened_as_a_maker_and_closed_as_a_taker():
    orders = [Order(100, "buy", 1, 50, 0.01), Order(200, "buy", 1, 50, -0.005), Order(900, "sell", 4, 60, 0.12)]
    p = all_parts(trade(3.065, liquidated=True), orders)
    assert p == approx({"open": 0.005, "close": 0.06, "liquidation": 3, "maker": 0.01, "taker": 0.06, "rebate": -0.005, "other": 0})


def test_a_fee_its_orders_do_not_explain_is_an_other_trading_fee():
    p = all_parts(trade(0.5), [Order(100, "buy", 2, 50, 0.02), Order(900, "sell", 2, 60, 0.06)])
    assert (p["maker"], p["taker"], p["other"]) == approx((0.02, 0.06, 0.42))


def test_coins_that_left_paid_only_when_they_were_bought():
    # Of 2 bought, 1 was sold with a fee of its own. The other left without a sale.
    left = [*ORDERS[:2], Order(500, "sell", 1, 60, 1.0), Order(900, "sell", 1, 55, 0)]
    assert parts_of(trade(0.25, 1, "fill:binance:spot:BTCUSDT::abc.0:left"), left) == approx({"open": 0.25, "close": 0, "liquidation": 0})
