"""The Trends, Reports, Open Trades, Rule Test and Settings pages."""
from datetime import datetime, timezone

from pytest import approx

from test_money import UTC, periods, trade
from traderboard.clock import Clock, parse_ms
from traderboard.positions import Reading, kept_parts, positions_view, reading_of, told_by, where_to
from traderboard.preferences import asked_preferences, shown
from traderboard.reports import asked_reports
from traderboard.rule_test import asked_rules, rule_test
from traderboard.trends import trends

HOUR = 3_600_000
NOW = parse_ms("2026-12-20T12:00:00Z")


# ---- Trends ----

def test_each_month_has_its_own_result_habits_and_trading_days():
    ts = [trade("2026-11-03T10:00", 30, 20), trade("2026-12-01T10:00", 30, -50), trade("2026-12-01T10:40", 20, -30), trade("2026-12-02T10:00", 30, 15)]  # the third: ten minutes after a loss
    november, december = trends(ts, periods("2026-12-20", 2), UTC)
    assert (november["month"], november["net"], december["month"], december["net"], december["partial"]) == ("2026-11", 20, "2026-12", -65, True)
    assert (december["tradingDays"], december["habitTrades"], december["habitsNet"], december["tradesPerDay"], december["winRate"]) == (2, 1, -30, 1.5, 1 / 3)


def test_size_after_a_loss_is_compared_with_the_other_trades():
    ts = [t for d in range(1, 11) for t in (trade(f"2026-12-{d:02}T08:00", 30, 10), trade(f"2026-12-{d:02}T10:00", 30, -10), trade(f"2026-12-{d:02}T12:00", 30, 10, 2000))]
    assert trends(ts, periods("2026-12-20", 1), UTC)[0]["sizeAfterLoss"] == 2
    assert trends(ts[:12], periods("2026-12-20", 1), UTC)[0]["sizeAfterLoss"] is None  # only four after a loss


def test_the_score_needs_enough_trades_and_a_month_without_trades_has_no_rates():
    ts = [trade(f"2026-12-{d:02}T{8 + i:02}:00", 20 + i, 10 if i % 2 else -10) for d in range(1, 13) for i in range(4)]
    empty, busy = trends(ts, periods("2026-12-20", 2), Clock("Asia/Riyadh"))
    assert 0 <= busy["score"] <= 100 and (empty["score"], empty["winRate"], empty["sizeAfterLoss"], empty["tradesPerDay"], empty["net"]) == (None, None, None, None, 0)
    assert trends(ts[:12], periods("2026-12-20", 1), UTC)[0]["score"] is None


# ---- Reports ----

def test_saved_reports_are_checked_before_they_are_kept():
    one = {"name": " My coins ", "view": '{"kind":"coins"}'}
    assert asked_reports({"reports": [one, {**one, "name": "My coins", "view": "{}"}]}) == [{"name": "My coins", "view": "{}"}] and asked_reports({"reports": []}) == []
    for wrong in (None, [], {}, {"reports": "x"}, {"reports": [1]}, {"reports": [{"name": "x"}]}, {"reports": [{**one, "name": " "}]}, {"reports": [{**one, "name": "x" * 61}]},
                  {"reports": [{**one, "view": "["}]}, {"reports": [{**one, "view": "[]"}]}, {"reports": [{**one, "view": '{"a":"' + "x" * 4000 + '"}'}]},
                  {"reports": [{**one, "view": '{"a":"\\u0000"}'}]}, {"reports": [{**one, "name": str(i)} for i in range(31)]}):
        assert asked_reports(wrong) is None, wrong


# ---- Open Trades ----

def still_open(hours, size=1000, market="futures"):
    return {**trade("2026-12-01T00:00", None, None, size), "opened_ms": NOW - hours * HOUR, "is_open": True, "instrument_type": market, "leverage": 1, "entry_price": 100, "position_size": 10, "lots": None, "fees": 2, "long": True}


def closed(opened, hours, net, market="futures"):
    return {**trade(opened, hours * 60, net), "is_open": False, "instrument_type": market}


# Winners held for 1 to 10 hours (half within 5.5, nine in ten within 9), losers for 20.
HISTORY = [closed(f"2026-11-{10 + i}T10:00", i + 1, 10) for i in range(10)] + [closed(f"2026-10-1{i}T10:00", 20, -10) for i in range(6)]


def test_open_trades_are_compared_with_how_long_winners_stay_open():
    v = positions_view([*HISTORY, still_open(1), still_open(8), still_open(11, 2500)], NOW)
    [u] = v["usual"]
    assert {k: u[k] for k in u if k not in ("steps", "turn")} == {"market": "futures", "winHours": 5.5, "limitHours": 9, "loseHours": 20, "size": 1000, "loss": 10, "winners": 10, "trades": 16, "over": {"trades": 7, "wins": 1, "net": -50}}
    assert sum(s["trades"] for s in u["steps"]) == 16 and sum(s["net"] for s in u["steps"]) == 40 and [r["step"] for r in v["open"]] == [3, 3, 2]
    assert [o["status"] for o in v["open"]] == ["held", "longer", "normal"]  # oldest first
    assert (v["open"][0]["timesWinHold"], v["open"][0]["timesSize"], v["held"], v["longer"], v["size"]) == (2, 2.5, 1, 1, 4500)


def spot(id, symbol, amount, hours=10):
    return {**still_open(hours, amount * 100, "spot"), "id": id, "symbol": symbol, "exchange": "binance", "position_size": amount}


def test_a_coin_that_left_the_account_is_not_an_open_trade():
    ts = [spot(1, "ADAUSDT", 100, 50), spot(2, "ADAUSDC", 40, 20), spot(3, "XRPUSDT", 5), spot(4, "SOLUSDT", 2), spot(5, "BTCUSDT", 1, 0.5), {**spot(6, "ETHUSDT", 1), "exchange": "manual"}, {**spot(7, "ETHUSDT", 1), "instrument_type": "futures"}]
    wallets = [Reading("binance", "spot", NOW - HOUR, {"ADA": 30, "XRP": 0.01}, frozenset({"SOL"}), False), Reading("binance", "Earn", NOW - HOUR, {"ADA": 30}, frozenset(), False)]
    # The later purchase is still whole, 20 of the 100 before it are left, and XRP is a crumb. SOL has no amount, BTC is newer than the reading, and the last two can't be told.
    assert kept_parts(ts, wallets) == {1: 0.2, 2: 1, 3: 0}
    assert kept_parts(ts, [Reading("binance", "futures", NOW - HOUR, {}, frozenset(), False)]) == {} and kept_parts(ts[2:3], [Reading("binance", "spot", NOW - HOUR, {}, frozenset(), True)]) == {}
    row = {"exchange": "binance", "account": "Earn", "read_at": datetime.fromtimestamp((NOW - HOUR) / 1000, timezone.utc), "total": 50, "unpriced": [], "coins": [{"coin": "LDADA", "amount": 100, "usd": 50}]}
    assert kept_parts(ts[:1], [reading_of(row)]) == {1: 1} and kept_parts(ts[:1], [reading_of({**row, "coins": []})]) == {}  # money there, but not which coins
    assert kept_parts([{**ts[2], "left_to": "mine"}], wallets) == {}  # the customer still has it elsewhere, so it stays open
    v = positions_view(ts[:3], NOW, {1: 0.2, 2: 1, 3: 0})
    assert ([(o["id"], o["size"], o["part"]) for o in v["open"]], [g["id"] for g in v["gone"]], v["size"]) == ([(1, approx(2000), 0.2), (2, 4000, None)], [3], approx(6000))


def test_where_a_coin_went():
    def flow(wallet, amount, coin="ADA", hours=5):
        return {"exchange": "binance", "wallet": wallet, "coin": coin, "amount": amount, "ms": NOW - hours * HOUR}
    t = spot(1, "ADAUSDT", 100)
    assert where_to(t, [flow("coinm", 90), flow("coinm", -20), flow("account", -10)]) == "futures"
    assert where_to(t, [flow("account", -60), flow("account", 500), flow("coinm", 80, "XRP")]) == "sent"
    assert where_to(t, [flow("account", -40), flow("coinm", 900, hours=11)]) is None  # too little, and before it was bought


def test_metatrader_tells_the_price_and_the_result_itself():
    key, now = "mt:abc:open", parse_ms("2026-12-28T12:00:00")
    said = lambda at: {"mt:777": {"at": at, "open": {key: [2605, 500]}}, "pairs": {}}
    assert told_by(said("2026-12-28T11:59:30Z"), now) == {key: (2605, 500)} and told_by(said("2026-12-28T11:50:00Z"), now) == {}  # closed since
    gold = {**still_open(1, 2600), "source_key": key, "symbol": "XAUUSD", "exchange": "metatrader", "entry_price": 2600, "fees": 7}
    assert positions_view([gold], NOW, told={key: (2605, 500, now)})["open"][0]["asOf"] == "2026-12-28T12:00:00.000Z"  # from a report
    v = positions_view([gold], NOW, told={key: (2605, 500)}, rate=2)
    assert [(o["price"], o["result"], o["told"]) for o in v["open"]] == [(2605, 986, True)]


def test_the_result_so_far_is_at_the_price_now_after_fees():
    long, short = still_open(1), {**still_open(1), "long": False}
    pepe = {**still_open(1), "symbol": "1000PEPEUSDT", "entry_price": 0.01}
    v = positions_view([{**long, "symbol": "BTCUSDT"}, {**short, "symbol": "BTCUSD_PERP"}, pepe, {**long, "symbol": "NEWUSDT"}], NOW, prices={"BTC": 110, "PEPE": 0.000009}, rate=2)
    assert [(o["price"] and round(o["price"], 6), o["moved"] and round(o["moved"], 6), o["result"] and round(o["result"], 6), o["size"], o["side"]) for o in v["open"]] == [
        (110, 0.1, 196, 2000, "long"), (110, -0.1, -204, 2000, "short"), (0.009, -0.1, -204, 2000, "long"), (None, None, None, 2000, "long")]
    assert (round(v["result"], 6), v["priced"], v["size"]) == (-212, 3, 8000) and positions_view([{**long, "symbol": "NEWUSDT"}], NOW)["result"] is None


def test_a_coin_kept_on_spot_is_not_measured_against_futures():
    v = positions_view([*HISTORY, closed("2026-10-01T10:00", 2, 10, "spot"), still_open(5000, market="spot"), still_open(1)], NOW)
    assert [(o["market"], o["status"], o["timesWinHold"] is None) for o in v["open"]] == [("spot", "unknown", True), ("futures", "normal", False)] and v["held"] == 0
    assert [(u["market"], u["limitHours"], u["winners"]) for u in v["usual"]] == [("futures", 9, 10), ("spot", None, 1)]


def test_the_point_where_holding_on_stopped_paying():
    ts = [closed(f"2026-09-{d:02}T10:00", 2, 10) for d in range(1, 13)] + [closed(f"2026-09-{d:02}T10:00", 30, -20) for d in range(1, 13)]
    u = positions_view(ts, NOW)["usual"][0]
    assert [s["trades"] for s in u["steps"]] == [0, 0, 12, 0, 12, 0, 0] and [u["turn"][k]["net"] for k in ("before", "after")] == [120, -240] and u["loss"] == 20
    assert u["turn"]["step"] in (3, 4)  # nothing between the two
    assert positions_view(ts[:15], NOW)["usual"][0]["turn"] is None  # only three were kept that long
    assert positions_view(ts[:12], NOW)["usual"][0]["turn"] is None  # nothing was lost by holding on


def test_without_enough_winners_the_hold_is_unknown_not_guessed():
    v = positions_view([*HISTORY[1:], still_open(30)], NOW)
    assert (v["open"][0]["status"], v["open"][0]["timesWinHold"]) == ("unknown", None)
    assert [u["market"] for u in positions_view(HISTORY, NOW)["usual"]] == ["futures"] and positions_view([], NOW)["usual"] == []


# ---- Rule Test ----

def after_rules(trades, history=(), clock=UTC, **asked):
    return rule_test(trades, list(history), asked_rules({k: str(v) for k, v in asked.items()}), clock)


def rules_of(r):
    return [s["rule"] for s in r["skipped"]]


def test_with_no_rules_nothing_is_skipped():
    r = after_rules([trade("2026-12-01T10:00", 30, -20), trade("2026-12-01T11:00", 30, 50)])
    assert (r["difference"], r["skipped"], r["kept"]["net"], r["kept"]) == (0, [], 30, r["actual"])


def test_waiting_after_a_loss_skips_the_trade_opened_too_soon():
    r = after_rules([trade("2026-12-01T10:00", 30, -20), trade("2026-12-01T10:40", 10, -40), trade("2026-12-01T11:10", 10, 25)], wait=30)
    assert rules_of(r) == ["wait_after_loss"]
    assert (r["actual"]["net"], r["kept"]["net"], r["difference"]) == (-35, 5, 40) == (-35, 5, -(r["skippedWinners"]["net"] + r["skippedLosers"]["net"]))


def test_a_skipped_loss_does_not_start_a_pause_of_its_own():
    # The last one comes 35 minutes after the loss that was kept, and 25 after the one that was skipped.
    r = after_rules([trade("2026-12-01T10:00", 30, -20), trade("2026-12-01T10:35", 5, -40), trade("2026-12-01T11:05", 10, 25)], wait=30)
    assert (len(r["skipped"]), r["kept"]["finished"]) == (1, 2)


def test_a_loss_just_before_the_period_starts_a_pause():
    assert rules_of(after_rules([trade("2026-12-01T00:10", 5, 7)], [trade("2026-11-30T23:00", 55, -5)], wait=30)) == ["wait_after_loss"]


def test_at_most_so_many_trades_a_day_keeps_the_first_ones():
    r = after_rules([trade("2026-12-01T09:00", 10, 10), trade("2026-12-01T10:00", 10, 10), trade("2026-12-01T11:00", 10, -30), trade("2026-12-02T09:00", 10, 5)], maxDay=2)
    assert (r["kept"]["finished"], r["difference"]) == (3, 30) and [(line["id"], line["losses"]) for line in r["rules"] if line["trades"]] == [("max_per_day", 1)]


def test_night_trades_are_found_in_the_traders_own_time():
    late = trade("2026-12-01T22:00", 10, -10)  # one o'clock in Riyadh
    assert (rules_of(after_rules([late], night=1)), rules_of(after_rules([late], clock=Clock("Asia/Riyadh"), night=1))) == ([], ["no_night"])


def test_stopping_after_losses_ends_the_day_and_the_next_starts_fresh():
    r = after_rules([trade("2026-12-01T09:00", 10, -10), trade("2026-12-01T10:00", 10, -10), trade("2026-12-01T11:00", 10, 40), trade("2026-12-02T09:00", 10, 5)], stopAfter=2)
    assert (r["skippedWinners"], r["difference"], r["kept"]["finished"]) == ({"trades": 1, "net": 40}, -40, 3)


def test_size_is_compared_with_the_usual_size_of_the_trades_before():
    before, ts = [trade(f"2026-11-{d:02}T10:00", 10, 1) for d in range(1, 11)], [trade("2026-12-01T10:00", 10, -80, 2500), trade("2026-12-01T12:00", 10, 10, 1200)]
    assert (rules_of(after_rules(ts, before, maxSize=2)), rules_of(after_rules(ts, maxSize=2))) == (["max_size"], [])  # with too few trades before, the rule does not apply


def test_open_trades_are_tested_but_not_counted_in_the_result():
    r = after_rules([trade("2026-12-01T09:00", 10, 50), trade("2026-12-02T09:00", 10, -80), trade("2026-12-03T09:00", None, None)])
    assert (r["actual"]["open"], r["actual"]["finished"], r["actual"]["maxDrawdown"]) == (1, 2, -80)
    assert [c["actual"] for c in r["curve"]] == [50, -30] and r["months"] == [{"month": "2026-12", "actual": -30, "kept": -30}]


def test_rules_are_kept_within_what_makes_sense():
    off = {"waitAfterLoss": None, "maxPerDay": None, "noNight": False, "stopAfterLosses": None, "maxSizeTimes": None}
    assert asked_rules({}) == asked_rules({"wait": "0", "maxDay": "x", "night": "0", "stopAfter": "", "maxSize": "nan"}) == off
    assert asked_rules({"wait": "99999", "maxDay": "-3", "night": "true", "stopAfter": "2.5", "maxSize": "1"}) == {
        "waitAfterLoss": 1440, "maxPerDay": 1, "noNight": True, "stopAfterLosses": 3, "maxSizeTimes": 1.1}


# ---- Settings ----

def test_only_settings_that_make_sense_are_saved_and_the_others_stay():
    assert asked_preferences({"theme": "light", "privacyMode": True, "alertUnrealizedPnlThreshold": -500, "unknown": 1}) == {"theme": "light", "alert_unrealized_pnl_threshold": -500, "privacy_mode": True}
    assert asked_preferences({"alertFundingCostThreshold": None}) == {"alert_funding_cost_threshold": None} and asked_preferences({}) == {} and asked_preferences({"view": "lite"}) == {"view": "lite"}
    for wrong in (None, [], {"theme": "pink"}, {"view": "tiny"}, {"view": None}, {"language": None}, {"currency": "XYZ"}, {"currency": ["USD"]}, {"privacyMode": 1}, {"alertFundingCostThreshold": True},
                  {"alertFundingCostThreshold": float("nan")}, {"alertFundingCostThreshold": 1e300}, {"alertFundingCostThreshold": "5"}):
        assert asked_preferences(wrong) is None, wrong


def test_a_new_customer_starts_with_the_usual_settings():
    assert shown(None) == {"language": "en", "theme": "dark", "currency": "USD", "alertUnrealizedPnlThreshold": None, "alertFundingCostThreshold": None, "privacyMode": False, "view": None}
