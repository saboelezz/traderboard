import assert from "node:assert/strict";
import { test } from "node:test";
import { countPeriods, periodOf } from "./trend-rows.ts";

const none = { finished: 9, tradingDays: 9, net: 9, winRate: 9, habitsNet: 9, habitTrades: 9, tradesPerDay: 9 };
const periods = [{ month: "2026-10", from: "2026-10-05", to: "2026-10-31", score: 70, ...none }, { month: "2026-11", from: "2026-11-01", to: "2026-11-30", score: null, ...none }];

test("a trade belongs to the period it was opened in", () => {
  const of = periodOf(periods);
  assert.deepEqual(["2026-10-04", "2026-10-05", "2026-10-31", "2026-11-01", "2026-11-30", "2026-12-01"].map(day => of({ day })), ["", "2026-10", "2026-10", "2026-11", "2026-11", ""]);
  assert.equal(periodOf([])({ day: "2026-11-01" }), "");
});

test("periods are counted again from the trades that are left, and the score stays", () => {
  const rows = countPeriods(periods, [
    { day: "2026-10-06", net: 10, habit: null }, { day: "2026-10-06", net: -4, habit: "revenge" }, { day: "2026-10-07", net: 0, habit: null },
  ], periodOf(periods));
  assert.deepEqual(rows[0], { month: "2026-10", from: "2026-10-05", to: "2026-10-31", score: 70, finished: 3, tradingDays: 2, net: 6, winRate: 1 / 3, habitsNet: -4, habitTrades: 1, tradesPerDay: 1.5 });
  assert.deepEqual(rows[1], { month: "2026-11", from: "2026-11-01", to: "2026-11-30", score: null, finished: 0, tradingDays: 0, net: 0, winRate: null, habitsNet: 0, habitTrades: 0, tradesPerDay: null });
});
