"""Phone alerts and the check-in before trading."""
import base64
import json

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from test_money import trade
from traderboard.alert_sender import due
from traderboard.alert_text import WORDS, check_in_message, import_message, long_open_message, money, pattern_message
from traderboard.alerts import asked_plan
from traderboard.check_in import compared, pattern_facts
from traderboard.clock import Clock, parse_ms
from traderboard.long_open import long_open
from traderboard.periods import add_days
from traderboard.push import CURVE, are_device_keys, authorization, is_push_address, point, raw, sealed, sender_from

RIYADH, HOUR = Clock("Asia/Riyadh"), 3_600_000


def text(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def private(key) -> str:
    return text(key.private_numbers().private_value.to_bytes(32))


# ---- Sending ----

def test_encryption_matches_the_worked_example_of_the_standard():
    # RFC 8291, Appendix A.
    message = sealed(b"When I grow up, I want to be a watermelon", raw("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"), raw("BTBZMqHH6r4Tts7J_aSIgg"),
                     ec.derive_private_key(int.from_bytes(raw("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")), CURVE), raw("DGv6ra1nlYgDCS1FRnbzlw"))
    assert text(message) == ("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_"
                             "yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN")


def test_the_push_service_can_check_who_is_sending():
    key = ec.generate_private_key(CURVE)
    sender = sender_from(text(point(key.public_key())), private(key), "mailto:alerts@example.com")
    token, public = authorization("https://fcm.googleapis.com/fcm/send/abc", sender, 1_800_000_000).removeprefix("vapid t=").split(", k=")
    claims = jwt.decode(token, key.public_key(), algorithms=["ES256"], audience="https://fcm.googleapis.com", options={"verify_exp": False})
    assert (public, claims) == (sender.public, {"aud": "https://fcm.googleapis.com", "exp": 1_800_000_000 + 12 * 3600, "sub": "mailto:alerts@example.com"})


def test_alerts_are_off_without_keys_that_belong_together():
    one, two = ec.generate_private_key(CURVE), ec.generate_private_key(CURVE)
    public = text(point(one.public_key()))
    assert sender_from(public, private(one), "mailto:a@b.co") and sender_from(public, private(one), "https://b.co")
    for wrong in (("", "", ""), (public, private(two), "mailto:a@b.co"), (public, private(one), "me"), (public, "?", "mailto:a@b.co"), (public, private(one), "")):
        assert sender_from(*wrong) is None


@pytest.mark.parametrize("address", ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/abc", "https://updates.push.services.mozilla.com/wpush/v2/x",
                                     "https://wns2-par02p.notify.windows.com/w/?token=x"])
def test_real_push_services_are_accepted(address):
    assert is_push_address(address)


@pytest.mark.parametrize("address", [
    "http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com.evil.com/x", "https://127.0.0.1/x", "not a url", "",
    "https://evilfcm.googleapis.com.co/x", "https://notfcm.googleapis.com/x", "https://a:b@fcm.googleapis.com/x", "https://fcm.googleapis.com\\@evil.com/x", "https://evil.com#.push.apple.com",
    "https://evil.com\n.push.apple.com/", "https://fcm.googleapis.com/" + "x" * 1000])
def test_anything_else_is_not(address):
    assert not is_push_address(address)


def test_device_keys_are_checked():
    public, secret = text(point(ec.generate_private_key(CURVE).public_key())), text(bytes(16))
    assert are_device_keys(public, secret)
    for wrong in ((text(b"\4" * 65), secret), (public, "short"), ("", ""), ("ä", secret), (public[:44], secret)):
        assert not are_device_keys(*wrong)


# ---- When ----

def test_an_alert_is_due_for_an_hour_from_its_time_on_chosen_days_in_the_traders_zone():
    plan = {"check_in_time": "08:30", "check_in_days": 0b0011111, "pattern_time": None, "pattern_days": 127, "import_time": None, "import_days": 64}  # Sunday to Thursday
    # 17 December 2026 is a Thursday.
    for moment, expected in (("2026-12-17T05:29", []), ("2026-12-17T05:30", ["check_in"]), ("2026-12-17T06:29", ["check_in"]), ("2026-12-17T06:30", []), ("2026-12-18T05:40", [])):
        assert due(plan, RIYADH, parse_ms(moment)) == expected
    assert due({**plan, "import_time": "00:10"}, RIYADH, parse_ms("2026-12-18T21:20")) == ["import"]  # already Saturday there


def test_only_a_whole_plan_that_makes_sense_is_saved():
    off, on = {"time": None, "days": 127}, {"time": "08:30", "days": 1}
    good = {"checkIn": on, "pattern": off, "importReminder": {"time": None, "days": 0}}
    assert asked_plan(good) == {"check_in_time": "08:30", "check_in_days": 1, "pattern_time": None, "pattern_days": 127, "import_time": None, "import_days": 0}
    assert asked_plan({**good, "longOpen": True, "planDrift": False}) == {**asked_plan(good), "long_open": True, "plan_drift": False}
    for wrong in (None, [], {}, {**good, "more": 1}, {**good, "longOpen": 1}, {**good, "planDrift": None}, {**good, "pattern": None}, {k: v for k, v in good.items() if k != "pattern"},
                  *({**good, "checkIn": {**on, **slot}} for slot in ({"time": "24:00"}, {"time": "8:30"}, {"time": "08:30\n"}, {"days": 0}, {"days": 128}, {"days": True}, {"days": 1.5}, {"time": 830}, {"x": 1}))):
        assert asked_plan(wrong) is None, wrong


# ---- What ----

def at(day, net, hour=14):
    """A trade of half an hour, opened at this hour in Riyadh."""
    return trade(f"{add_days(day, -1) if hour < 3 else day}T{(hour - 3) % 24:02}:00", 30, net, zone=RIYADH)


def test_todays_weekday_is_named_only_when_it_is_clearly_the_weakest():
    # Thursdays lose and Mondays win, for ten weeks.
    ts = sorted((t for w in range(1, 11) for t in (at(add_days("2026-12-17", -7 * w), -30), at(add_days("2026-12-14", -7 * w), 20))), key=lambda t: t["opened_ms"])
    assert pattern_facts(ts, "2026-12-17", RIYADH)[0] == {"kind": "weekday", "weekday": 4, "days": 10, "avgNet": -30, "otherAvgNet": 20}
    assert all(f["kind"] != "weekday" for f in pattern_facts(ts, "2026-12-14", RIYADH))


def test_the_costliest_habit_of_the_last_30_days_is_named_and_today_does_not_count():
    ts = [t for d in range(1, 7) for t in (at(f"2026-12-{d:02}", -20, 2), at(f"2026-12-{d:02}", 25, 15))]  # the nights lose
    facts = pattern_facts([*ts, at("2026-12-17", -500, 2)], "2026-12-17", RIYADH)
    assert facts == [{"kind": "behaviour", "id": "late_night", "trades": 6, "net": -120}]
    assert pattern_message("en", facts) == {"title": "Your pattern for today", "body": 'Without "late-night trades", your last 30 days would be $\u00a0120.00 better.', "url": "/review", "tag": "pattern"}
    assert "\u2066$\u00a0120.00\u2069" in pattern_message("ar", facts)["body"]
    assert pattern_message("en", []) is None and pattern_message("xx", facts) == pattern_message(None, facts) == pattern_message("en", facts)


def test_every_language_has_words_for_everything():
    facts = [{"kind": "weekday", "weekday": 4, "days": 10, "avgNet": -30, "otherAvgNet": 20},
             *({"kind": "behaviour", "id": h, "trades": 6, "net": -1234.565} for h in ("liquidated", "quick_after_loss", "bigger_after_loss", "held_losers", "late_night", "busy_days", "chasing", "lottery"))]
    for language in WORDS:
        body = pattern_message(language, facts)["body"]
        assert body.count("\n") == 8 and body.count("$\u00a01,234.57") == 8 and "{" not in body and check_in_message(language)["body"]
    assert "Thursday" in pattern_message("en", facts)["body"] and "jueves" in pattern_message("es", facts)["body"]


def test_days_with_a_mood_are_compared_with_other_noted_days_only_with_enough_of_each():
    days = [{"mood": m, "sleep": s, "net": n} for m, s, n in (("anxious", "poor", -40), ("anxious", "poor", -20), ("anxious", "good", 0), ("focused", "good", 30), ("focused", "good", 10), ("neutral", None, 20))]
    assert compared(days, "mood", "anxious") == {"key": "anxious", "days": 3, "avgNet": -20, "otherDays": 3, "otherAvgNet": 20}
    assert compared(days, "sleep", "poor") is None  # only two poor nights
    assert compared(days, "mood", None) is None


def test_the_import_reminder_waits_a_day_and_needs_earlier_trades():
    now = parse_ms("2026-12-18T06:00")
    assert import_message("en", None, now) is None and import_message("en", parse_ms("2026-12-17T20:00"), now) is None
    assert ": 3." in import_message("en", parse_ms("2026-12-14T20:00"), now)["body"]


def test_the_long_open_alert_says_how_long_against_what_and_how_such_trades_ended():
    now = parse_ms("2026-12-20")

    def futures(number, hours, net, days_ago=0):
        opened = now - days_ago * 24 * HOUR if net is not None else now - int(hours * HOUR)
        return {"id": number, "symbol": "ETHUSDT", "exchange": "binance", "direction": "short", "opened_ms": opened, "closed_ms": None if net is None else opened + int(hours * HOUR), "is_open": net is None, "net": net}

    found = long_open([*(futures(i, i + 1, 10, i + 20) for i in range(10)), futures(11, 30, -200, 31), futures(100, 9.5, None), futures(101, 60, None)], now)
    one = long_open_message("en", {**found, "open": found["open"][1:]})
    assert one["body"] == "ETHUSDT short: open for 10 h. 9 in 10 of your winning trades had closed by 9 h. Your past trades open this long: 2, won 50%, result -$\u00a0190.00."
    assert (one["url"], one["tag"]) == ("/trade/100", "long_open")
    both = long_open_message(None, found)
    assert both["body"].startswith("ETHUSDT short: open for 3 d. Other trades open this long: 1. ") and both["url"] == "/positions"
    assert long_open_message("en", {**found, "open": []}) is None and len(json.dumps(both)) < 3000
    # Every language has every sentence, with the same values in it.
    for language, words in WORDS.items():
        assert words.keys() == WORDS["en"].keys(), language
        said = long_open_message(language, found)
        assert "{" not in said["body"] and "ETHUSDT" in said["body"] and "-$\u00a0190.00" in said["body"]
        assert language == "en" or said["title"] != both["title"]


def test_money_in_alerts_always_has_its_sign():
    assert [money(n) for n in (0, 0.125, -1234567.891, 5)] == ["$\u00a00.00", "$\u00a00.13", "-$\u00a01,234,567.89", "$\u00a05.00"]
