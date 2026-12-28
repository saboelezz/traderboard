import { after, test } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { db, exchangeLinksTable, pool, tradeTagsTable, tradesTable } from "@workspace/db";
import { storeTrades } from "./trade-store";
import { syncLink } from "./exchange-sync";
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
