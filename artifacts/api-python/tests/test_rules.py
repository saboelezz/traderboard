"""The rules moved from the older server, checked without a database or a network."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from traderboard import auth, settings
from traderboard.clock import Clock, iso, to_ms
from traderboard.coin_moves import biggest_day_rise, pair_of, rise_before
from traderboard.currency import daily_rates
from traderboard.habits import find_habits, main_habit
from traderboard.main import Limit
from traderboard.periods import add_days
from traderboard.trades import plain

HOUR, DAY = 3_600_000, 86_400_000
UTC = Clock()


def at(text: str) -> int:
    return to_ms(datetime.fromisoformat(text).replace(tzinfo=timezone.utc))


def trade(id: int, opened: str, minutes: float | None = 60, net: float | None = 10, notional: float = 100, **more):
    ms = at(opened)
    return {"id": id, "opened_ms": ms, "closed_ms": None if minutes is None else ms + int(minutes * 60_000), "net": net,
            "notional": notional, "liquidated": False, "long": True, "day": UTC.day(ms), **more}


def habits_of(period, history=()):
    return {k: v for k, v in find_habits(list(period), list(history), UTC).items() if v}


def test_soon_and_bigger_after_a_loss():
    history = [trade(i, f"2026-01-{i:02d}T10:00") for i in range(1, 7)]
    loss = trade(10, "2026-02-01T10:00", 30, -5)
    soon = trade(11, "2026-02-01T11:00")         # 30 minutes after the loss closed: still soon
    later = trade(12, "2026-02-01T11:01", notional=150)
    assert habits_of([loss, soon], history) == {11: {"quick_after_loss"}}
    assert habits_of([loss, later], history) == {12: {"bigger_after_loss"}}


def test_losers_held_longer_than_twice_the_usual_winner():
    wins = [trade(i, f"2026-01-0{i}T08:00", 60) for i in range(1, 6)]
    short, long = trade(11, "2026-01-07T08:00", 120, -1), trade(12, "2026-01-09T08:00", 121, -1)
    assert habits_of([*wins, short, long]) == {12: {"held_losers"}}
    assert habits_of([*wins[1:], long]) == {}  # four winners are too few to know what is usual
    assert habits_of([trade(13, "2026-04-20T08:00", 121, -1)], wins) == {}  # and so are winners of more than 90 days ago


def test_a_trade_shows_the_same_habits_whatever_dates_are_asked_for():
    days = [f"2026-{m:02d}-{d:02d}" for m in range(1, 7) for d in range(1, 28, 3)]
    trades = [trade(100 * i + k, f"{day}T{6 + 2 * k:02d}:{7 * i % 60:02d}", 20 + (i * k * 37) % 300, (-1) ** (i + k) * 5, 100 + (i * 53) % 400)
              for i, day in enumerate(days) for k in range(1 + (i % 7 == 0) * 4 + i % 2)]
    whole = find_habits(trades, [], UTC)
    assert {h for v in whole.values() for h in v} >= {"held_losers", "busy_days"}
    for month in range(4, 7):  # 90 days of trades before each of these
        first = f"2026-{month:02d}-01"
        mine, before = [t for t in trades if t["day"][:7] == first[:7]], [t for t in trades if add_days(first, -90) <= t["day"] < first]
        assert find_habits(mine, before, UTC) == {t["id"]: whole[t["id"]] for t in mine}


def test_busy_days_night_and_forced_closes():
    calm = [trade(i, f"2026-01-{i:02d}T12:00") for i in range(1, 6)]
    busy = [trade(10 + i, f"2026-01-10T{12 + 2 * i}:00") for i in range(3)]
    assert habits_of(busy, calm) == {10: {"busy_days"}, 11: {"busy_days"}, 12: {"busy_days"}}
    night = trade(1, "2026-01-01T05:59", liquidated=True, rise_24h=0.1, biggest_day=0.2)
    assert habits_of([night]) == {1: {"liquidated", "late_night", "chasing", "lottery"}}
    assert main_habit({"lottery", "late_night"}) == "late_night" and main_habit(set()) is None


def test_coin_prices():
    noon = at("2026-03-10T12:30")
    closes = {noon // HOUR * HOUR - HOUR: 110.0, noon // HOUR * HOUR - HOUR - DAY: 100.0}
    assert rise_before(closes, noon) == pytest.approx(0.1)
    start = at("2026-03-10T00:00")
    days = {start - k * DAY - HOUR: 100.0 for k in range(31)} | {start - 5 * DAY - HOUR: 130.0}
    assert biggest_day_rise(days, noon) == pytest.approx(0.3)
    assert biggest_day_rise(dict(list(days.items())[:15]), noon) is None
    assert [pair_of(*x) for x in [("BTC/USDT", "BTC"), ("BTC-USDT-SWAP", "BTC"), ("BTCUSD_PERP", "BTC"), ("USDCUSDT", "USDC")]] == ["BTCUSDT"] * 3 + [None]


def test_days_follow_the_customers_clock():
    riyadh, cairo = Clock("Asia/Riyadh"), Clock("Africa/Cairo")
    assert riyadh.day(at("2026-01-01T21:00")) == "2026-01-02" and riyadh.hour(at("2026-01-01T21:00")) == 0
    assert riyadh.start_of_day("2026-01-02") == datetime(2026, 1, 1, 21, tzinfo=timezone.utc)
    # The night the clock jumps from 00:00 to 01:00: that day is 23 hours long.
    assert cairo.end_of_day("2026-04-24") - cairo.start_of_day("2026-04-24") == timedelta(hours=23)
    assert iso(at("2026-01-01T21:00") + 7) == "2026-01-01T21:00:00.007Z"


@pytest.mark.anyio
async def test_pegged_money():
    assert await daily_rates("SAR", "2026-01-01", "2026-01-02") == {"2026-01-01": 3.75, "2026-01-02": 3.75}


def test_coin_names_and_limit():
    assert [plain(x) for x in ("btc/usdt", "1000PEPEUSDT", "1INCHUSDT")] == ["BTCUSDT", "PEPEUSDT", "1INCHUSDT"]
    few = Limit(2, 60)
    assert [few.wait("a") > 0 for _ in range(3)] == [False, False, True] and few.wait("b") == 0


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_only_our_own_valid_sign_ins(monkeypatch):
    ours, other = (rsa.generate_private_key(public_exponent=65537, key_size=2048) for _ in range(2))
    pem = ours.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    monkeypatch.setattr(settings, "CLERK_JWT_KEY", pem)
    now = datetime.now(timezone.utc)
    good = {"sub": "user_1", "exp": now + timedelta(minutes=1), "nbf": now, "iat": now}
    sign = lambda claims, key=ours, alg="RS256": jwt.encode(claims, key, alg, headers={"kid": "k"})
    assert await auth.user_of(sign(good)) == "user_1"
    assert await auth.user_of(sign(good, other)) is None
    assert await auth.user_of(sign({**good, "exp": now - timedelta(minutes=1)})) is None
    assert await auth.user_of(sign({**good, "nbf": now + timedelta(minutes=1)})) is None
    assert await auth.user_of(sign({**good, "sub": "example"})) is None
    assert await auth.user_of(sign({**good, "sts": "pending"})) is None
    assert await auth.user_of(jwt.encode(good, None, "none", headers={"kid": "k"})) is None
    assert await auth.user_of("nonsense") is None
