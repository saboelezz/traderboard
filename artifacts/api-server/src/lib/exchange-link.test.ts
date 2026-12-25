import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRoundTrips } from "./round-trips.ts";
import { lock, unlock, canStoreKeys } from "./secret-box.ts";
import { binanceAccess, bybitAccess, checkKeyAccess, fetchFills, ExchangeError } from "./exchange-fills.ts";

const SECRET = "a-long-random-test-secret-1234567890";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (f: (u: URL) => Response) => (async (url: string) => f(new URL(url))) as unknown as typeof fetch;

test("Keys are stored locked, and only the same secret opens them", () => {
  assert.equal(canStoreKeys(""), false);
  assert.equal(canStoreKeys("short"), false);
  const locked = lock("my-api-key-123", SECRET);
  assert.ok(!locked.includes("my-api-key"));
  assert.notEqual(lock("my-api-key-123", SECRET), locked); // a fresh random start every time
  assert.equal(unlock(locked, SECRET), "my-api-key-123");
  assert.equal(unlock(locked, SECRET + "x"), null);
  const parts = locked.split(".");
  parts[3] = Buffer.from("changed").toString("base64");
  assert.equal(unlock(parts.join("."), SECRET), null);
});

test("Binance: a key that can withdraw, transfer or trade spot is refused; futures reading is allowed", () => {
  const readOnly = { enableReading: true, enableWithdrawals: false, enableSpotAndMarginTrading: false, enableFutures: false };
  assert.deepEqual(binanceAccess(readOnly), { readOnly: true, canFutures: false, problems: [] });
  assert.equal(binanceAccess({ ...readOnly, enableFutures: true }).readOnly, true);
  assert.equal(binanceAccess({ ...readOnly, enableFutures: true }).canFutures, true);
  assert.deepEqual(binanceAccess({ ...readOnly, enableWithdrawals: true }).problems, ["enableWithdrawals"]);
  assert.equal(binanceAccess({ ...readOnly, enableSpotAndMarginTrading: true }).readOnly, false);
  assert.equal(binanceAccess({ ...readOnly, permitsUniversalTransfer: true }).readOnly, false);
  assert.equal(binanceAccess({ ...readOnly, enableReading: false }).readOnly, false);
});

test("Bybit: only keys marked read-only are kept", () => {
  assert.equal(bybitAccess({ readOnly: 1, permissions: { Exchange: ["ExchangeHistory"] } }).readOnly, true);
  const rw = bybitAccess({ readOnly: 0, permissions: { Spot: ["SpotTrade"], Wallet: ["Withdraw"], Options: [] } });
  assert.equal(rw.readOnly, false);
  assert.deepEqual(rw.problems, ["readOnly", "Spot", "Wallet"]);
});

test("Key check: asks the right address and reads refusals", async () => {
  const seen: string[] = [];
  const r = await checkKeyAccess("binance", "key", "secret", fake(u => {
    seen.push(u.pathname);
    return json({ enableReading: true, enableWithdrawals: false, enableFutures: true });
  }));
  assert.deepEqual(seen, ["/sapi/v1/account/apiRestrictions"]);
  assert.equal(r.readOnly, true);
  await assert.rejects(checkKeyAccess("binance", "key", "secret", fake(() => json({ code: -2015, msg: "Invalid API-key" }, 401))),
    (e: unknown) => e instanceof ExchangeError && e.code === "bad_key");
  const b = await checkKeyAccess("bybit", "key", "secret", fake(u => {
    assert.equal(u.pathname, "/v5/user/query-api");
    return json({ retCode: 0, result: { readOnly: 0, permissions: { Spot: ["SpotTrade"] } } });
  }));
  assert.equal(b.readOnly, false);
});

test("Binance spot, automatic update: reads only the last hours by date, not the whole history", async () => {
  const NOW = Date.parse("2026-12-16T12:00:00Z");
  const asked: { start: number; end: number; fromId: string | null }[] = [];
  const r = await fetchFills({
    exchange: "binance", market: "spot", apiKey: "k", apiSecret: "s",
    since: new Date(NOW - 2 * 3600_000), until: new Date(NOW), symbols: ["BTCUSDT"],
  }, fake(u => {
    asked.push({ start: Number(u.searchParams.get("startTime")), end: Number(u.searchParams.get("endTime")), fromId: u.searchParams.get("fromId") });
    return json([{ id: 7, time: NOW - 3600_000, qty: "1", price: "100", isBuyer: true, commission: "0.1", commissionAsset: "USDT" }]);
  }), NOW);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].fromId, null);
  assert.equal(asked[0].start, NOW - 2 * 3600_000);
  assert.equal(r.fills.length, 1);
});

test("Binance: futures, options and portfolio margin do not stop a key; moving money or spot trading does", () => {
  const futures = { enableReading: true, enableFutures: true, enableVanillaOptions: true, enablePortfolioMarginTrading: true };
  assert.equal(binanceAccess(futures).readOnly, true);
  for (const p of ["enableWithdrawals", "enableInternalTransfer", "permitsUniversalTransfer", "enableSpotAndMarginTrading"]) assert.deepEqual(binanceAccess({ ...futures, [p]: true }).problems, [p]);
});

const NOW = Date.parse("2026-12-16T12:00:00Z");
const PAIRS = { symbols: [["DOGEUSDT", "DOGE", "USDT"], ["USDCUSDT", "USDC", "USDT"], ["DOTUSDT", "DOT", "USDT"], ["DOTBTC", "DOT", "BTC"], ["BTCUSDT", "BTC", "USDT"], ["USDTTRY", "USDT", "TRY"], ["BTCTRY", "BTC", "TRY"], ["ETHBTC", "ETH", "BTC"], ["ETHUSDT", "ETH", "USDT"], ["BNBUSDT", "BNB", "USDT"], ["BTCU", "BTC", "U"]]
  .map(([symbol, baseAsset, quoteAsset]) => ({ symbol, baseAsset, quoteAsset, status: "TRADING" })) };
const PRICE: Record<string, number> = { BTCUSDT: 50_000, ETHUSDT: 2_500, USDTTRY: 40, BNBUSDT: 600 };
/** Binance's public answers: the list of pairs, and one candle a minute at a fixed price. */
const open = (u: URL) => u.pathname.endsWith("/exchangeInfo") ? json(PAIRS)
  : u.pathname.endsWith("/klines") ? json([[Number(u.searchParams.get("endTime")), "0", "0", "0", String(PRICE[u.searchParams.get("symbol")!] ?? 0)]])
  : u.pathname.endsWith("ticker/24hr") ? json([{ symbol: "DOGEUSDT", quoteVolume: "9", lastPrice: "1" }, { symbol: "USDCUSDT", quoteVolume: "99", lastPrice: "1" }]) : null;
const ask = (market: "spot" | "futures", symbols: string[], f: (u: URL) => Response, converts = false) =>
  fetchFills({ exchange: "binance", market, apiKey: "k", apiSecret: "s", since: new Date(NOW - 3600_000), until: new Date(NOW), symbols, converts }, fake(u => open(u) ?? f(u)), NOW);

test("Binance: with no pairs named, busy pairs, every pair of held coins and Convert are read", async () => {
  const run = async (convert: () => Response) => {
    const asked = new Set<string>();
    const r = await ask("spot", [], u => {
      if (u.pathname.endsWith("/account")) return json({ balances: [{ asset: "LDDOT", free: "1", locked: "0" }] });
      if (u.pathname.endsWith("tradeFlow")) return convert();
      asked.add(u.searchParams.get("symbol")!);
      return json([]);
    }, true);
    return { r, asked };
  };
  const swap = (orderId: number, orderStatus: string, fromAsset: string, fromAmount: string, toAsset: string, toAmount: string) => ({ orderId, orderStatus, fromAsset, fromAmount, toAsset, toAmount, createTime: NOW - 600_000 + orderId * 1000 });
  const { r, asked } = await run(() => json({ list: [
    swap(1, "SUCCESS", "USDC", "100", "BTC", "0.002"), swap(2, "SUCCESS", "BTC", "0.002", "USDT", "110"),
    swap(3, "SUCCESS", "BTC", "1", "ETH", "20"), swap(4, "FAIL", "BTC", "1", "USDT", "20"),
    swap(5, "SUCCESS", "TRY", "4000", "ETH", "0.04"), swap(6, "SUCCESS", "TRY", "40", "USDT", "1"),
  ] }));
  assert.ok(asked.has("DOGEUSDT") && asked.has("DOTUSDT") && asked.has("DOTBTC") && asked.has("BTCUSDT") && !asked.has("USDCUSDT"));
  // Swapping BTC for ETH sells one and buys the other; paying in lira only buys.
  assert.deepEqual(r.fills.map(f => [f.symbol, f.side, Math.round(f.price)]), [["BTCUSDT", "buy", 50000], ["BTCUSDT", "sell", 55000], ["BTCUSDT", "sell", 50000], ["ETHUSDT", "buy", 2500], ["ETHUSDT", "buy", 2500]]);
  assert.equal((await run(() => json({ code: -1002, msg: "no" }, 401))).r.fills.length, 0); // a refused Convert stops nothing
});

test("Binance: pairs priced in a coin or a currency become dollars at that minute, fees included", async () => {
  const trade = (price: string, commission: string, commissionAsset: string) => json([{ id: 1, time: NOW - 60_000, isBuyer: false, qty: "2", price, commission, commissionAsset }]);
  const r = await ask("spot", ["ETHBTC", "BTCTRY", "BTCU"], u => {
    const s = u.searchParams.get("symbol");
    return s === "ETHBTC" ? trade("0.05", "0.0001", "BTC") : s === "BTCTRY" ? trade("2000000", "0.01", "BNB") : trade("50000", "0", "U");
  });
  const by = Object.fromEntries(r.fills.map(f => [f.symbol, f]));
  assert.deepEqual([by.ETHBTC.asset, by.ETHBTC.price, by.ETHBTC.fee], ["ETH", 2500, 5]);
  assert.deepEqual([by.BTCTRY.asset, by.BTCTRY.price, by.BTCTRY.fee], ["BTC", 50000, 6]);
  assert.deepEqual(r.issues.map(i => [i.code, i.value]), [["no_dollar_price", "BTCU"]]); // never counted as dollars by mistake
});

test("Binance futures: USD-M and COIN-M are both read, and the traded pairs are found from the fees paid", async () => {
  const asked: string[] = [];
  const answer = (refuse: boolean) => ask("futures", [], u => {
    const coin = u.host.startsWith("dapi");
    if (coin && refuse) return json({ code: -2015, msg: "no" }, 401);
    if (u.pathname.endsWith("/income")) return json([{ symbol: coin ? "BTCUSD_PERP" : "SUIUSDT", time: NOW - 5000 }]);
    asked.push(u.searchParams.get("symbol")!);
    if (!coin) return json([]);
    // 10 contracts of 100 dollars, bought at 50,000 and sold at 62,500: 0.02 - 0.016 = 0.004 BTC.
    return json([{ id: 1, time: NOW - 50_000, side: "BUY", positionSide: "BOTH", qty: "10", price: "50000", commission: "0.00001", commissionAsset: "BTC", realizedPnl: "0" },
      { id: 2, time: NOW - 40_000, side: "SELL", positionSide: "BOTH", qty: "10", price: "62500", commission: "0.000008", commissionAsset: "BTC", realizedPnl: "0.004" }]);
  });
  const { fills } = await answer(false);
  assert.deepEqual(asked, ["SUIUSDT", "BTCUSD_PERP"]);
  const { trades } = buildRoundTrips(fills);
  assert.equal(trades.length, 1);
  const t = trades[0];
  assert.deepEqual([t.symbol, t.asset, t.isOpen], ["BTCUSD_PERP", "BTC", false]);
  for (const [got, want] of [[t.positionSize, 0.02], [t.entryPrice, 50000], [t.exitPrice!, 62500], [t.realizedPnl!, 250], [t.fees, 1]]) assert.ok(Math.abs(got - want) < 1e-6 * want, `${got} ${want}`);
  // The close alone: the opening price follows from the profit.
  const [late] = buildRoundTrips(fills.slice(1)).trades;
  assert.ok(Math.abs(late.entryPrice - 50000) < 0.01 && Math.abs(late.positionSize - 0.02) < 1e-6);
  assert.equal((await answer(true)).fills.length, 0); // no COIN-M account: the rest is still read
});
