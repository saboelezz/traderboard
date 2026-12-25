"""Which days a card or a statement's column covers."""
from traderboard.periods import add_days, against_last_year, asked_span, columns_of, days_between, tile_range, week_start


def tile(name, today="2026-12-19"):  # a Saturday
    r = tile_range(name, today)
    return r and (r["from"], r["to"], r["prevFrom"], r["prevTo"])


def test_a_running_period_is_compared_with_the_same_number_of_days():
    assert tile("today") == ("2026-12-19", "2026-12-19", "2026-12-18", "2026-12-18")
    assert tile("yesterday") == ("2026-12-18", "2026-12-18", "2026-12-17", "2026-12-17")
    assert tile("last7") == ("2026-12-13", "2026-12-19", "2026-12-06", "2026-12-12")
    assert tile("last30") == ("2026-11-20", "2026-12-19", "2026-10-21", "2026-11-19")
    assert tile("week") == ("2026-12-13", "2026-12-19", "2026-12-06", "2026-12-12")
    assert tile("month") == ("2026-12-01", "2026-12-19", "2026-11-01", "2026-11-19")
    assert tile("quarter", "2026-11-15") == ("2026-10-01", "2026-11-15", "2026-07-01", "2026-08-15")
    # 31 March: February has fewer days, so the comparison stops at its last day.
    assert tile("month", "2027-03-31") == ("2027-03-01", "2027-03-31", "2027-02-01", "2027-02-28")
    assert [tile_range(n, "2026-12-19")["partial"] for n in ("week", "year", "today", "lastMonth", "month-2")] == [True, True, False, False, False]


def test_a_finished_period_is_compared_with_the_one_before():
    assert tile("lastWeek") == ("2026-12-06", "2026-12-12", "2026-11-29", "2026-12-05")
    assert tile("lastMonth") == ("2026-11-01", "2026-11-30", "2026-10-01", "2026-10-31")
    assert tile("lastMonth", "2027-01-05") == ("2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30")
    assert tile("lastQuarter", "2026-02-10") == ("2025-10-01", "2025-12-31", "2025-07-01", "2025-09-30")
    assert tile("lastYear", "2026-05-01") == ("2025-01-01", "2025-12-31", "2024-01-01", "2024-12-31")
    assert tile("week-2", "2026-12-23") == ("2026-12-06", "2026-12-12", "2026-11-29", "2026-12-05")
    assert tile("month-12", "2026-12-23") == ("2025-12-01", "2025-12-31", "2025-11-01", "2025-11-30")
    assert tile("quarter-2", "2026-12-23") == ("2026-04-01", "2026-06-30", "2026-01-01", "2026-03-31")
    assert [tile_range(n, "2026-12-23")["key"] for n in ("week-2", "month-12", "lastWeek", "custom:2026-01-01:2026-01-02")] == ["weekAgo", "monthAgo", "lastWeek", "custom"]


def test_own_dates_and_names_we_do_not_know():
    assert tile("custom:2026-03-01:2026-03-10") == ("2026-03-01", "2026-03-10", "2026-02-19", "2026-02-28")
    assert tile("custom:2024-02-29:2024-03-01")[:2] == ("2024-02-29", "2024-03-01")
    for wrong in ("", "nonsense", "month-1", "month-13", "year-2", "custom:2025-02-29:2025-03-01", "custom:2026-02-01:2026-01-01", "custom:1990-01-01:2026-01-01",
                  "custom:0001-01-01:0001-01-02", "custom:9999-01-01:9999-12-31"):
        assert tile(wrong) is None, wrong


def test_the_same_dates_last_year():
    r = against_last_year(tile_range("month", "2026-12-23"))
    assert (r["from"], r["to"], r["prevFrom"], r["prevTo"]) == ("2026-12-01", "2026-12-23", "2025-12-01", "2025-12-23")
    assert against_last_year(tile_range("today", "2028-02-29"))["prevFrom"] == "2027-02-28"


TODAY = "2026-12-23"  # a Wednesday


def span(by="", count="", first="", last="", oldest=None):
    return asked_span(by, count, first, last, TODAY, oldest)


def test_the_last_columns_end_with_the_one_still_running():
    assert week_start(TODAY) == "2026-12-20"
    assert span("week", "2").columns == [{"month": "2026-12-13", "from": "2026-12-13", "to": "2026-12-19", "partial": False},
                                         {"month": "2026-12-20", "from": "2026-12-20", "to": TODAY, "partial": True}]
    assert [(c["month"], c["to"]) for c in span("month", "3").columns] == [("2026-10", "2026-10-31"), ("2026-11", "2026-11-30"), ("2026-12", TODAY)]
    assert [(c["from"], c["to"], c["partial"]) for c in span("quarter", "2").columns] == [("2026-07-01", "2026-09-30", False), ("2026-10-01", TODAY, True)]
    assert [(c["from"], c["to"]) for c in span("year", "2").columns] == [("2025-01-01", "2025-12-31"), ("2026-01-01", TODAY)]
    assert [len(span("month", n).columns) for n in ("", "0", "x", "999")] == [6, 6, 6, 60]


def test_chosen_dates_are_kept_to_the_day_and_cut_columns_marked():
    assert [(c["from"], c["to"], c.get("cut", False)) for c in span("month", first="2026-08-10", last="2026-10-05").columns] == [
        ("2026-08-10", "2026-08-31", True), ("2026-09-01", "2026-09-30", False), ("2026-10-01", "2026-10-05", True)]
    assert span(first="2026-12-01", last="2027-05-01").last == TODAY  # never past today
    for first, last in (("2026-12-10", "2026-12-01"), ("2026-02-30", "2026-12-01"), ("2026-12-01", ""), ("2027-01-01", "2027-02-01")):
        assert span(first=first, last=last) is None


def test_columns_follow_each_other_without_a_gap():
    for by in ("week", "month", "quarter", "year"):
        c = columns_of("2023-02-17", TODAY, by, TODAY)
        assert (c[0]["from"], c[-1]["to"]) == ("2023-02-17", TODAY)
        assert all(days_between(a["to"], b["from"]) == 1 for a, b in zip(c, c[1:]))


def test_a_span_too_long_for_its_step_moves_up():
    s = span("week", first="2022-01-01", last=TODAY)
    assert (s.by, s.steps, s.columns[0]["from"]) == ("month", ["month", "quarter", "year"], "2022-01-01")
    assert span("quarter", "all", oldest="2025-05-09").first == "2025-04-01"
    assert span("week", "all", oldest="2020-05-09").columns[0]["from"] == "2020-04-01"  # too many weeks and months: quarters
    assert len(span("month", "all").columns) == 1
    assert add_days("2026-12-31", 1) == "2027-01-01"
