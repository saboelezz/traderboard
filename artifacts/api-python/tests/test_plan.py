"""The strategy a customer chose: which trades went past their own rules, and what is said about it."""
from pytest import approx
from test_money import UTC, trade

from traderboard.alert_text import WORDS, plan_message
from traderboard.clock import Clock, iso, parse_ms
from traderboard.notifications import about_plan
from traderboard.plan import LIMITS, ORDER, SENTENCES, asked_plan, past_rules, reminders, score, sentence

NOW = parse_ms("2026-12-10T12:00:00Z")


def priced(opened, minutes=30, net=10, entry=100, exit=100, **more):
    return trade(opened, minutes, net, entry_price=entry, exit_price=exit, is_open=minutes is None, **more)


def past(trades, moves=None, clock=UTC, **rules):
    return [list(p) for p in past_rules(trades, rules, clock, NOW, {t["id"]: moves for t in trades} if moves is not None else None).values()]


def test_only_a_plan_that_makes_sense_is_saved():
    good = {"strategy": "day", "market": "futures", "rules": {"max_loss": 2, "no_night": 1}}
    assert asked_plan(good) == good and asked_plan({**good, "market": "all"})
    for wrong in (None, [], {}, {**good, "since": "2020-01-01"}, {**good, "strategy": "moon"}, {**good, "market": "options"}, {"strategy": "day", "market": "all"},
                  *({**good, "rules": r} for r in (None, {}, {"max_loss": 0}, {"max_loss": 91}, {"max_loss": "2"}, {"max_loss": True}, {"max_loss": float("nan")}, {"stop_loss": 2}, {"max_loss": 2, "no_night": 0}))):
        assert asked_plan(wrong) is None, wrong
    assert set(ORDER) == set(LIMITS) == set(SENTENCES)


def test_the_loss_limit_follows_the_price_with_a_little_room():
    held, slipped, far = (priced("2026-12-01T10:00", exit=e, net=-5) for e in (98, 97.85, 97))
    assert past([held, slipped, far], max_loss=2) == [[], [], ["max_loss"]]
    short = priced("2026-12-01T10:00", exit=103, net=-5, side="short")
    assert past_rules([short], {"max_loss": 2}, UTC, NOW)[short["id"]] == {"max_loss": approx(3)}
    assert past([priced("2026-12-01T10:00", exit=None, net=-5)], max_loss=2) == [[]]  # no price, no verdict
    still = priced("2026-12-10T10:00", None, None, exit=None)
    assert (past([still], -0.05, max_loss=2), past([still], 0.05, max_loss=2), past([still], max_loss=2)) == ([["max_loss"]], [[]], [[]])


def test_time_limits_for_open_trades_and_for_winners():
    ts = [priced("2026-12-10T09:00", None, None), priced("2026-12-10T11:00", None, None), priced("2026-12-01T10:00", 180), priced("2026-12-01T10:00", 60)]
    assert past(ts, max_hold=2) == [["max_hold"], [], ["max_hold"], []]
    ts = [priced("2026-12-01T10:00", 60, 10), priced("2026-12-01T10:00", 60, -10), priced("2026-12-01T10:00", 180, 10), priced("2026-12-10T11:50", None, None)]
    assert past(ts, win_hold=2) == [["win_hold"], [], [], []]  # a loser may be closed at any time, and an open trade has not won yet


def test_rules_about_the_day_are_set_against_what_really_happened():
    ts = [priced("2026-12-01T09:00", 10, -10), priced("2026-12-01T09:20", 10, -10), priced("2026-12-01T12:00", 10, 5), priced("2026-12-02T09:00", 10, 5)]
    assert past(ts, stop_after_losses=2) == [[], [], ["stop_after_losses"], []]
    assert past(ts, wait_after_loss=15) == [[], ["wait_after_loss"], [], []]
    assert past(ts, max_per_day=1) == [[], ["max_per_day"], ["max_per_day"], []]
    found = past_rules(ts, {"stop_after_losses": 2, "max_per_day": 1, "wait_after_loss": 15}, UTC, NOW)
    assert [found[t["id"]] for t in ts[1:3]] == [{"max_per_day": 2, "wait_after_loss": 10}, {"stop_after_losses": 2, "max_per_day": 3}]
    late = [priced("2026-12-01T22:00", 10, 5)]  # one o'clock in Riyadh
    assert (past(late, no_night=1), past(late, clock=Clock("Asia/Riyadh"), no_night=1)) == ([[]], [["no_night"]])
    assert past([priced("2026-12-01T10:00", side="short"), priced("2026-12-01T10:00")], buy_only=1) == [["buy_only"], []]


def test_size_needs_enough_trades_to_know_what_is_usual():
    ts = [*(priced(f"2026-12-0{d}T10:00") for d in range(1, 6)), priced("2026-12-06T10:00", size=3000)]
    assert (past(ts, max_size=2)[-1], past(ts[1:], max_size=2)[-1]) == (["max_size"], [])


def test_the_score_counts_finished_trades_only_and_names_the_latest_first():
    ts = [priced("2026-12-01T10:00", 60, 10), priced("2026-12-02T10:00", 300, -30), priced("2026-12-03T10:00", 300, 5), priced("2026-12-04T10:00", None, None)]
    rules = {"max_hold": 2, "max_loss": 5}
    s = score(ts, past_rules(ts, rules, UTC, NOW), rules)
    assert (s["trades"], s["kept"], s["keptNet"], s["pastNet"]) == (3, 1, 10, -25)
    assert s["rules"] == [{"id": "max_loss", "trades": 0}, {"id": "max_hold", "trades": 2}] and [p["net"] for p in s["past"]] == [5, -30]


def watched(rules, **more):
    return {"id": 7, "symbol": "BTCUSDT", "exchange": "binance", "openedAt": iso(NOW), "rules": rules, "isOpen": True, "before": False, "upToDate": True, **more}


def test_reminders_are_about_trades_opened_under_the_plan_that_are_surely_open():
    chosen = {"rules": {"max_loss": 2, "max_hold": 12}}
    far = watched({"max_loss": 3.14159, "max_hold": 30.0})
    assert reminders(chosen, [watched({}), {**far, "before": True}, {**far, "upToDate": False}]) == []
    [r] = reminders(chosen, [far])
    assert sentence(r) == {"t": SENTENCES["max_loss"], "v": {"symbol": "BTCUSDT", "now": "3.1", "limit": "2"}}
    [note] = about_plan([r])
    assert (note["id"], note["href"], note["tone"]) == (f"plan:max_loss:binance:BTCUSDT:{iso(NOW)}", "/my-strategy", "info")
    [long] = reminders(chosen, [watched({"max_hold": 30.0})])
    assert plan_message([r, long])["body"] == "BTCUSDT has moved 3.1% against you. Your own limit is 2%. Other trades past your plan: 1."
    assert plan_message([long])["body"] == "BTCUSDT: open for 30 h. Your plan is up to 12 h." and plan_message([]) is None
    assert plan_message([{**r, "isOpen": False}])["body"] == "BTCUSDT closed 3.1% against you. Your own limit is 2%."


def test_every_rule_has_a_sentence_that_can_be_filled_in():
    for rule in ORDER:
        [r] = reminders({"rules": {rule: 5}}, [watched({rule: 7})])
        for language in WORDS:
            for one in (r, {**r, "isOpen": False}):
                said = plan_message([one, r], language)
                assert "{" not in said["body"] and "BTCUSDT" in said["body"]
                assert language == "en" or (said["title"] != plan_message([one])["title"] and "Your plan" not in said["body"] and "past your" not in said["body"])
