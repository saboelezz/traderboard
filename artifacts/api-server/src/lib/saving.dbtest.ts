import { after, test } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, db, exchangeLinksTable, pool, tradeFillsTable, tradeTagsTable, tradesTable } from "@workspace/db";
import { storeTrades } from "./trade-store";
import { syncLink } from "./exchange-sync";
import { MISSING_MS, answerLeft, closeLeft } from "./close-left";
import { noteLeverage } from "./leverage";
import express from "express";
import leftCoinsRouter from "../routes/left-coins";
import { lock } from "./secret-box";
import type { Fill } from "./round-trips";

const HOUR = 3_600_000, NOW = Date.parse("2026-12-16T00:01:00Z");
const fill = (n: number, side: "buy" | "sell", quantity: number, hour: number): Fill => ({
  key: `${n}`, exchange: "binance", market: "spot", symbol: "BTCUSDT", asset: "BTC", positionSide: "", executedAt: new Date(NOW + hour * HOUR),
  side, quantity, price: 100 + hour, fee: 0, feeInCoin: 0, pnl: null, closes: false, leverage: null,
});
const save = (user: string, ...fills: Fill[]) => storeTrades(user, { fills, trades: [] }, true);
const tradesOf = (user: string) => db.select().from(tradesTable).where(eq(tradesTable.userId, user)).orderBy(tradesTable.id);
const tagsOf = async (id: number) => (await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, id))).map(t => t.tag);
const words = { remarks: "my plan", mood: "calm", planFollowed: true };
const write = async (id: number) => {
  await db.update(tradesTable).set(words).where(eq(tradesTable.id, id));
  await db.insert(tradeTagsTable).values({ tradeId: id, tag: "patience" });
};
const kept = async (t: typeof tradesTable.$inferSelect) => {
  assert.deepEqual({ remarks: t.remarks, mood: t.mood, planFollowed: t.planFollowed }, words);
  assert.deepEqual(await tagsOf(t.id), ["patience"]);
};
after(() => pool.end());

test("A note, mood, plan answer and tags stay when a trade is closed in two parts", async () => {
  await save("parts", fill(1, "buy", 2, 0));
  await write((await tradesOf("parts"))[0].id);
  await save("parts", fill(2, "sell", 1, 1));
  await kept((await tradesOf("parts")).find(t => t.isOpen)!);
  await save("parts", fill(3, "sell", 1, 2));
  const [t, ...others] = await tradesOf("parts");
  assert.deepEqual([t.isOpen, others.length], [false, 0]);
  await kept(t);
});

test("What was written on both parts of a trade stays", async () => {
  await save("both", fill(1, "buy", 2, 0));
  await write((await tradesOf("both"))[0].id);
  await save("both", fill(2, "sell", 1, 1));
  const half = (await tradesOf("both")).find(t => !t.isOpen)!;
  await db.update(tradesTable).set({ remarks: "sold half", mood: "happy" }).where(eq(tradesTable.id, half.id));
  await save("both", fill(3, "sell", 1, 2));
  const [t] = await tradesOf("both");
  assert.deepEqual([t.remarks, t.mood, t.planFollowed, await tagsOf(t.id)], ["my plan\nsold half", "happy", true, ["patience"]]);
});

test("A note stays when an older purchase of the same trade is found later", async () => {
  await save("older", fill(2, "buy", 1, 0), fill(3, "sell", 1, 1));
  await write((await tradesOf("older"))[0].id);
  await save("older", fill(1, "buy", 1, -5), fill(4, "sell", 1, 3));
  const [t, ...others] = await tradesOf("older");
  assert.equal(others.length, 0);
  await kept(t);
});

// ── A pretend Binance: DOGE is new, BTC is known, and one swap was made with Convert ──
const day = 24 * HOUR;
const binance = (trades: Record<string, number[]>, swaps: number[], asked: URL[] = []) => (async (address: string) => {
  const u = new URL(address), q = u.searchParams, inside = (t: number) => t >= Number(q.get("startTime")) && t <= Number(q.get("endTime"));
  asked.push(u);
  const answer = (body: unknown) => new Response(JSON.stringify(body));
  if (u.pathname.endsWith("/exchangeInfo")) return answer({ symbols: ["BTC", "DOGE", "ETH", "RARE"].map(c => ({ symbol: c + "USDT", baseAsset: c, quoteAsset: "USDT", status: "TRADING" })) });
  if (u.pathname.endsWith("/ticker/24hr")) return answer(["BTC", "DOGE", "ETH"].map(c => ({ symbol: c + "USDT", lastPrice: "1", quoteVolume: "9" })));
  if (u.pathname.endsWith("/tradeFlow")) return answer({ list: swaps.filter(inside).map(t => ({ orderId: t, orderStatus: "SUCCESS", fromAsset: "USDT", fromAmount: "10", toAsset: "ETH", toAmount: "1", createTime: t })) });
  if (u.pathname.endsWith("/myTrades")) {
    if (Number(q.get("endTime")) - Number(q.get("startTime")) > day) return answer({ code: -1127, msg: "More than 24 hours" });
    return answer((trades[q.get("symbol")!] ?? []).filter(inside).map(t => ({ id: t, time: t, qty: "1", price: "10", isBuyer: true, commission: "0", commissionAsset: "USDT" })));
  }
  return answer(u.pathname.endsWith("/account") ? { balances: [] } : []);
}) as unknown as typeof fetch;
const connect = async (user: string, values: Partial<typeof exchangeLinksTable.$inferInsert> = {}) => {
  const since = new Date(NOW - day);
  await db.insert(exchangeLinksTable).values({ userId: user, exchange: "binance", market: "spot", apiKey: lock("test-key"), apiSecret: lock("test-secret"), keyEnd: "-key", symbols: "*BTCUSDT", status: "ok", syncedUntil: since, lookedAt: since, ...values });
};
const linkOf = async (user: string) => (await db.select().from(exchangeLinksTable).where(and(eq(exchangeLinksTable.userId, user), eq(exchangeLinksTable.market, "spot"))))[0];
/** Runs with the pretend Binance in place of the internet. */
const during = async (pretend: typeof fetch, run: () => Promise<unknown>) => { const real = globalThis.fetch; globalThis.fetch = pretend; try { await run(); } finally { globalThis.fetch = real; } };

test("A new coin and a Convert swap are found at any hour of the day, one question a pair", async () => {
  const at = NOW - 14 * HOUR, asked: URL[] = [];
  await connect("coins");
  await during(binance({ DOGEUSDT: [at] }, [at + 1000], asked), async () => {
    // All day long, as the server does.
    for (let t = NOW - day + 120_000; t <= NOW + 120_000; t += 30 * 60_000) assert.equal((await syncLink(await linkOf("coins"), new Date(t))).status, "ok");
  });
  assert.deepEqual((await tradesOf("coins")).map(t => t.symbol).sort(), ["DOGEUSDT", "ETHUSDT"]);
  assert.match((await linkOf("coins")).symbols, /DOGEUSDT/);
  assert.equal(asked.filter(u => u.searchParams.get("symbol") === "SOLUSDT").length, 1); // a pair they never traded
});

test("Nothing is missed after the server was off, also in a pair that is rarely traded", async () => {
  await connect("off", { symbols: "*RAREUSDT", syncedUntil: new Date(NOW - 10 * HOUR) });
  await during(binance({ RAREUSDT: [NOW - 8 * HOUR] }, []), async () => {
    await syncLink(await linkOf("off"), new Date(NOW));
    await syncLink(await linkOf("off"), new Date(NOW + 120_000));
  });
  assert.deepEqual((await tradesOf("off")).map(t => t.symbol), ["RAREUSDT"]);
});

// ── Coins that left without a sale, and the leverage of open trades ──
const wallet = (user: string, account: string, coins: { coin: string; amount: number; usd: number }[]) =>
  db.insert(balanceDaysTable).values({ userId: user, exchange: "binance", account, day: "2026-12-16", total: 50, coins, readAt: new Date(NOW) });
const moved = (user: string, amount: number, via = "TRANSFER", way = "coinm") => db.insert(accountFlowsTable).values({
  userId: user, key: `${user}${amount}`, exchange: "binance", wallet: way, at: new Date(NOW - 5 * HOUR), kind: way === "account" ? "withdrawal" : "transfer", via, coin: "BTC", amount, usd: amount * 80 });

test("A coin that went to futures and was lost there closes its trade by itself, and the trade keeps its words", async () => {
  await save("left", fill(1, "buy", 2, -20));
  const [before] = await tradesOf("left");
  await write(before.id);
  await wallet("left", "spot", [{ coin: "USDT", amount: 50, usd: 50 }]);
  await moved("left", 2);
  assert.equal(await closeLeft("left", "binance", NOW), 0, "it could be on its way between two wallets");
  assert.equal(await closeLeft("left", "binance", NOW + MISSING_MS), 1);
  const [t, ...others] = await tradesOf("left");
  assert.deepEqual([others.length, t.id, t.isOpen, t.leftTo, t.exitPrice, t.realizedPnl, +t.closedAt!], [0, before.id, false, "futures", 80, 0, NOW - 5 * HOUR]);
  await kept(t);
  assert.equal(await closeLeft("left", "binance", NOW + 2 * MISSING_MS), 0);
  // A later purchase is a trade of its own, however often everything is read again.
  await save("left", fill(1, "buy", 2, -20), fill(2, "buy", 1, 1));
  assert.deepEqual((await tradesOf("left")).map(x => [x.isOpen, x.leftTo]), [[false, "futures"], [true, null]]);
});

test("The customer's own answer closes a trade, corrects it, and opens it again", async () => {
  await save("ask", fill(1, "buy", 2, -20));
  const [first] = await tradesOf("ask"), now = async () => (await tradesOf("ask")).map(t => [t.id, t.isOpen, t.leftTo, t.exitPrice, t.realizedPnl]);
  await wallet("ask", "spot", [{ coin: "USDT", amount: 50, usd: 50 }]);
  await moved("ask", -2, "crypto", "account");
  await closeLeft("ask", "binance", NOW);
  assert.equal(await closeLeft("ask", "binance", NOW + MISSING_MS), 0, "an address can be their own");
  const answer = async (said: Parameters<typeof answerLeft>[1]) => answerLeft((await tradesOf("ask"))[0], said);
  assert.equal(await answer({ to: "sold", at: NOW - 3 * HOUR, price: 100 }), first.id);
  assert.deepEqual(await now(), [[first.id, false, "sold", 100, 40]]);
  assert.equal(await answer({ to: "sent", at: NOW - 2 * HOUR, price: 90 }), first.id);
  assert.deepEqual(await now(), [[first.id, false, "sent", 90, 20]]);
  assert.equal(await answer({ to: "mine" }), first.id);
  assert.deepEqual(await now(), [[first.id, true, "mine", null, null]]);
  await save("ask", fill(2, "buy", 1, 1));
  assert.deepEqual((await now()).map(t => t[2]), ["mine"], "the answer stays after the next purchase");
  assert.equal((await db.select().from(tradeFillsTable).where(eq(tradeFillsTable.userId, "ask"))).length, 2);
});

test("The leverage of open and new futures trades is noted, and older ones stay unknown", async () => {
  const f = (n: number, symbol: string, side: "buy" | "sell", hour: number): Fill => ({ ...fill(n, side, 1, hour), key: `${symbol}${n}`, market: "futures", symbol, pnl: side === "sell" ? 5 : 0 });
  await save("lev", f(1, "BTCUSDT", "buy", -50), f(2, "BTCUSDT", "sell", -49), f(3, "BTCUSDT", "buy", -3), f(4, "ETHUSDT", "buy", -9), f(5, "ETHUSDT", "sell", -8));
  const asked: string[] = [], answer = (async (address: string) => {
    asked.push(new URL(address).pathname);
    return new Response(JSON.stringify({ positions: [{ symbol: "BTCUSDT", leverage: "20" }, { symbol: "ETHUSDT", leverage: "5" }] }));
  }) as unknown as typeof fetch;
  const note = (exchange: "binance" | "bybit" = "binance") => noteLeverage("lev", exchange, { apiKey: "k", apiSecret: "s" }, NOW, answer);
  assert.equal(await note(), 1);
  assert.deepEqual((await tradesOf("lev")).map(t => [t.symbol, t.isOpen, t.leverage, t.marginUsed]).sort(), [["BTCUSDT", false, 1, null], ["BTCUSDT", true, 20, 97 / 20], ["ETHUSDT", false, 1, null]].sort());
  assert.equal(await note(), 0);
  assert.deepEqual(asked, ["/fapi/v2/account"], "nothing is asked when nothing is missing");
  // Opened and closed between two looks.
  await save("lev", f(6, "ETHUSDT", "buy", -0.1), f(7, "ETHUSDT", "sell", -0.05));
  assert.equal(await note(), 2);
  assert.deepEqual((await tradesOf("lev")).filter(t => t.symbol === "ETHUSDT").map(t => t.leverage), [1, 5]);
  // An exchange that tells an order's leverage after its first trades were read.
  await save("late", f(8, "ETHUSDT", "buy", -5));
  await save("late", { ...f(8, "ETHUSDT", "buy", -5), leverage: 7 });
  assert.deepEqual((await tradesOf("late")).map(t => [t.leverage, t.isOpen]), [[7, true]]);
});

test("An answer is checked before it is kept: whose trade it is, the day, and the price", async () => {
  await save("route", fill(1, "buy", 2, -50));
  await save("stranger", fill(1, "buy", 2, -50));
  await save("route", { ...fill(2, "buy", 1, -50), key: "fut", market: "futures", symbol: "ETHUSDT" });
  const [mine, futures] = await tradesOf("route"), [other] = await tradesOf("stranger");
  const app = express().use(express.json()).use((_req, res, next) => { res.locals.userId = "route"; next(); }).use(leftCoinsRouter), server = app.listen(0);
  const real = globalThis.fetch, { port } = server.address() as { port: number };
  const put = async (id: number | string, body: object) => { const r = await real(`http://127.0.0.1:${port}/trades/${id}/left`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return [r.status, ((await r.json()) as { code?: string }).code]; };
  try {
    await during((async () => { throw new Error("no internet"); }) as unknown as typeof fetch, async () => {
      assert.deepEqual(await put(other.id, { to: "mine" }), [404, "failed"]);
      assert.deepEqual(await put(futures.id, { to: "mine" }), [409, "failed"]);
      for (const body of [{}, { to: "futures", day: "2026-12-15" }, { to: "sold" }, { to: "sold", day: "2026-13-40" }, { to: "sold", day: "2026-12-15", price: -1 }]) assert.deepEqual(await put(mine.id, body), [400, "failed"]);
      assert.deepEqual(await put("1e99", { to: "mine" }), [400, "failed"]);
      assert.deepEqual(await put(mine.id, { to: "sold", day: "2026-12-01", price: 5 }), [400, "before"]);
      assert.deepEqual(await put(mine.id, { to: "sold", day: "2099-01-01", price: 5 }), [400, "future"]);
      assert.deepEqual(await put(mine.id, { to: "sent", day: "2026-12-15" }), [400, "no_price"]);
      assert.deepEqual(await put(mine.id, { to: "sold", day: "2026-12-15", price: 5 }), [200, undefined]);
    });
  } finally { server.close(); }
  const [t] = await tradesOf("route");
  assert.deepEqual([t.id, t.isOpen, t.leftTo, t.exitPrice, t.closedAt!.toISOString()], [mine.id, false, "sold", 5, "2026-12-15T12:00:00.000Z"]);
  assert.equal((await tradesOf("stranger"))[0].isOpen, true);
});
