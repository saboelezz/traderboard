"""The Behaviour, Review and Risk pages."""
from functools import cache

import pytest
from pytest import approx

from test_money import UTC, trade
from traderboard.behavior import after_streak, liquidation_report, streaks
from traderboard.clock import DAY_MS, Clock, parse_ms
from traderboard.evidence import DRAWS, analyse, drawn_days, random_numbers
from traderboard.review import review_of
from traderboard.risk import finished_days, open_now, ratios, risk_view, shares

RIYADH = Clock("Asia/Riyadh")


# ---- The evidence. Made-up traders with a known bias: it must be found, and nothing may be found without one. ----

@cache
def made_up(seed, days=80, loser_hold=1.0, size_after_loss=1.0, drift=0.0, close_times=True):
    random, trades = iter(random_numbers(seed, 0, days * 16).tolist()), []
    for day in range(days):
        now, lost = parse_ms("2026-01-01T08:00:00Z") + day * DAY_MS, False
        for _ in range(4):
            net = (next(random) - 0.5) * 100 + drift
            held = (10 + next(random) * 60) * 60_000 * (loser_hold if net < 0 else 1)
            size = 1000 * (0.7 + next(random) * 0.6) * (size_after_loss if lost else 1)
            trades.append({"id": len(trades), "opened_ms": int(now), "closed_ms": int(now + held) if close_times else None, "notional": size, "net": net, "realized_pnl": net, "fees": 0})
            now, lost = now + held + (5 + next(random) * 60) * 60_000, net < 0
    return trades


def measure(report, name):
    return next(m for m in report["measures"] if m["id"] == name)


def test_a_trader_who_holds_losers_longer():
    r = analyse(made_up(1, loser_hold=2.5))
    assert (measure(r, "loss_holding")["status"], r["profile"]) == ("detected", "holds_losers") and measure(r, "size_after_loss")["status"] != "detected"


def test_a_trader_who_trades_bigger_after_losses():
    r = analyse(made_up(2, size_after_loss=1.8))
    assert (measure(r, "size_after_loss")["status"], r["profile"]) == ("detected", "raises_risk_after_losses") and measure(r, "loss_holding")["status"] != "detected"
    assert r["score"]["points"] < 75  # a clear finding moves the score, even when the other risk measure is vague


def test_cutting_losers_quickly_is_the_opposite_with_full_points():
    m = measure(analyse(made_up(3, loser_hold=0.4)), "loss_holding")
    assert (m["status"], m["points"]) == ("opposite", 100)


def test_traders_without_a_bias_are_rarely_accused():
    # One-sided alarms should be near 2.5%; the rest is chance in the made-up trades.
    assert sum(any(m["status"] == "detected" for m in analyse(made_up(seed))["measures"]) for seed in range(100, 200)) <= 8


def test_holding_losers_is_not_mistaken_for_raising_risk():
    reports = [analyse(made_up(seed, loser_hold=2.5)) for seed in range(300, 400)]
    assert sum(any(m["domain"] == "risk_after_loss" and m["status"] == "detected" for m in r["measures"]) for r in reports) <= 5


def test_profit_does_not_change_the_score():
    base = made_up(4, loser_hold=1.5)
    richer = [{**t, "net": t["net"] * 10, "realized_pnl": t["net"] * 10} if t["net"] > 0 else t for t in base]
    a, b = analyse(base), analyse(richer)
    assert b["result"]["net"] > a["result"]["net"] and a["score"] == b["score"]


def test_no_verdict_without_close_times_or_enough_trades():
    r = analyse(made_up(5, close_times=False))
    assert (r["score"], r["profile"], r["tradesWithoutCloseTime"]) == (None, "not_enough_data", 320)
    assert analyse(made_up(6, days=4))["score"] is None
    empty = analyse([])
    assert (empty["profile"], empty["result"]["verdict"], empty["result"]["meanNetPerTrade"]) == ("not_enough_data", "insufficient_data", None)


def test_profit_and_luck():
    assert analyse(made_up(7, drift=20))["result"]["verdict"] == "profit_beyond_luck"
    assert analyse(made_up(8))["result"]["verdict"] == "not_distinguishable_from_luck"
    trades = made_up(9, drift=5)
    fee = sum(t["net"] for t in trades) * 1.1 / len(trades)
    assert analyse([{**t, "fees": fee, "net": t["net"] - fee} for t in trades])["result"]["feesErasedProfit"] is True


def test_the_same_trades_give_the_same_report_however_much_is_worked_on_at_once(monkeypatch):
    trades = made_up(10)
    first = analyse(trades)
    monkeypatch.setattr("traderboard.evidence.CELLS", 50_000)
    assert len(list(drawn_days(1, 80, 320))) > 5 and analyse(trades) == first
    assert sum(len(d) for d in drawn_days(1, 80, 320)) == DRAWS and all((d.sum(axis=1) == 80).all() for d in drawn_days(1, 80, 320))


def test_buys_after_a_jump():
    base = made_up(41)
    chase = [{**t, "rise_24h": 0.2 if i % 5 == 0 else 0.0, "net": t["net"] - (40 if i % 5 == 0 else 0)} for i, t in enumerate(base)]
    costly, lottery = analyse(chase)["buyHabits"]
    assert costly["status"] == "costs_you" and costly["diff"] < -30 and costly["range"][1] < 0 and lottery["status"] == "not_checked"
    assert analyse([{**t, "rise_24h": 0.2 if i % 5 == 0 else 0.0} for i, t in enumerate(base)])["buyHabits"][0]["status"] != "costs_you"
    assert analyse([{**t, "biggest_day": 0.5 if i < 3 else 0.1} for i, t in enumerate(base)])["buyHabits"][1]["status"] == "insufficient_data"


# ---- Streaks and liquidations ----

def test_the_next_trade_after_a_streak_counts_whether_it_wins_or_loses():
    assert after_streak([10, 20, 30, -6, 5], True) == {"count": 2, "avgPnl": 12, "winRate": 0.5}
    assert after_streak([-5, -5, -20, 10, -5], False) == {"count": 2, "avgPnl": -5, "winRate": 0.5}
    assert after_streak([10, -5, 10, -5], True) is after_streak([-5, 10, 10], True) is after_streak([], False) is None


def test_streaks():
    s = streaks([10, 20, -5, 30, -6, -7, -8])
    assert (s["longestWinStreak"], s["longestLossStreak"], s["avgWinStreakLength"], s["avgLossStreakLength"], s["totalStreaks"]) == (2, 3, 1.5, 2, 4)
    assert s["pnlByStreakPosition"] == [{"position": 1, "avgPnl": 7.25, "count": 4}, {"position": 2, "avgPnl": 6.5, "count": 2}, {"position": 3, "avgPnl": -8, "count": 1}]
    assert streaks([])["totalStreaks"] == 0


def test_signs_before_liquidations_only_when_clearly_more_common():
    # Five liquidations on days in a row (four come within a day of another), then calm trades.
    forced = [trade(f"2026-10-0{i + 1}T12:00", 60, -100, liquidated=True) for i in range(5)]
    calm = [trade(f"2026-10-{i + 10}T12:00", 60, 5) for i in range(10)]
    r = liquidation_report([*forced, *calm], [], UTC)
    assert (r["trades"], r["net"], r["others"], r["othersNet"]) == (5, -500, 10, 50) and [(s["id"], s["trades"], s["others"]) for s in r["signs"]] == [("after_liquidation", 4, 0)]
    assert liquidation_report([forced[0], *calm], [], UTC)["signs"] == [] and liquidation_report(calm, [], UTC)["trades"] == 0
    # At night 3 of 5 against 4 of 10: more, but chance often gives that much.
    night = [trade(f"2026-10-0{i + 1}T{'03' if i < 3 else '12'}:00", None, -100, liquidated=True) for i in range(5)] + [trade(f"2026-10-{i + 10}T{'03' if i < 4 else '12'}:00", 60, 5) for i in range(10)]
    assert "late_night" not in [s["id"] for s in liquidation_report(night, [], UTC)["signs"]]


# ---- The review ----

def test_the_review_adds_up():
    ts = [trade(f"2026-12-0{i}T00:00", 30, -20, zone=RIYADH) for i in range(1, 6)] + [trade(f"2026-12-0{i}T11:00", 30, 30, zone=RIYADH) for i in range(1, 6)]
    ts.append(trade("2026-12-06T11:00", None, None, zone=RIYADH))
    notes = {f"2026-12-0{d}": {"emotional_state": mood, "sleep_quality": None, "plan_followed": plan} for d, mood, plan in ((1, "anxious", False), (2, "focused", True))}
    r = review_of(sorted(ts, key=lambda t: t["opened_ms"]), [], notes, RIYADH)
    assert (r["totals"]["trades"], r["totals"]["open"], r["totals"]["net"], r["totals"]["tradingDays"], len(r["days"])) == (11, 1, 50, 6, 6)
    night = next(p for p in r["patterns"] if p["id"] == "late_night")
    assert (night["trades"], night["net"], night["others"], night["comparable"], r["costliest"]) == (5, -100, 5, True, "late_night")
    first = r["days"][0]
    assert (first["patterns"], first["mood"], first["weekday"], first["noted"]) == (["late_night"], "anxious", 2, True)  # a Tuesday
    assert r["feelings"]["notedTradingDays"] == 2 and sorted((g["key"], g["days"], g["net"]) for g in r["feelings"]["plan"]) == [("no", 1, 10), ("yes", 1, 10)]
    assert r["feelings"]["sleep"] == [] and [w["weekday"] for w in r["weekdays"]] == [0, 2, 3, 4, 5, 6]


def test_a_review_of_little_or_nothing():
    r = review_of([trade("2026-12-06T03:00", 10, -5)], [], {}, UTC)
    assert (r["costliest"], r["bestDay"], r["worstDay"]) == (None, None, {"date": "2026-12-06", "net": -5})
    assert r["overlap"] == 0
    empty = review_of([], [], {}, UTC)
    assert (empty["totals"]["trades"], empty["totals"]["winRate"], empty["days"], empty["bestDay"]) == (0, None, [], None)


def test_liquidations_can_be_the_costliest():
    ts = [trade(f"2026-10-{2 * i + 10}T12:00", 60, -100, liquidated=True) for i in range(6)] + [trade(f"2026-10-{2 * i + 11}T12:00", 60, 20) for i in range(6)]
    assert review_of(ts, [], {}, UTC)["costliest"] == "liquidated"


# ---- Risk ----

def done(day, net, size=1000, leverage=1, market="spot"):
    return trade(f"{day}T10:00", None if net is None else 60, net, size, leverage=leverage, instrument_type=market)


def test_the_deepest_fall_and_the_days_to_get_back():
    r = risk_view([done("2026-12-01", 100), done("2026-12-02", -60), done("2026-12-04", -30), done("2026-12-08", 120), done("2026-12-09", -20)], UTC, "2026-12-20")
    assert r["deepestFall"] == {"amount": -90, "peakDay": "2026-12-01", "lowDay": "2026-12-04", "recoveredDay": "2026-12-08", "days": 7}
    assert r["nowBelowBest"] == -20 and [b["below"] for b in r["belowBest"]] == [0, -60, -90, 0, -20]
    never = risk_view([done("2026-12-01", -50), done("2026-12-03", -25)], UTC, "2026-12-10")
    assert (never["deepestFall"]["amount"], never["deepestFall"]["recoveredDay"], never["deepestFall"]["days"]) == (-75, None, 9)
    assert (never["longestLosingStreak"]["trades"], never["currentLosingStreak"]) == (2, 2)


def test_the_win_rate_needed_to_break_even():
    r = risk_view([done(f"2026-12-0{i + 1}", net) for i, net in enumerate((50, -100, 50, -100))], UTC, "2026-12-04")
    assert (r["avgWin"], r["avgLoss"], r["winRate"], r["worstDay"]["net"]) == (50, -100, 0.5, -100) and r["breakEvenWinRate"] == approx(2 / 3)


def test_the_biggest_tenth_and_leverage():
    ts = [done(f"2026-11-{i + 1:02}", 10, 1000, 5, "futures") for i in range(18)] + [done("2026-12-01", -300, 5000, 10, "futures"), done("2026-12-02", -200, 4000, 3)]
    r = risk_view(ts, UTC, "2026-12-20")
    assert (r["size"]["biggest"]["trades"], r["size"]["biggest"]["net"], r["size"]["biggest"]["avgTimes"], r["size"]["overTwice"]) == (2, -500, 4.5, 2)
    assert [(b["band"], b["trades"]) for b in r["leverage"]] == [("1", 1), ("4-5", 18), ("6-10", 1)]  # spot counts as no leverage


def test_risk_of_little_or_nothing():
    r = risk_view([done("2026-12-01", None), done("2026-12-02", 5)], UTC, "2026-12-02")
    assert (r["finished"], r["size"], r["deepestFall"]) == (1, None, None)
    assert risk_view([], UTC, "2026-12-02")["worstTrade"] is None


def day_results(nets, every=1):
    return [(f"2026-{1 + i * every // 28:02}-{1 + i * every % 28:02}", net) for i, net in enumerate(nets)]


def test_the_ratios_count_days():
    # 40 days: 38 of 10, one of -30 and one of -50. Average 7.5; the worst one in twenty are the two losing days.
    nets = [10] * 38 + [-30, -50]
    r = ratios(day_results(nets), "2026-02-12")  # 43 days on the calendar
    assert (r["var95"], r["cvar95"], r["stdDev"], r["dailySharpe"]) == (-30, -40, 11.27, 0.666)
    assert r["sharpeRatio"] == approx(7.5 / (4950 / 39) ** 0.5 * (365 * 40 / 43) ** 0.5, abs=0.001) and r["sortinoRatio"] == approx(7.5 / 85 ** 0.5 * (365 * 40 / 43) ** 0.5, abs=0.001)
    assert sum(n > r["var95"] for n in nets) / len(nets) >= 0.95
    small = ratios(day_results([n / 1e5 for n in nets]), "2026-02-12", 8)  # in Bitcoin
    assert (small["var95"], small["cvar95"], small["stdDev"], small["dailySharpe"]) == (-0.0003, -0.0004, 0.00011266, 0.666)


def test_trading_less_often_lowers_the_yearly_ratio_only():
    nets = [10, -5] * 15
    often, seldom = ratios(day_results(nets), "2026-02-02"), ratios(day_results(nets, 4), "2026-05-05")
    assert often["dailySharpe"] == seldom["dailySharpe"] and often["sharpeRatio"] > 1.5 * seldom["sharpeRatio"] > 0


def test_no_ratios_from_a_few_days_and_no_invented_ones():
    assert ratios(day_results([10, -5] * 9), "2026-01-18") is ratios([], "2026-01-18") is None
    steady = ratios(day_results([5] * 20), "2026-01-20")
    assert (steady["sharpeRatio"], steady["sortinoRatio"], steady["var95"], steady["cvar95"]) == (None, None, 0, 0)


def test_two_trades_on_one_day_are_one_result():
    done_, _, days = finished_days([done("2026-12-01", 100), done("2026-12-01", -60), done("2026-12-02", 5), done("2026-12-03", None)], UTC)
    assert (len(done_), days) == (3, [("2026-12-01", 40), ("2026-12-02", 5)])


@pytest.mark.parametrize("wins, losses, days, ready", [(20, 20, 10, True), (19, 40, 10, False), (40, 19, 10, False), (30, 30, 9, False)])
def test_the_first_comparison_needs_20_wins_20_losses_and_10_days(wins, losses, days, ready):
    ts = [trade(f"2026-11-{i % days + 1:02}T08:{i:02}", 1 + i, 5 if i < wins else -5) for i in range(wins + losses)]
    assert (measure(analyse(ts), "loss_holding")["status"] != "insufficient_data") is ready


# ---- What the Review and Risk pages say first ----

def test_what_worked_and_where_to_improve():
    ts = [trade(f"2026-12-0{i}T12:00", 30, 40, symbol="SOLUSDT") for i in range(1, 5)] + [trade(f"2026-12-0{i}T13:00", 60 * 30, -25, symbol="XRPUSDT", side="short") for i in range(1, 5)]
    ts.append(trade("2026-12-05T12:00", 30, 500, symbol="BTCUSDT"))  # one lucky trade is no pattern
    r = review_of(ts, [], {}, UTC)
    assert [(w["kind"], w["key"], w["net"]) for w in r["worked"]] == [("side", "long", 660), ("held", "hour", 660), ("coin", "SOLUSDT", 160)]
    assert sorted((w["kind"], w["key"], w["trades"]) for w in r["improve"] if w["kind"] != "habit") == [("coin", "XRPUSDT", 4), ("held", "week", 4), ("side", "short", 4)]
    assert review_of(ts[:4], [], {}, UTC)["worked"] == []  # a single coin, side and holding time: nothing to stand out from


def check(view, name):
    return next((c["ok"], c["value"]) for c in view["checks"] if c["id"] == name)


def test_the_check_up():
    calm = [done(f"2026-11-{i + 1:02}", -10 if i % 2 else 15, 1000, 5, "futures") for i in range(24)]
    v = risk_view(calm, UTC, "2026-12-20")
    assert check(v, "balance") == (True, 0.5) and check(v, "size") == (True, 0) and check(v, "one") == (True, 1) and check(v, "liquidations") == (True, 0)
    assert check(v, "leverage") == (True, 0) and check(v, "streak") == (True, 1) and v["usualStreak"] == 4
    wild = [*calm, *(done(f"2026-12-0{i + 1}", -200, 9000, 20, "futures") for i in range(4))]
    v = risk_view(wild, UTC, "2026-12-20")
    assert [check(v, k)[0] for k in ("balance", "size", "one", "leverage", "streak", "fall")] == [False, False, True, False, False, False]
    assert v["sizes"] == [{"band": "usual", "trades": 24, "net": 60, "winRate": 0.5, "avgNet": 2.5}, {"band": "double", "trades": 4, "net": -800, "winRate": 0, "avgNet": -200}]


def test_too_little_to_judge_is_not_called_good():
    v = risk_view([done("2026-12-01", 5, 1000, 1, "futures"), done("2026-12-02", -5)], UTC, "2026-12-02")
    assert [check(v, k)[0] for k in ("size", "one", "leverage")] == [None] * 3 and [b["band"] for b in v["leverage"]] == ["1", "unknown"]
    elsewhere = [{**t, "exchange": "bybit"} for t in (done("2026-12-01", 5, 1000, 1, "futures"),)]
    assert check(risk_view(elsewhere, UTC, "2026-12-02"), "liquidations") == (None, 0) and risk_view([], UTC, "2026-12-02")["checks"] == []


def test_losses_as_a_share_of_the_money_there_was():
    ts = [done(f"2026-12-0{i + 1}", net) for i, net in enumerate((-10, -20, -30, -40, -50))]
    view = risk_view(ts, UTC, "2026-12-20")
    s = shares(ts, view, UTC, lambda day: 1000 if day >= "2026-12-01" else None)
    assert (s["worstTrade"], s["usualLoss"]) == (0.05, None)  # four of them have a balance the day before
    assert shares(ts, view, UTC, lambda day: 200)["usualLoss"] == 0.15 and shares(ts, view, UTC, lambda day: 20)["worstTrade"] is None


def test_what_is_still_open():
    still = [{**trade("2026-12-01T10:00", None, None, size, symbol=symbol), "is_open": True} for size, symbol in ((300, "SOLUSDT"), (100, "XRPUSDT"))]
    assert open_now(still, 200) == {"trades": 2, "worth": 400, "biggest": {"symbol": "SOLUSDT", "share": 0.75}, "times": 2} and open_now(still, None)["times"] is None and open_now(still, 0.02)["times"] is None and open_now([], 5) is None
