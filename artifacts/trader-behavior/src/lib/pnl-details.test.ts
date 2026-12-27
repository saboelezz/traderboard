import { test } from "node:test";
import assert from "node:assert/strict";
import { detailOf, groupsOf } from "./pnl-details.ts";
import type { ReportTrade } from "./report.ts";

const T = (id: number, day: string, hours: number, gross: number, more: Partial<ReportTrade> = {}): ReportTrade => ({
  id, day, at: `${day}T08:00:00Z`, closedAt: new Date(Date.parse(`${day}T08:00:00Z`) + hours * 3_600_000).toISOString(), symbol: "BTCUSDT", coin: "BTC", exchange: "binance", market: "spot", side: "long",
  gross, fees: 1, net: gross - 1, habit: null, mood: null, planFollowed: null, entry: 1, exit: 1, size: 1, ...more,
} as ReportTrade);
const TRADES = [T(1, "2026-12-01", 0.5, 30), T(2, "2026-12-01", 30, -10, { market: "futures", side: "short" }), T(3, "2026-12-02", 2, -40, { market: "futures" }), T(4, "2026-12-03", 2, 0)];

test("every split adds up to the same totals", () => {
  const d = detailOf(TRADES);
  for (const groups of Object.values(d.by)) {
    const sum = (k: "trades" | "won" | "lost" | "fees") => [...groups.values()].reduce((a, t) => a + t[k], 0);
    assert.deepEqual([sum("trades"), sum("won"), sum("lost"), sum("fees")], [4, 30, -50, 4]);
  }
});

test("the largest trades, the time held and the days", () => {
  const d = detailOf(TRADES);
  assert.deepEqual([d.topWin, d.topLoss], [{ id: 1, v: 30 }, { id: 3, v: -40 }]);
  assert.deepEqual([d.heldWon, d.heldLost, d.held], [30, 960, 517.5]);
  assert.deepEqual([d.upDays, d.downDays, d.best, d.worst], [1, 2, { day: "2026-12-01", v: 18 }, { day: "2026-12-02", v: -41 }]);
  const none = detailOf([]);
  assert.deepEqual([none.topWin, none.held, none.best, none.upDays], [null, null, null, 0]);
});

test("a split is only worth it with two groups", () => {
  const d = detailOf(TRADES);
  assert.deepEqual(groupsOf(d, "market", t => t.lost), []);
  assert.deepEqual(groupsOf(d, "market", t => t.trades), ["spot", "futures"]);
  assert.deepEqual(groupsOf(d, "held", t => t.lost), ["day", "week"]);
});
