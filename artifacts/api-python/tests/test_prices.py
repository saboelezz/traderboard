"""Prices from several places: the next one stands in when one is down. No network: every answer is made here."""
import asyncio
import re
from datetime import date
from pathlib import Path

import httpx
import pytest
from pytest import approx

from traderboard import currency, market, prices, settings, web
from traderboard.clock import DAY_MS, utc_day
from traderboard.macro_dates import bea_dates, fed_dates, upcoming

START = 1_767_225_600_000  # 1 January 2026


@pytest.fixture
def places(monkeypatch):
    """Answers by the site's name; a number is an error of that kind. Notes who was asked."""
    answers, asked = {}, []

    def reply(request: httpx.Request) -> httpx.Response:
        host = request.url.host
        asked.append(host)
        found = answers.get(host, 503)
        found = found(request) if callable(found) else found
        return httpx.Response(found) if isinstance(found, int) else httpx.Response(200, text=found) if isinstance(found, str) else httpx.Response(200, json=found)

    monkeypatch.setattr(web, "_client", httpx.AsyncClient(transport=httpx.MockTransport(reply)))
    monkeypatch.setattr(settings, "COIN_PRICES", "")
    for kept in (prices._down, currency._cache, market._kept, market._later, market._asking):
        kept.clear()
    monkeypatch.setattr(market, "_made", (None, {}))
    answers["asked"] = asked
    yield answers
    for kept in (prices._down, currency._cache, market._kept, market._later, market._asking):
        kept.clear()


BYBIT = {"retCode": 0, "result": {"list": [[str(START + DAY_MS), "2", "3", "1", "2.5", "9"], [str(START), "1", "2", "0.5", "1.5", "9"]]}}


def test_the_next_exchange_stands_in(places):
    places |= {"api.binance.com": 451, "api.bybit.com": BYBIT}
    found = asyncio.run(prices.candles("BTCUSDT", "1d", START, START + DAY_MS))
    assert found.place == "Bybit" and found.rows == [(START, 1, 2, 0.5, 1.5), (START + DAY_MS, 2, 3, 1, 2.5)]


def test_a_place_that_is_down_is_passed_over_for_a_while(places):
    places |= {"api.binance.com": 500, "api.bybit.com": BYBIT}

    async def twice():
        for _ in range(2):
            await prices.candles("BTCUSDT", "1d", START, START + DAY_MS)
    asyncio.run(twice())
    assert places["asked"].count("api.binance.com") == 1


def test_nobody_answers_is_not_the_same_as_nobody_lists_it(places):
    with pytest.raises(prices.NoPrices):
        asyncio.run(prices.candles("BTCUSDT", "1d", START, START + DAY_MS))
    prices._down.clear()
    places |= {"api.binance.com": 400, "fapi.binance.com": 400, "api.bybit.com": {"retCode": 10001, "retMsg": "Not supported symbols", "result": {}}, "www.bitstamp.net": 404, "api.exchange.coinbase.com": 404}
    assert asyncio.run(prices.candles("ZZZUSDT", "1d", START, START + DAY_MS)) == ([], None, True)


def test_bitstamp_and_coinbase_write_candles_their_own_way(places):
    places |= {"www.bitstamp.net": {"data": {"ohlc": [{"timestamp": str(START // 1000), "open": "1", "high": "4", "low": "0.5", "close": "3"}]}},
               "api.exchange.coinbase.com": [[START // 1000, 0.5, 4, 1, 3, 9]]}
    want = [(START, 1, 4, 0.5, 3)]
    assert asyncio.run(prices.bitstamp("ETHUSDT", "1d", START, START)) == want
    assert asyncio.run(prices.coinbase("ETHUSDT", "1d", START, START)) == want


def test_central_banks_stand_in_for_money(places):
    places |= {"api.frankfurter.dev": [{"date": "2026-01-02", "base": "USD", "quote": "TRY", "rate": 50.0}]}
    rates = asyncio.run(currency.daily_rates("TRY", "2026-01-02", "2026-01-04"))
    assert rates == {"2026-01-02": 50, "2026-01-03": 50, "2026-01-04": 50}  # nothing is published at the weekend
    currency._cache.clear()
    places["api.frankfurter.dev"] = 500
    places["www.ecb.europa.eu"] = "<Cube><Cube time='2026-01-02'><Cube currency='USD' rate='1.25'/><Cube currency='TRY' rate='60'/></Cube></Cube>"
    assert asyncio.run(currency.daily_rates("TRY", "2026-01-02", "2026-01-02"))["2026-01-02"] == approx(48)
    currency._cache.clear()
    assert asyncio.run(currency.daily_rates("EUR", "2026-01-02", "2026-01-02"))["2026-01-02"] == approx(0.8)


def test_money_no_exchange_trades(places):
    places |= {"api.frankfurter.dev": [{"date": "2026-01-02", "base": "USD", "quote": "KWD", "rate": 0.31}, {"date": "2026-01-04", "base": "USD", "quote": "KWD", "rate": 0.32}]}
    assert asyncio.run(currency.daily_rates("KWD", "2026-01-02", "2026-01-04")) == {"2026-01-02": 0.31, "2026-01-03": 0.31, "2026-01-04": 0.32}
    places["api.frankfurter.dev"] = []
    currency._cache.clear()
    with pytest.raises(currency.NoRates):
        asyncio.run(currency.daily_rates("KWD", "2026-01-02", "2026-01-04"))


def test_the_site_offers_what_the_server_can_convert():
    site = (Path(__file__).parents[2] / "trader-behavior/src/lib/currencies.ts").read_text(encoding="utf-8")
    assert sorted(re.findall(r'code: "([A-Z]{3})"', site)) == sorted(currency.CODES)
    shown = dict(re.findall(r'code: "([A-Z]{3})".*dec: (\d)', site))
    assert len(shown) == len(currency.CODES) and all(currency.places(code) >= int(decimals) for code, decimals in shown.items())  # never rounded to fewer than it shows


def test_gold_by_the_gram_from_another_exchange(places):
    places |= {"api.bybit.com": {"retCode": 0, "result": {"list": [[str(START), "0", "0", "0", "3110.34768", "1"]]}}}
    assert asyncio.run(currency.daily_rates("GAU", utc_day(START), utc_day(START)))[utc_day(START)] == approx(0.01)


def lore(price: float) -> dict:
    row = {"rank": 1, "price_usd": str(price), "percent_change_24h": "10", "percent_change_7d": "20", "market_cap_usd": str(price * 10)}
    return {"data": [{**row, "nameid": "bitcoin", "symbol": "BTC", "name": "Bitcoin"}, {**row, "nameid": "ethereum", "symbol": "ETH", "name": "Ethereum"}, {**row, "nameid": "wrapped", "symbol": "WBTC", "name": "Wrapped Bitcoin"}]}


def test_another_source_takes_over_the_market(places):
    places |= {"api.coinlore.net": lambda r: lore(100) if r.url.params["start"] == "0" else {"data": []}}
    found = asyncio.run(market.read_market())
    assert found["by"] == "CoinLore" and [c.symbol for c in found["coins"]] == ["BTC", "ETH"]
    assert found["groups"]["all"]["change"] == {"day": approx(0.1), "week": approx(0.2), "month": None} and found["groups"]["all"]["week"] == []
    says = {s["name"]: s for s in market.compared("CoinLore")}
    assert says["CoinLore"]["shown"] and says["CoinLore"]["bitcoin"] == 100 and not says["CoinGecko"]["works"]


def test_the_coins_stay_the_same_when_another_source_gives_newer_prices():
    coin = market.Coin("bitcoin", "BTC", "Bitcoin", 1, 100, 1000, {"day": 0.0, "week": 0.0, "month": 0.25}, {"day": 1000, "week": 1000, "month": 800}, [900, 1000])
    only_here, other = coin._replace(id="x", symbol="X", size=5), coin._replace(id="y", symbol="Y", size=4)
    newer = [market.simple_coin("bitcoin", "btc", "Bitcoin", 1, "110", "9999", "10", None), market.simple_coin("another-y", "Y", "Another", 9, "0.5", "9", "1", "1")]
    a, b, c = market.refreshed([coin, only_here, other], newer)
    assert (a.price, a.size, a.week) == (110, approx(1100), [900, approx(1100)])
    assert a.change == {"day": approx(0.1), "week": 0.0, "month": approx(0.375)} and a.was["day"] == approx(1000) and a.was["month"] == 800
    assert b == only_here and c == other  # the same letters at half the price are another coin


def test_the_agencies_own_calendars_win():
    fed = fed_dates({"events": [{"title": "FOMC Meeting", "month": "2027-01", "days": "26-28"}, {"title": "FOMC Minutes", "month": "2027-01", "days": "6"}, {"title": "Speech", "month": "2027-01", "days": "7"}, {}]})
    bea = bea_dates({"Gross Domestic Product": {"release_dates": ["2027-01-28T13:30:00+00:00"]}, "Personal Income and Outlays": {"release_dates": ["2027-01-29T03:30:00+00:00"]}})
    found = [(d["date"], d["event"]) for d in upcoming(date(2027, 1, 14), 15, fed, bea, None)]
    # The typed meeting of 27 January was moved to the 28th.
    assert found == [("2027-01-14", "US PPI Release"), ("2027-01-28", "FOMC Rate Decision"), ("2027-01-28", "US GDP"), ("2027-01-28", "US PCE Inflation")]
