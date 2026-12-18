import { test } from "node:test";
import assert from "node:assert/strict";
import { ManualTradeBody, manualTradeProblems, manualTradeRow } from "./manual-trade.ts";
import { isSettled, netPnl } from "./trade-result.ts";

const now = new Date("2026-12-16T12:00:00Z");
const base = {
  exchange: "binance", market: "futures", side: "long", symbol: "btc/usdt",
  openedAt: "2026-12-10T09:00:00+03:00", quantity: 0.5, entryPrice: 40000,
};
const read = (o: Record<string, unknown>) => ManualTradeBody.parse({ ...base, ...o });
const problems = (o: Record<string, unknown>) => manualTradeProblems(read(o), now);

test("a closed long works out its result from the prices, and fees come off once", () => {
  const t = read({ closedAt: "2026-12-10T12:30:00+03:00", exitPrice: 41000, fees: 12.5, leverage: 10 });
  assert.deepEqual(manualTradeProblems(t, now), []);
  const row = manualTradeRow(t, "u1");
  assert.equal(row.symbol, "BTCUSDT");
  assert.equal(row.asset, "BTC");
  assert.equal(row.direction, "buy");
  assert.equal(row.realizedPnl, 500);
  assert.equal(row.isOpen, false);
  assert.equal(row.marginUsed, 2000);
  assert.equal(row.sourceKey, null);
  assert.equal(row.timestamp?.toISOString(), "2026-12-10T06:00:00.000Z");
  const saved = { isOpen: row.isOpen!, realizedPnl: row.realizedPnl ?? null, fees: row.fees! };
  assert.ok(isSettled(saved));
  assert.equal(netPnl(saved), 487.5);
});

test("a short gains when the price falls", () => {
  const row = manualTradeRow(read({ side: "short", closedAt: "2026-12-10T10:00:00Z", exitPrice: 39000 }), "u1");
  assert.equal(row.direction, "sell");
  assert.equal(row.realizedPnl, 500);
});

test("the exchange's own result wins over the prices", () => {
  const row = manualTradeRow(read({ closedAt: "2026-12-10T10:00:00Z", exitPrice: 41000, pnl: 480.25 }), "u1");
  assert.equal(row.realizedPnl, 480.25);
});

test("a trade without a close is open and has no result", () => {
  const row = manualTradeRow(read({}), "u1");
  assert.equal(row.isOpen, true);
  assert.equal(row.realizedPnl, null);
  assert.equal(row.closedAt, null);
});

test("mistakes are named", () => {
  assert.deepEqual(problems({ closedAt: "2026-12-10T05:00:00Z", exitPrice: 1 }), ["closeBeforeOpen"]);
  assert.deepEqual(problems({ exitPrice: 41000 }), ["closeMissing"]);
  assert.deepEqual(problems({ closedAt: "2026-12-10T10:00:00Z" }), ["exitMissing"]);
  assert.deepEqual(problems({ openedAt: "2026-12-17T12:00:00Z" }), ["future"]);
  assert.deepEqual(problems({ openedAt: "2008-06-01T00:00:00Z" }), ["tooOld"]);
  assert.deepEqual(problems({ market: "spot", side: "short" }), ["spotShort"]);
  assert.deepEqual(problems({ market: "spot", leverage: 5 }), ["spotLeverage"]);
  assert.deepEqual(problems({ pnl: 10 }), ["pnlOpen"]);
  assert.deepEqual(problems({ symbol: "<b>" }), ["symbol"]);
});

test("the shape is checked before the sense", () => {
  for (const bad of [{ quantity: 0 }, { entryPrice: -1 }, { fees: -2 }, { leverage: 0.5 }, { symbol: "" }, { market: "options" }, { extra: 1 }, { openedAt: "yesterday" }]) {
    assert.equal(ManualTradeBody.safeParse({ ...base, ...bad }).success, false, JSON.stringify(bad));
  }
});
