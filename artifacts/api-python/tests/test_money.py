"""The dashboard's cards, the statement, coins over time, the four answers and the calendar."""
from datetime import datetime, timezone

from pytest import approx

from traderboard.board import why
from traderboard.calendar_year import day_line
from traderboard.clock import Clock, to_ms
from traderboard.money import Days, money_board
from traderboard.periods import asked_span
from traderboard.rounding import cents
from traderboard.statement import coins_over_time, statement
from traderboard.trades import by_name, trade_filter

UTC, count = Clock(), iter(range(1, 10_000))


def trade(opened: str, minutes: float | None = 30, net: float | None = 10, size: float = 1000, symbol="BTCUSDT", fees: float = 1, zone=UTC, **more):
    ms = to_ms(datetime.fromisoformat(opened).replace(tzinfo=timezone.utc))
    side = more.get("side", "long")
    return {"id": next(count), "opened_ms": ms, "closed_ms": None if minutes is None else ms + int(minutes * 60_000), "day": zone.day(ms), "net": net, "fees": fees,
            "realized_pnl": None if net is None else net + fees, "notional": size, "symbol": symbol, "instrument_type": "futures", "exchange": "binance",
            "long": side == "long", "side": side, "direction": side, "liquidated": False, **more}


def periods(today, n, by="month"):
    return asked_span(by, str(n), "", "", today, None).columns


def habit(board, name):
    return next(h for h in board["habits"] if h["id"] == name)


def test_habit_lines_and_other_trades_add_up_and_each_trade_counts_once():
    history = [trade(f"2026-11-0{i + 1}T10:00", 60, 5) for i in range(9)]
    b = money_board([
        trade("2026-12-01T10:00", 30, -50),
        trade("2026-12-01T10:40", 20, -30, 3000),  # ten minutes later and three times the size: quick AND bigger
        trade("2026-12-01T14:00", 60, 40),
        trade("2026-12-02T03:00", 30, -20, symbol="ETHUSDT"),
        trade("2026-12-02T12:00", 20, 25, symbol="ETHUSDT"),
    ], history, UTC)
    assert (habit(b, "quick_after_loss")["trades"], habit(b, "quick_after_loss")["net"]) == (1, -30)
    assert habit(b, "bigger_after_loss")["trades"] == 0  # already counted under quick re-entry
    assert habit(b, "late_night")["trades"] == 1
    assert b["habitsNet"] + b["other"]["net"] == approx(b["totals"]["net"]) == approx(-35)
    assert b["habitTrades"] + b["other"]["trades"] == b["totals"]["finished"]


def test_a_liquidated_trade_is_counted_once_under_liquidations():
    # The second trade also came right after a loss: it still belongs to one line only.
    b = money_board([trade("2026-10-01T12:00", 60, -10), trade("2026-10-01T13:00", 60, -200, liquidated=True), trade("2026-10-03T12:00", 60, 50)], [], UTC)
    assert habit(b, "liquidated") == {"id": "liquidated", "trades": 1, "net": -200, "fees": 1}
    assert sum(h["trades"] for h in b["habits"]) == b["habitTrades"] and b["habitsNet"] + b["other"]["net"] == -160


def test_coins_best_first_and_open_trades_counted_without_money():
    b = money_board([trade("2026-12-01T10:00", 30, -50), trade("2026-12-01T10:40", 20, -30), trade("2026-12-01T14:00", 60, 90, symbol="SOLUSDT"),
                     trade("2026-12-03T10:00", None, None)], [], UTC)
    assert [c["symbol"] for c in b["coins"]] == ["SOLUSDT", "BTCUSDT"]
    assert b["coins"][1] == {"symbol": "BTCUSDT", "market": "futures", "trades": 2, "wins": 0, "winRate": 0, "gross": -78, "fees": 2, "net": -80, "habitNet": -30, "habitTrades": 1}
    t = b["totals"]
    assert (t["trades"], t["open"], t["finished"], t["net"], t["tradingDays"]) == (4, 1, 3, 10, 2)
    empty = money_board([], [], UTC)["totals"]
    assert (empty["gross"], empty["net"], empty["winRate"]) == (None, 0, None)


def test_every_split_adds_up_to_the_result():
    b = money_board([trade("2026-12-01T10:00", 30, -50), trade("2026-12-01T21:00", 60, 30, side="short", exchange="bybit"),
                     trade("2026-12-06T02:00", 60, 90, symbol="SOLUSDT", instrument_type="spot")], [], UTC, groups=True)["groups"]
    assert all(sum(r["net"] for r in rows) == 70 for rows in b.values())
    assert [(r["key"], r["trades"]) for r in b["side"]] == [("long", 2), ("short", 1)]
    assert [[r["key"] for r in b[k]] for k in ("exchange", "market", "day")] == [["binance", "bybit"], ["spot", "futures"], ["2026-12-01", "2026-12-06"]]


def test_a_filter_narrows_the_numbers_but_habits_are_found_in_all_trades():
    b = money_board([trade("2026-12-01T10:00", 30, -50), trade("2026-12-01T10:40", 20, -30, symbol="SOLUSDT"), trade("2026-12-01T14:00", 60, 40, symbol="SOLUSDT")],
                    [], UTC, trade_filter("sol"))
    assert (b["totals"]["finished"], b["totals"]["net"], habit(b, "quick_after_loss")["trades"]) == (2, 10, 1)
    t = lambda symbol, **more: trade("2026-12-01T10:00", symbol=symbol, exchange="bybit", **more)
    assert [trade_filter("btc")(t(s)) for s in ("BTCUSDT", "BTC/USDT", "BTC-USDT-SWAP", "WBTCUSDT", "ETHBTC")] == [True, True, True, False, False]
    assert trade_filter("PEPE")(t("1000PEPEUSDT")) and trade_filter("1000PEPEUSDT")(t("1000PEPEUSDT"))
    assert trade_filter("", "Bybit", "futures", "long")(t("SOLUSDT")) and not trade_filter(side="short")(t("SOLUSDT")) and not trade_filter(market="spot")(t("SOLUSDT"))


def test_the_90_days_before_a_period():
    days = Days([trade(f"{d}T10:00") for d in ("2026-09-01", "2026-09-02", "2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01")])
    assert [t["day"] for t in days.before("2026-12-01")] == ["2026-09-02", "2026-11-30"]
    assert [t["day"] for t in days.between("2026-12-01", "2026-12-31")] == ["2026-12-01", "2026-12-31"]


STATEMENT = [
    trade("2026-11-03T10:00", net=98, fees=2, instrument_type="spot"), trade("2026-11-04T10:00", net=-41, exchange="bybit"),
    trade("2026-12-01T10:00", net=57, fees=3, exchange="bybit"), trade("2026-12-02T10:00", net=-82, fees=2, instrument_type="spot"),
    trade("2026-12-02T12:00", net=-1, fees=1, symbol="SOLUSDT", instrument_type="spot"), trade("2026-12-05T10:00", None, None),
]


def test_the_statement_adds_up_in_every_column_and_in_total():
    s = statement(STATEMENT, periods("2026-12-20", 2), UTC)
    for c in [*s["months"], s["total"]]:
        assert c["winGross"] + c["lossGross"] - c["feesTotal"] == approx(c["net"]) == approx(c["habitsNet"] + c["other"]["net"])
        assert c["habitTrades"] + c["other"]["trades"] == c["finished"]
        # A line's coins add up to the line.
        assert [sum(f[k] for f in c["coins"]) for k in ("won", "lost", "fees", "trades")] == [approx(c[k]) for k in ("winGross", "lossGross", "feesTotal", "finished")]
    assert [c["net"] for c in s["months"]] == [approx(57), approx(-26)]
    december = s["months"][1]
    # A trade that broke even before fees still counts as finished.
    assert (december["winTrades"], december["lossTrades"], december["finished"], december["open"]) == (1, 1, 3, 1)
    # Spot and futures of a coin are one line.
    assert s["total"]["coins"] == [{"symbol": "BTCUSDT", "trades": 4, "won": 160, "lost": -120, "fees": 8}, {"symbol": "SOLUSDT", "trades": 1, "won": 0, "lost": 0, "fees": 1}]
    assert (s["total"]["month"], s["total"]["from"], s["total"]["open"], s["total"]["tradingDays"]) == ("total", "2026-11-01", 1, 4)


def test_a_trade_belongs_to_the_traders_own_day():
    riyadh = Clock("Asia/Riyadh")  # 22:30 UTC on 30 November is 1:30 on 1 December there
    for zone, finished in ((UTC, [1, 0]), (riyadh, [0, 1])):
        mine = [trade("2026-11-30T22:30", zone=zone)]
        assert [c["finished"] for c in statement(mine, periods("2026-12-20", 2), zone)["months"]] == finished
        assert [c["trades"] for c in coins_over_time(mine, periods("2026-12-20", 2))["coins"][0]["months"]] == finished


def test_coins_over_time_tell_an_empty_month_from_breaking_even():
    trades = [trade("2026-09-30T12:00", net=500), trade("2026-10-05T12:00", net=-40), trade("2026-10-06T12:00", net=10), trade("2026-11-02T12:00", net=25, symbol="SOLUSDT"),
              trade("2026-12-02T12:00", net=-5), trade("2026-12-03T12:00", None, None, symbol="SOLUSDT")]
    r = coins_over_time(trades, periods("2026-12-20", 3))
    assert [(c["symbol"], c["net"], c["trades"], c["wins"], c["losingMonths"], c["activeMonths"]) for c in r["coins"]] == [("SOLUSDT", 25, 1, 1, 0, 1), ("BTCUSDT", -35, 3, 1, 2, 2)]
    assert [m["net"] for m in r["coins"][1]["months"]] == [-30, None, -5]
    s = statement(trades, periods("2026-12-20", 3), UTC)
    assert [m["net"] for m in s["months"]] == [approx(sum(c["months"][i]["net"] or 0 for c in r["coins"])) for i in range(3)]


def test_the_four_answers():
    t = lambda net, hours, forced=False: trade("2026-03-01T00:00", None if hours is None else hours * 60, net, liquidated=forced)
    a = why([*(t(10, 0.5) for _ in range(16)), t(20, 1), t(-50, 24), t(-200, 168, True), t(-30, None), t(None, None)])
    assert a["enough"] and (a["total"]["trades"], a["total"]["net"], a["total"]["wins"], a["total"]["first"]) == (20, -100, 17, "2026-03-01T00:00:00.000Z")
    assert [(h["key"], h["trades"], h["net"]) for h in a["held"]] == [("hour", 16, 160), ("day", 1, 20), ("week", 1, -50), ("longer", 1, -200)]
    assert a["liquidated"] == {"trades": 1, "net": -200, "wins": 0, "others": 100}
    assert a["worst"] == {"trades": 2, "net": -250, "wins": 0, "others": 150, "rest": 18}
    assert a["sizes"]["avgLoss"] == approx(280 / 3)
    # Winning three in four at these sizes gives a result of zero.
    assert why([t(100, 1), t(-300, 1)])["sizes"]["breakEven"] == 0.75
    assert why([t(100, 1)])["sizes"]["breakEven"] is None and not why([])["enough"]


def test_a_calendar_day():
    d = day_line("2026-12-01", [trade("2026-12-01T10:00", net=9.005, fees=1), trade("2026-12-01T11:00", net=-5, instrument_type="spot", side="short")], ["fomo", "plan", "plan"])
    assert (d["tradeCount"], d["winCount"], d["lossCount"], d["longs"], d["shorts"], d["topTags"]) == (2, 1, 1, 1, 1, ["plan", "fomo"])
    assert (d["grossGains"], d["grossLosses"], d["largestLoss"], d["volume"]) == (10.01, -4, -5, 2000)
    assert [cents(x) for x in (0.125, -0.125, 2.5)] == [0.13, -0.12, 2.5]  # halves go up, as in the browser
    small = day_line("2026-12-01", [trade("2026-12-01T10:00", net=0.0021, size=0.0456, fees=0.0001)], [], 8)  # in Bitcoin
    assert (small["volume"], small["largestWin"], small["grossGains"]) == (0.0456, 0.0021, 0.0022)


def test_names_sort_signs_first():
    assert sorted(["BTCUSDT", "BTCUSD_PERP", "1INCH", "AAVE"], key=by_name) == ["1INCH", "AAVE", "BTCUSD_PERP", "BTCUSDT"]
