"""The bell: what it says, and what it leaves out."""
from test_money import UTC, trade
from traderboard.clock import DAY_MS, parse_ms
from traderboard.notifications import (KINDS, about_connections, about_gaps, about_import, about_liquidations, about_long_open, about_reviews, asked_change,
                                       finished_periods, in_order)

NOW = parse_ms("2026-12-23T12:00:00Z")


def gap(name, state, group="money"):
    return {"id": f"binance:{name}", "exchange": "binance", "group": group, "name": name, "state": state, "since": "2026-06-27", "note": {"t": "x"}}


def test_all_gaps_are_one_note_that_returns_only_when_they_change():
    one = {"items": [gap("p2p", "part"), gap("spot", "full", "trades"), gap("balance", "part", "balance"), gap("earn", "none")], "stopped": []}
    [first] = about_gaps(one)
    assert [g["name"] for g in first["gaps"]] == ["p2p"] and first["href"] == "/health"
    assert about_gaps(one)[0]["id"] == first["id"] != about_gaps({**one, "items": [*one["items"], gap("pay", "reading")]})[0]["id"]
    assert about_gaps({"items": [gap("spot", "full"), gap("files", "part", "trades")]}) == []


def test_a_stopped_connection_and_a_trade_open_too_long():
    [stopped] = about_connections({"stopped": [{"exchange": "okx", "market": "spot", "status": "refused", "since": "2026-12-20T08:00:00.000Z"}]})
    assert (stopped["tone"], stopped["at"], stopped["href"]) == ("bad", "2026-12-20T08:00:00.000Z", "/import")
    old = {"id": 7, "exchange": "binance", "symbol": "BTCUSDT", "openedAt": "2026-12-01T00:00:00.000Z", "hoursOpen": 500.0, "upToDate": True}
    now, unsure = about_long_open({"limitHours": 40.0, "open": [old, {**old, "id": 8, "upToDate": False}]})
    assert now["text"]["v"] == {"symbol": "BTCUSDT", "time": {"hours": 500.0}, "limit": {"hours": 40.0}} and now["href"] == "/trade/7"
    assert "Already closed?" in unsure["text"]["t"]


def test_the_last_whole_week_and_month_are_ready_to_review():
    assert finished_periods("2026-12-23") == [("week", "2026-12-13", "2026-12-19", 7), ("month", "2026-11-01", "2026-11-30", 14)]
    assert finished_periods("2026-12-20")[0][1:3] == ("2026-12-13", "2026-12-19")  # a Sunday starts a new week
    ts = [trade("2026-12-14T10:00", 30, 20), trade("2026-12-19T10:00", 30, -50), trade("2026-12-20T10:00", 30, 99), trade("2026-11-05T10:00", 30, 5), trade("2026-12-15T10:00", None, None)]
    [week] = about_reviews(ts, UTC, "2026-12-23")  # November was ready until the 14th
    assert (week["text"]["v"]["n"], week["text"]["v"]["net"], week["href"]) == (2, {"money": -30}, "/review?from=2026-12-13&to=2026-12-19")
    assert [n["id"] for n in about_reviews(ts, UTC, "2026-12-10")] == ["review:month:2026-11-01"]


def test_forced_closings_and_the_reminder_to_import():
    [forced] = about_liquidations([{**trade("2026-12-18T10:00", 30, -500), "symbol": "BTCUSDT", "liquidated": True}])
    assert forced["text"]["v"]["net"] == {"money": -500} and forced["tone"] == "warn"
    assert about_import(NOW - 6 * DAY_MS, False, NOW) == about_import(NOW - 60 * DAY_MS, True, NOW) == about_import(None, False, NOW) == []
    assert about_import(NOW - 8 * DAY_MS, False, NOW)[0]["id"] != about_import(NOW - 15 * DAY_MS, False, NOW)[0]["id"].replace(":2", ":1")


def test_what_needs_doing_comes_first_until_it_is_read():
    def n(id, tone, at, read=False):
        return {"id": id, "tone": tone, "at": at, "read": read}
    notes = [n("gaps", "info", None), n("old", "bad", "2026-12-01", True), n("new", "good", "2026-12-22"), n("now", "warn", None)]
    assert [x["id"] for x in in_order(notes)] == ["now", "new", "old", "gaps"] and in_order([]) == []


def test_only_sensible_changes_are_saved():
    assert asked_change({"read": ["a"], "off": ["gaps"]}) and asked_change({"off": []}) == {"off": []}
    for wrong in (None, {}, [], {"x": []}, {"read": "a"}, {"read": [1]}, {"read": [""]}, {"off": ["prices"]}, {"hide": ["a"] * 101}):
        assert asked_change(wrong) is None
    assert len(set(KINDS)) == len(KINDS)
