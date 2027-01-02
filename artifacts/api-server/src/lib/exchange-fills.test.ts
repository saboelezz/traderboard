import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { fetchFills, ExchangeError, type ApiRequest } from "./exchange-fills.ts";
import { buildRoundTrips } from "./round-trips.ts";
import { readTradeFile } from "./trade-file.ts";

// Stand-ins that enforce the limits in the exchanges' documentation. No real account is involved.
const NOW = Date.parse("2026-12-16T12:00:00Z"), DAY = 86_400_000;
const base: ApiRequest = { exchange: "binance", market: "spot", apiKey: "key", apiSecret: "secret", since: null, until: null, symbols: ["BTCUSDT"] };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (f: (u: URL, h: Record<string, string>) => Response) =>
  (async (url: string, init: RequestInit) => f(new URL(url), init.headers as Record<string, string>)) as unknown as typeof fetch;

test("Binance spot: walks the whole history and signs every request", async () => {
  const all = Array.from({ length: 2400 }, (_, i) => ({
    id: i * 3, time: NOW - 400 * DAY + i * 1000, qty: "1", price: i % 2 ? "101" : "100", isBuyer: i % 2 === 0, commission: "0.1", commissionAsset: "USDT",
  }));
  let calls = 0;
  const r = await fetchFills(base, fake(u => {
    calls++;
    const query = u.search.slice(1).replace(/&signature=.*/, "");
    assert.equal(u.searchParams.get("signature"), createHmac("sha256", "secret").update(query).digest("hex"));
    assert.equal(u.searchParams.has("startTime"), false);
    return json(all.filter(t => t.id >= Number(u.searchParams.get("fromId"))).slice(0, 1000));
  }), NOW);
  assert.equal(calls, 3);
  const { trades } = buildRoundTrips(r.fills);
  assert.equal(trades.length, 1200);
  assert.ok(trades.every(t => Math.abs(t.realizedPnl! - t.fees - 0.8) < 1e-9));
});

test("Binance futures: never asks for more than seven days or beyond three months", async () => {
  const r = await fetchFills({ ...base, market: "futures" }, fake(u => {
    const s = Number(u.searchParams.get("startTime")), e = Number(u.searchParams.get("endTime"));
    if (e - s > 7 * DAY || s < NOW - 92 * DAY) return json({ code: -4166, msg: "window" }, 400);
    const t = NOW - 20 * DAY;
    return json([
      { id: 1, time: t, side: "BUY", positionSide: "BOTH", qty: "1", price: "100", commission: "0.1", commissionAsset: "USDT", realizedPnl: "0" },
      { id: 2, time: t + 60_000, side: "SELL", positionSide: "BOTH", qty: "1", price: "110", commission: "0.1", commissionAsset: "USDT", realizedPnl: "10" },
    ].filter(x => x.time >= s && x.time <= e));
  }), NOW);
  assert.equal(r.fills.length, 2);
  assert.equal(buildRoundTrips(r.fills).trades[0].realizedPnl, 10);
  assert.deepEqual(r.notes.map(n => n.code), ["history_limit"]);
});

test("Bybit: follows pages, skips funding, and does not turn a lone close into a short", async () => {
  const t = NOW - 3 * DAY;
  const row = (id: string, time: number, side: string, price: string, closedSize: string, execType = "Trade") =>
    ({ execId: id, execTime: String(time), side, execQty: "1", execPrice: price, execFee: "0.1", feeCurrency: "", symbol: "ETHUSDT", closedSize, execType });
  const pages: Record<string, any> = {
    "": { list: [row("d", t + 4000, "Sell", "110", "1"), row("f", t + 3500, "Sell", "1", "0", "Funding")], nextPageCursor: "p2" },
    p2: { list: [row("c", t + 3000, "Buy", "100", "0"), row("a", t, "Sell", "90", "1")], nextPageCursor: "" },
  };
  const r = await fetchFills({ ...base, exchange: "bybit", market: "futures", symbols: [], since: new Date(NOW - 5 * DAY) }, fake((u, h) => {
    assert.ok(Number(u.searchParams.get("endTime")) - Number(u.searchParams.get("startTime")) <= 7 * DAY);
    assert.equal(h["X-BAPI-SIGN"], createHmac("sha256", "secret").update(h["X-BAPI-TIMESTAMP"] + "key" + "10000" + u.search.slice(1)).digest("hex"));
    return json({ retCode: 0, result: pages[u.searchParams.get("cursor") ?? ""] });
  }), NOW);
  const { trades, unmatched } = buildRoundTrips(r.fills);
  assert.equal(r.fills.length, 3);
  assert.equal(trades.length, 1);
  assert.equal(trades[0].realizedPnl, 10);
  assert.equal(unmatched.length, 1);
});

test("Bybit: a liquidation closes the trade, its leverage is told, and a key from Turkey is found at its own address", async () => {
  const t = NOW - 3 * DAY, asked = new Set<string>();
  const row = (execId: string, time: number, side: string, execPrice: string, closedSize: string, execType: string) =>
    ({ execId, orderId: "o" + execId, execTime: String(time), side, execQty: "1", execPrice, execFee: "0.1", feeCurrency: "", symbol: "ETHUSDT", closedSize, execType });
  const r = await fetchFills({ ...base, apiKey: "turkey", exchange: "bybit", market: "futures", symbols: [], since: new Date(NOW - 5 * DAY) }, fake(u => {
    asked.add(u.host);
    if (u.host !== "api.bybit.tr") return json({ retCode: 10003, retMsg: "API key is invalid." });
    if (u.pathname === "/v5/position/closed-pnl") return json({ retCode: 0, result: { list: [{ orderId: "ob", leverage: "25" }] } });
    return json({ retCode: 0, result: { list: [row("b", t + 9000, "Sell", "80", "1", "BustTrade"), row("a", t, "Buy", "100", "0", "Trade")] } });
  }), NOW);
  const { trades } = buildRoundTrips(r.fills);
  assert.deepEqual(trades.map(x => [x.isOpen, x.realizedPnl, x.leverage]), [[false, -20, 25]]);
  assert.deepEqual(r.flows!.map(f => [f.kind, f.exchange, f.symbol]), [["liquidation", "bybit", "ETHUSDT"]]);
  assert.deepEqual([...asked], ["api.bybit.com", "api.bybit.tr"]);
});

test("problems become clear reasons", async () => {
  const code = (status: number, body: unknown) => fetchFills(base, fake(() => json(body, status)), NOW).then(() => "none", (e: ExchangeError) => e.code);
  assert.equal(await code(401, { code: -2015, msg: "Invalid API-key" }), "bad_key");
  assert.equal(await code(451, {}), "region_blocked");
  assert.equal(await code(429, {}), "rate_limited");
});

test("the same trade from a file and from the exchange has the same key", async () => {
  const api = await fetchFills(base, fake(() => json([{ id: 1, time: Date.parse("2026-11-03T10:00:00.456Z"), qty: "0.50000000", price: "40000.00000000", isBuyer: true, commission: "0.0005", commissionAsset: "BTC" }])), NOW);
  const file = readTradeFile("Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n2026-11-03 10:00:00,BTCUSDT,BUY,40000,0.5BTC,20000USDT,0.0005BTC", { exchange: "binance", market: "spot", userZone: "UTC", now: new Date(NOW) });
  assert.equal(api.fills[0].key, file.fills[0].key);
});

test("a Binance spot file keeps pairs priced in other coins, with the key the live trade has", async () => {
  const file = readTradeFile("Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n2026-11-03 10:00:00,ETHBTC,BUY,0.022,2.00ETH,0.044BTC,0.002ETH\n2026-11-03 09:00:00,USDTTRY,BUY,7.4,40USDT,296TRY,0.04USDT", { exchange: "binance", market: "spot", userZone: "UTC", now: new Date(NOW), raw: true });
  assert.equal(file.issues.length, 0);
  assert.deepEqual(file.raw.map(r => [r.symbol, r.side, r.quantity, r.price, r.fee, r.feeCoin]), [["USDTTRY", "buy", 40, 7.4, 0.04, "USDT"], ["ETHBTC", "buy", 2, 0.022, 0.002, "ETH"]]);
});
