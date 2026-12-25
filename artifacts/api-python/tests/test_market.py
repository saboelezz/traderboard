"""The Fundamentals page: the market's parts, and how the customer trades in it."""
import asyncio
import json
from datetime import date, datetime, timezone

import httpx
from pytest import approx
from starlette.requests import Request

from test_money import trade
from traderboard import market
from traderboard.macro_dates import upcoming
from traderboard.market import coin_of, is_dollar, market_of, week_before, you_in_market


def row(id_, size, day=0.0, name=None, price=100.0, **more):
    return {"id": id_, "symbol": id_[:4], "name": name or id_.title(), "market_cap_rank": 1, "current_price": price, "market_cap": size, "market_cap_change_24h": size - size / (1 + day),
            "price_change_percentage_24h_in_currency": day * 100, "price_change_percentage_7d_in_currency": 0, "price_change_percentage_30d_in_currency": None,
            "sparkline_in_7d": {"price": [price / 2] * 84 + [price] * 84}, **more}


COINS = [coin_of(r) for r in (row("bitcoin", 600, 0.2), row("ethereum", 200), row("tether", 100, name="Tether USD", price=1.0), row("ripple", 50), row("tiny", 50, -0.5))]


def test_the_parts_add_up_to_the_whole_market():
    v = market_of(COINS)
    assert sum(p["share"] for p in v["parts"].values()) == approx(1) and sum(p["shareChange"]["day"] or 0 for p in v["parts"].values()) == approx(0)
    assert {k: g["size"] for k, g in v["groups"].items()} == {"all": 1000, "btc": 600, "alt": 400, "alt3": 200, "small": 0}
    assert (v["parts"]["dollars"]["size"], v["parts"]["big"]["size"], v["bigNames"]) == (100, 100, ["RIPP", "TINY"])


def test_a_share_grows_when_a_part_does_better_than_the_rest():
    g = market_of(COINS)["groups"]
    # A day ago: 500 of 950. Bitcoin rose by 20%, the rest fell from 450 to 400.
    assert g["btc"]["change"]["day"] == approx(0.2) and g["btc"]["shareChange"]["day"] == approx(0.6 - 500 / 950) and g["alt"]["change"]["day"] == approx(400 / 450 - 1)
    assert g["all"]["change"] == {"day": approx(1000 / 950 - 1), "week": approx(0), "month": None} and g["btc"]["shareChange"]["month"] is None
    assert (len(g["all"]["week"]), g["btc"]["week"][0], g["btc"]["week"][-1]) == (43, 300, 600)


def test_only_coins_are_counted():
    assert [coin_of(row("x", 5, name=n)) for n in ("Figure Heloc", "BlackRock USD Institutional Digital Liquidity Fund", "PAX Gold", "NVIDIA xStock", "Circle USYC")] == [None] * 5
    assert coin_of({**row("x", 5), "market_cap": None}) is None and coin_of(row("solana", 5)) and [is_dollar(c) for c in COINS] == [False, False, True, False, False]


def test_trades_are_judged_by_what_was_known_when_they_opened():
    prices = {f"2026-12-{d:02}": 100 + d for d in range(1, 20)}  # rises by about 7% a week
    assert week_before(prices, "2026-12-10") == approx(109 / 102 - 1) and week_before(prices, "2026-12-08") is None
    ts = [trade("2026-12-10T10:00", net=5), trade("2026-12-11T10:00", net=-3, side="short"), trade("2026-12-12T10:00", net=None), trade("2026-12-02T10:00", net=9)]
    v = you_in_market(ts, prices, {"2026-12-10": "Fear"})
    assert v["week"] == [{"key": "rising", "trades": 2, "wins": 1, "net": 2}]
    assert v["side"] == [{"key": "with", "trades": 1, "wins": 1, "net": 5}, {"key": "against", "trades": 1, "wins": 0, "net": -3}]
    assert v["mood"] == [{"key": "Fear", "trades": 1, "wins": 1, "net": 5}]
    flat = you_in_market(ts, dict.fromkeys(prices, 100), {})
    assert flat["week"][0]["key"] == "flat" and flat["side"] == flat["mood"] == []


def test_a_source_is_asked_once_and_its_last_answer_stands_when_it_fails():
    asked = []

    async def works():
        asked.append(1)
        await asyncio.sleep(0)
        return "news"

    async def fails():
        raise httpx.ConnectError("no")

    async def run():
        market._kept.clear()
        assert await asyncio.gather(*(market.shared("x", 60, works) for _ in range(5))) == ["news"] * 5 and len(asked) == 1
        assert await market.shared("x", 0, fails) == "news" and await market.shared("y", 60, fails) is None

    asyncio.run(run())


def test_the_next_official_dates():
    dates = upcoming(date(2027, 1, 13), 14)
    assert [(d["date"], d["impact"]) for d in dates] == [("2027-01-13", "high"), ("2027-01-14", "medium"), ("2027-01-27", "high")]


def test_one_coin_is_found_by_its_letters_and_an_unknown_one_is_no_error(monkeypatch):
    async def read():
        return {"coins": COINS, "by": "CoinGecko", "readAt": 1}

    async def nothing():
        return None

    def ask(symbol):
        request = Request({"type": "http", "method": "GET", "path": "/", "headers": [], "query_string": f"symbol={symbol}".encode()})
        reply = asyncio.run(market.market_coin(request, "someone"))
        return reply.status_code, json.loads(reply.body)

    monkeypatch.setattr(market, "read_market", read)
    status, body = ask("bitc")
    assert status == 200 and body["coin"]["name"] == "Bitcoin" and body["coin"]["size"] == 600 and body["page"].startswith("https://www.coingecko.com")
    for unknown in ("NONE", ""):
        status, body = ask(unknown)
        assert status == 200 and body["coin"] is None
    monkeypatch.setattr(market, "read_market", nothing)
    assert ask("bitc")[0] == 502


KEY = "00000000-test-0000-0000-000000000000"


def cmc_row(id_, slug, symbol, size, price=100.0, day=10.0, tags=(), old=False):
    q = {"symbol": "USD", "price": price, "market_cap": size, "percent_change_24h": day, "percent_change_7d": 0, "percent_change_30d": -50}
    return {"id": id_, "slug": slug, "symbol": symbol, "name": slug.title(), "cmc_rank": id_, "tags": list(tags), "quote": {"USD": q} if old else [q]}


def test_coinmarketcap_gives_the_prices_when_there_is_a_key(monkeypatch):
    asked, refuse = [], []

    async def answers(address, headers=None, **more):
        asked.append((address.split("/", 4)[-1], more.get("date"), (headers or {}).get("X-CMC_PRO_API_KEY")))
        if "coinmarketcap" not in address:
            raise httpx.ConnectError("no")
        if refuse:
            raise httpx.HTTPStatusError("no", request=httpx.Request("GET", address), response=httpx.Response(401))
        if address.endswith("key/info"):
            return {"data": {"usage": {"current_month": {"credits_left": 15000}, "current_day": {"credits_left": None}}}}
        if address.endswith("historical"):
            return {"data": [cmc_row(1, "bitcoin", "BTC", 1, price=50.0, old=True)]}
        return {"data": [cmc_row(1, "bitcoin", "BTC", 600), cmc_row(2, "ethereum", "ETH", 200), cmc_row(3, "gold-coin", "GLD", 90, tags=["tokenized-assets"]), cmc_row(4, "new", "NEW", 0)]}

    async def run():
        for kept in (market._kept, market._later, market._closed):
            kept.clear()
        first = await market.read_market()
        assert [s["name"] for s in market.compared(first["by"])] == ["CoinMarketCap", "CoinLore", "Alternative.me"]
        await market.read_market()
        return first

    monkeypatch.setattr(market, "_json", answers)
    monkeypatch.setattr(market, "_refused", "")
    monkeypatch.setattr(market, "_made", (None, {}))
    monkeypatch.setattr(market.settings, "COIN_PRICES", "")
    monkeypatch.setattr(market.settings, "COINGECKO_KEY", "")
    monkeypatch.setattr(market.settings, "COINGECKO_FREE", "")
    monkeypatch.setattr(market.settings, "COINMARKETCAP_KEY", KEY)
    found = asyncio.run(run())
    bitcoin, ethereum = found["coins"]
    assert found["by"] == "CoinMarketCap" and found["every"] in (market.LIVE, market.FRESH) and bitcoin.rank == 1
    assert bitcoin.change == {"day": approx(0.1), "week": 0, "month": approx(-0.5)} and bitcoin.was["month"] == approx(1200)
    # Seven days that ended, then now. A coin that wasn't on the list then stays level.
    assert bitcoin.week == [300] * 7 + [600] and ethereum.week == [200] * 8
    # Asked once for the prices, once for each day and once for the credits; only CoinMarketCap sees the key.
    ours = [a for a in asked if a[2]]
    assert len(ours) == 9 and len({a[1] for a in ours if a[1]}) == 7 and {a[2] for a in ours} == {KEY}
    # A key it refuses counts as none, until another one is put in.
    refuse.append(1)
    asyncio.run(run_refused())
    assert market.market_key() == "" and market.sources()[0].name == "CoinGecko"
    monkeypatch.setattr(market.settings, "COINMARKETCAP_KEY", KEY.replace("test", "next"))
    assert market.sources()[0].name == "CoinMarketCap"
    # CoinGecko stays beside it with its paid plan, or on a site that doesn't charge.
    both = ["CoinMarketCap", "CoinGecko", "CoinLore", "Alternative.me"]
    monkeypatch.setattr(market.settings, "COINGECKO_KEY", "paid")
    assert [s.name for s in market.sources()] == both
    monkeypatch.setattr(market.settings, "COINGECKO_KEY", "")
    monkeypatch.setattr(market.settings, "COINGECKO_FREE", "on")
    assert [s.name for s in market.sources()] == both


async def run_refused():
    market._kept.clear()
    assert await market.read_market() is None


def test_the_key_is_found_in_a_text_file(monkeypatch, tmp_path):
    file = tmp_path / "key.txt"
    monkeypatch.setattr(market.settings, "COINMARKETCAP_KEY", "")
    monkeypatch.setattr(market.settings, "COINMARKETCAP_KEY_FILE", str(file))
    monkeypatch.setattr(market, "_refused", "")
    assert market.market_key() == ""
    file.write_text("Paste your CoinMarketCap key under this line, then save this file.\n\n", encoding="utf-8")
    assert market.market_key() == ""
    file.write_text(f"Paste your CoinMarketCap key under this line, then save this file.\n  {KEY} \n", encoding="utf-8")
    assert market.market_key() == KEY


def test_coinmarketcap_is_read_live_only_with_credits_to_spare():
    def pace(left, day=None, at=datetime(2027, 1, 16, 12, tzinfo=timezone.utc)):
        return market.pace_of({"current_month": {"credits_left": left}, "current_day": {"credits_left": day}}, at)

    # Half the month is left: read slowly day and night, that needs 6,696 credits.
    assert [pace(n) for n in (15000, 6750, 6600, 0)] == [market.LIVE, market.FRESH, market.SLOW, market.SLOW]
    assert pace(15000, day=0) == market.SLOW and pace(15000, day=450) == market.LIVE
    assert market.pace_of(None, datetime.now(timezone.utc)) == market.SLOW
    # Even the longest month, read slowly without a break, stays inside the free plan.
    assert 31 * 86400 / market.SLOW + 31 * 3 + 21 < 15000
