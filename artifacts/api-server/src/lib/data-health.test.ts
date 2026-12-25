import { test } from "node:test";
import assert from "node:assert/strict";
import { dataHealth, type HealthTrade, type CheckId } from "./data-health.ts";

const now = new Date("2026-12-20T12:00:00Z");
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
let id = 1;
const trade = (open: string, extra: Partial<HealthTrade> = {}): HealthTrade => {
  const openedAt = new Date(open + "Z");
  return {
    id: id++, openedAt, closedAt: new Date(+openedAt + 3_600_000), isOpen: false, realizedPnl: 10, fees: 1,
    exchange: "binance", market: "spot", symbol: "BTCUSDT", direction: "buy", quantity: 1, entryPrice: 100,
    sourceKey: `k${id}`, ...extra,
  };
};
const count = (h: ReturnType<typeof dataHealth>, c: CheckId) => h.checks.find(x => x.id === c)!.count;

test("clean data has nothing to check", () => {
  const h = dataHealth([trade("2026-12-18T10:00:00"), trade("2026-12-19T10:00:00", { entryPrice: 101 })], now, dayOf);
  assert.equal(h.issues, 0);
  assert.equal(h.sources.length, 1);
  assert.equal(h.sources[0].daysSinceLast, 1);
});

test("each problem is found and counted once", () => {
  const h = dataHealth([
    trade("2026-12-01T10:00:00", { closedAt: null }),                              // no close time
    trade("2026-12-02T10:00:00", { realizedPnl: null }),                           // closed, no result
    trade("2026-12-03T10:00:00", { fees: 0 }),                                     // imported, no fees
    trade("2026-12-03T12:00:00", { fees: 0, sourceKey: null, exchange: "manual" }), // by hand: not checked for fees
    trade("2026-12-04T10:00:00", { entryPrice: 200 }),
    trade("2026-12-04T10:00:30", { entryPrice: 200, sourceKey: null, exchange: "manual" }), // same trade added by hand
    trade("2026-10-01T10:00:00", { isOpen: true, closedAt: null, realizedPnl: null, entryPrice: 50 }), // open 80 days
  ], now, dayOf);
  assert.equal(count(h, "no_close_time"), 1);
  assert.equal(count(h, "no_result"), 1);
  assert.equal(count(h, "no_fees"), 1);
  assert.equal(count(h, "duplicates"), 1);
  assert.equal(count(h, "stale_open"), 1);
  assert.equal(h.byHand, 2);
  assert.equal(h.open, 1);
});

test("an exchange that went quiet while another is recent is flagged", () => {
  const h = dataHealth([
    trade("2026-11-01T10:00:00", { exchange: "bybit", market: "futures" }),
    trade("2026-12-19T10:00:00"),
  ], now, dayOf);
  assert.equal(count(h, "quiet_source"), 1);
  assert.equal(h.checks.find(c => c.id === "quiet_source")!.examples[0].exchange, "bybit");
  // One exchange alone is never "quiet": the trader may simply have paused.
  assert.equal(count(dataHealth([trade("2026-11-01T10:00:00")], now, dayOf), "quiet_source"), 0);
});

test("two equal trades from the exchange's own list, one after the other, are not a double", () => {
  const first = trade("2026-12-18T10:00:00", { closedAt: new Date("2026-12-18T10:00:20Z"), sourceKey: "fill:a" });
  assert.equal(count(dataHealth([first, trade("2026-12-18T10:00:50", { sourceKey: "fill:b" })], now, dayOf), "duplicates"), 0);
  assert.equal(count(dataHealth([first, trade("2026-12-18T10:00:50", { sourceKey: null })], now, dayOf), "duplicates"), 1, "by hand and from the exchange still is");
});
