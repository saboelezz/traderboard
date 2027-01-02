import assert from "node:assert/strict";
import { test } from "node:test";
import { BOXES, cashDays, colourOf, isPlain, says, shareOf, sumOf, weeksOf, yearsIn } from "./calendar-days.ts";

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

test("a week is whole and has one number, also where two months or two years meet", () => {
  const seen = new Map<string, number>();
  for (let year = 2023; year <= 2030; year++) for (let month = 0; month < 12; month++) {
    const weeks = weeksOf(year, month), own = `${year}-${String(month + 1).padStart(2, "0")}`;
    assert.equal(weeks.flatMap(w => w.days).filter(d => d.startsWith(own)).length, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    for (const w of weeks) {
      assert.equal(w.days.length, 7);
      assert.equal(new Date(w.from).getUTCDay(), 0);
      assert.ok(w.days.some(d => d.startsWith(own)));
      assert.equal(seen.get(w.from) ?? w.n, w.n);
      seen.set(w.from, w.n);
    }
  }
  const numbers = [...seen].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, n]) => n);
  numbers.forEach((n, i) => i && assert.ok(n === numbers[i - 1] + 1 || (n === 1 && numbers[i - 1] >= 52)));
  assert.deepEqual(weeksOf(2027, 0)[0], { days: ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"], from: "2026-12-27", to: "2027-01-02", n: 1 });
  assert.deepEqual(yearsIn(2027, [0]).sort(), [2026, 2027]);
  assert.deepEqual(yearsIn(2026, [5]), [2026]);
});
