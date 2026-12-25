import { test } from "node:test";
import assert from "node:assert/strict";
import { accountOf, coinPrice, fetchBalance, fetchBinanceWallets } from "./exchange-balance.ts";
import { ExchangeError } from "./exchange-fills.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (f: (u: URL, h: Record<string, string>) => Response) => (async (url: string, o: { headers: Record<string, string> }) => f(new URL(url), o.headers)) as unknown as typeof fetch;
const key = { apiKey: "k", apiSecret: "s", passphrase: "p" };
const code = (c: string) => (e: unknown) => e instanceof ExchangeError && e.code === c;

test("Bybit and OKX keep one account for spot and futures; the others have two", () => {
  assert.equal(accountOf("bybit", "spot"), accountOf("bybit", "futures"));
  assert.equal(accountOf("okx", "spot"), "all");
  assert.notEqual(accountOf("binance", "spot"), accountOf("binance", "futures"));
});

test("coin prices: dollars, direct pairs and through BTC", () => {
  const p = new Map([["BTCUSDT", 50000], ["LDOUSDT", 2], ["ABCBTC", 0.001]]);
  assert.equal(coinPrice("USDC", p), 1);
  assert.equal(coinPrice("ABC", p), 50);
  assert.equal(coinPrice("LDO", p), 2);
  assert.equal(coinPrice("NOPE", p), null);
});

test("Binance spot: free and locked coins in dollars; a coin without a price is named, not counted", async () => {
  const b = await fetchBalance({ exchange: "binance", market: "spot", ...key }, fake((u, h) => {
    if (u.pathname === "/api/v3/ticker/price") { assert.equal(h["X-MBX-APIKEY"], undefined); return json([{ symbol: "BTCUSDT", price: "50000" }]); }
    assert.equal(u.pathname, "/api/v3/account");
    assert.ok(u.searchParams.get("signature"));
    return json({ balances: [{ asset: "USDT", free: "100", locked: "50" }, { asset: "BTC", free: "0.01", locked: "0.01" }, { asset: "OLD", free: "7", locked: "0" }] });
  }));
  assert.equal(b.total, 1150);
  assert.deepEqual(b.coins.map(c => c.coin), ["BTC", "USDT"]);
  assert.deepEqual(b.unpriced, ["OLD"]);
});

test("Binance futures: the open loss is part of the balance, and dollars need no prices", async () => {
  const b = await fetchBalance({ exchange: "binance", market: "futures", ...key }, fake(u => {
    assert.equal(u.host + u.pathname, "fapi.binance.com/fapi/v3/account");
    return json({ assets: [{ asset: "USDT", walletBalance: "1000", unrealizedProfit: "-40" }, { asset: "USDC", walletBalance: "10", unrealizedProfit: "0" }] });
  }));
  assert.equal(b.total, 970);
});

test("Bybit and OKX: the exchange's own dollar total", async () => {
  const y = await fetchBalance({ exchange: "bybit", market: "spot", ...key }, fake(u => {
    assert.equal(u.searchParams.get("accountType"), "UNIFIED");
    return json({ retCode: 0, result: { list: [{ totalEquity: "300.5", coin: [{ coin: "BTC", equity: "0.006", usdValue: "300.5" }] }] } });
  }));
  assert.equal(y.total, 300.5);
  const o = await fetchBalance({ exchange: "okx", market: "futures", ...key }, fake(u => {
    if (u.pathname === "/api/v5/asset/balances") return json({ code: "0", data: [] });
    assert.equal(u.pathname, "/api/v5/account/balance");
    return json({ code: "0", data: [{ totalEq: "80", details: [{ ccy: "USDT", eq: "80", eqUsd: "80" }] }] });
  }));
  assert.equal(o.total, 80);
});

test("Bitget: spot coins are priced, futures use the account's own total", async () => {
  const s = await fetchBalance({ exchange: "bitget", market: "spot", ...key }, fake(u => u.pathname.endsWith("tickers")
    ? json({ code: "00000", data: [{ symbol: "ETHUSDT", lastPr: "2000" }] })
    : json({ code: "00000", data: [{ coin: "eth", available: "1", frozen: "0.5", locked: "0" }] })));
  assert.equal(s.total, 3000);
  const f = await fetchBalance({ exchange: "bitget", market: "futures", ...key }, fake(u => {
    assert.equal(u.searchParams.get("productType"), "USDT-FUTURES");
    return json({ code: "00000", data: [{ marginCoin: "USDT", accountEquity: "10", usdtEquity: "10" }] });
  }));
  assert.equal(f.total, 10);
});

test("a refused key or a missing total is an error, never a balance of zero", async () => {
  await assert.rejects(fetchBalance({ exchange: "binance", market: "spot", ...key }, fake(() => json({ code: -2015 }, 401))), code("bad_key"));
  await assert.rejects(fetchBalance({ exchange: "bybit", market: "spot", ...key }, fake(() => json({ retCode: 0, result: { list: [{ totalEquity: "" }] } }))), code("exchange_error"));
  await assert.rejects(fetchBalance({ exchange: "okx", market: "spot", ...key }, fake(() => json({ code: "0", data: [] }))), code("exchange_error"));
});

test("Binance's other wallets: Spot is left out, empty ones are kept, coins are named when given", async () => {
  const w = await fetchBinanceWallets(key, fake(u => {
    if (u.pathname.endsWith("ticker/price")) return json([{ symbol: "BTCUSDT", price: "50000" }]);
    assert.equal(u.searchParams.get("quoteAsset"), "USDT");
    return json([{ walletName: "Spot", balance: "5" }, { walletName: "Funding", balance: "0" }, { walletName: "Earn", balance: "500", assetBalances: [{ asset: "BTC", free: "0.01" }] }]);
  }));
  assert.deepEqual(w.map(x => [x.name, x.total, x.coins.length]), [["Funding", 0, 0], ["Earn", 500, 1]]);
});

test("coins in savings are not counted in Spot, because the Earn wallet has them", async () => {
  const b = await fetchBalance({ exchange: "binance", market: "spot", ...key }, fake(u => u.pathname.endsWith("ticker/price")
    ? json([{ symbol: "BTCUSDT", price: "50000" }, { symbol: "LDOUSDT", price: "2" }])
    : json({ balances: [{ asset: "LDBTC", free: "1", locked: "0" }, { asset: "LDO", free: "3", locked: "0" }] })));
  assert.equal(b.total, 6);
});
