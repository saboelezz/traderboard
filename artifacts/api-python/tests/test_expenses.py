"""Expenses: which days they are paid, and what can be saved."""
from traderboard.expenses import paid_days, row_of, wrong_fields

TODAY = "2026-12-27"
GOOD = {"name": " Charting ", "category": "subscriptions", "amount": 30, "repeats": "monthly", "from": "2026-01-31"}


def test_the_days_a_subscription_is_paid():
    assert paid_days("monthly", "2026-01-31", None, "2026-01-01", "2026-04-30") == ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]
    assert paid_days("monthly", "2026-01-31", "2026-03-30", "2026-02-01", "2026-12-31") == ["2026-02-28"]
    assert paid_days("quarterly", "2025-11-15", None, "2026-01-01", "2026-12-31") == ["2026-02-15", "2026-05-15", "2026-08-15", "2026-11-15"]
    assert paid_days("yearly", "2024-02-29", None, "2025-01-01", "2028-12-31") == ["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]
    assert paid_days("weekly", "2026-12-01", None, "2026-12-09", "2026-12-27") == ["2026-12-15", "2026-12-22"]
    assert paid_days("weekly", "2026-12-01", None, "2026-12-08", "2026-12-08") == ["2026-12-08"]


def test_once_and_outside_the_dates():
    assert paid_days("once", "2026-05-05", None, "2026-05-01", "2026-05-31") == ["2026-05-05"]
    assert paid_days("once", "2026-05-05", None, "2026-06-01", "2026-06-30") == []
    assert paid_days("monthly", "2026-12-28", None, "2026-01-01", TODAY) == []


def test_periods_side_by_side_hold_every_payment_once():
    for repeats in ("weekly", "monthly", "quarterly", "yearly"):
        whole = paid_days(repeats, "2025-01-30", None, "2025-01-01", "2026-12-31")
        parts = [d for y in (2025, 2026) for m in range(1, 13) for d in paid_days(repeats, "2025-01-30", None, f"{y}-{m:02}-01", f"{y}-{m:02}-31" if m in (1, 3, 5, 7, 8, 10, 12) else f"{y}-{m:02}-{28 if m == 2 else 30}")]
        assert parts == whole and len(set(whole)) == len(whole)


def test_what_can_be_saved():
    assert wrong_fields(GOOD, TODAY) == []
    assert row_of(GOOD) == {"name": "Charting", "category": "subscriptions", "amount": 30.0, "repeats": "monthly", "first_day": "2026-01-31", "last_day": None, "note": None}
    assert row_of({**GOOD, "repeats": "once", "until": "2026-05-01"})["last_day"] is None
    for change, field in (({"name": "  "}, "name"), ({"category": "food"}, "category"), ({"amount": 0}, "amount"), ({"amount": "30"}, "amount"), ({"amount": True}, "amount"), ({"amount": float("nan")}, "amount"),
                          ({"repeats": "daily"}, "repeats"), ({"repeats": []}, "repeats"), ({"from": "2026-02-30"}, "from"), ({"from": "2099-01-01"}, "from"), ({"until": "2025-12-31"}, "until"), ({"note": "x" * 301}, "note")):
        assert wrong_fields({**GOOD, **change}, TODAY) == [field]
    assert wrong_fields({**GOOD, "user_id": "someone"}, TODAY) == [""] == wrong_fields("text", TODAY)
