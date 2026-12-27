import assert from "node:assert/strict";
import { test } from "node:test";
import { BOXES, cashDays, colourOf, isPlain, says, shareOf, sumOf } from "./calendar-days.ts";

const entry = (day: string, value: number) => ({ day, value, kind: "p2p", who: "", coin: "USDT" });
const balance = (day: string, total: number, more = {}) => ({ day, total, parts: {}, coins: {}, in: 0, out: 0, futures: 0, price: 0, costs: 0, other: 0, real: true, ...more });

test("money of a day is counted once, with and without a known balance", () => {
  const days = cashDays([entry("2026-01-02", 100), entry("2026-01-02", -30), entry("2026-02-01", 50)], [balance("2026-02-02", 1010, { price: -40 }), balance("2026-02-01", 1050, { in: 50, futures: 12, costs: -2 })]);
  assert.deepEqual(days.map(d => [d.date, d.netPnl, d.tradeCount]), [["2026-01-02", 70, 2], ["2026-02-01", 50, 1], ["2026-02-02", 0, 0]]);
  const s = sumOf(days);
  assert.deepEqual([s.in, s.out, s.net, s.trades, s.made, s.change, s.end, s.known], [150, 30, 120, 3, -30, 20, 1010, 2]);
  // A quiet day says nothing about money in and out, but it has a balance.
  assert.deepEqual([says("cash", "net", days[2]), says("cash", "end", days[2]), says("cash", "end", days[0])], [false, true, false]);
});

test("the colour follows the number in the box", () => {
  const s = sumOf([{ date: "2026-01-02", netPnl: -60, fees: 5, tradeCount: 4, winCount: 1, volume: 900, cash: { in: 100, out: 30, made: -40, change: 30, end: 1030 } }]);
  assert.deepEqual(BOXES.map(b => b.split(":")[1] as Parameters<typeof colourOf>[0]).map(show => [show, colourOf(show, s), isPlain(show)]), [
    ["net", -60, false], ["trades", 4, true], ["winRate", 0.25, true], ["avg", -15, false], ["fees", -5, false], ["volume", 900, true],
    ["net", -60, false], ["in", 100, false], ["out", -30, false], ["entries", 4, true], ["made", -40, false], ["change", 30, false], ["end", 1030, true],
  ]);
  assert.deepEqual([1000, 1050, 1100].map(shareOf("end", [1000, 1050, 1100])), [0, 0.5, 1]);
  assert.deepEqual([shareOf("end", [1000])(1000), shareOf("winRate", [0.2])(0.2), shareOf("trades", [4, 16])(4), shareOf("trades", [])(0)], [1, 0.2, 0.5, 0]);
});
