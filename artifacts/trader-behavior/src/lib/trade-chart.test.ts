import test from "node:test";
import assert from "node:assert/strict";
import { afterClose, heldAt, marks, priceTicks, resultAt, sizeFor, timeTicks, within, type Fill, type Held } from "./trade-chart.ts";

const HOUR = 3_600_000, DAY = 24 * HOUR;
const held: Held[] = [{ at: 10, size: 1, price: 100, banked: -1 }, { at: 20, size: 3, price: 90, banked: -2 }, { at: 30, size: 0, price: 95, banked: 13 }];

test("the result follows what was held at that moment", () => {
  assert.equal(heldAt(held, 5), null);
  assert.equal(resultAt(held, 5, 100, true), null);
  assert.equal(resultAt(held, 10, 110, true), 9);
  assert.equal(resultAt(held, 25, 80, true), -32);
  assert.equal(resultAt(held, 25, 80, false), 28);
  assert.equal(resultAt(held, 99, 1, true), 13);
});

test("candles grow with the time shown", () => {
  assert.deepEqual([2 * HOUR, 12 * HOUR, 2 * DAY, 30 * DAY, 170 * DAY, 505 * DAY, 3000 * DAY].map(sizeFor), ["1m", "5m", "1h", "4h", "1d", "3d", "1w"]);
});

test("a view stays inside the chart and never closes up", () => {
  const all = { from: 0, to: 1000 };
  assert.deepEqual(within({ from: -50, to: 50 }, all, 10), { from: 0, to: 100 });
  assert.deepEqual(within({ from: 990, to: 992 }, all, 10), { from: 986, to: 996 });
  assert.deepEqual(within({ from: -500, to: 5000 }, all, 10), all);
});

test("prices are marked at round numbers", () => {
  assert.deepEqual(priceTicks(1980, 4110, 5), [2000, 2500, 3000, 3500, 4000]);
  assert.deepEqual(priceTicks(0.0712, 0.0788, 4), [0.072, 0.074, 0.076, 0.078]);
  assert.deepEqual(priceTicks(5, 5, 4), [5]);
});

test("times are marked on the clock, days and months on the calendar", () => {
  const at = (s: string) => new Date(s).getTime();
  const hours = timeTicks({ from: at("2026-03-04T20:10"), to: at("2026-03-05T06:00") }, 6);
  assert.deepEqual(hours.map(t => [new Date(t.at).getHours(), t.kind]), [[22, "time"], [0, "day"], [2, "time"], [4, "time"], [6, "time"]]);
  const months = timeTicks({ from: at("2025-10-20T00:00"), to: at("2026-08-20T00:00") }, 10);
  assert.deepEqual(months.map(t => new Date(t.at).getMonth() + 1), [11, 1, 3, 5, 7]);
  const year = timeTicks({ from: at("2025-10-20T00:00"), to: at("2026-03-20T00:00") }, 6);
  assert.deepEqual(year.map(t => t.kind), ["month", "month", "year", "month", "month"]);
  for (const days of [10, 25, 60]) assert.ok(timeTicks({ from: at("2026-03-04T00:00"), to: at("2026-03-04T00:00") + days * DAY }, 8).length >= 4);
});

test("fills close together become one mark at their average", () => {
  const f = (at: number, side: string, price: number, quantity: number): Fill => ({ at, side, price, quantity, fee: 0, closes: false });
  const m = marks([f(0, "buy", 100, 1), f(2, "sell", 120, 1), f(4, "buy", 90, 3), f(50, "buy", 80, 1)], 10);
  assert.deepEqual(m.map(x => [x.side, x.price, x.at, x.fills.length]), [["buy", 92.5, 3, 2], ["sell", 120, 2, 1], ["buy", 80, 50, 1]]);
});

test("what the price did after the close, from the trade's side", () => {
  const candles = [{ t: 0, o: 1, h: 1, l: 1, c: 100 }, { t: 60, o: 1, h: 1, l: 1, c: 110 }];
  assert.deepEqual(afterClose({ candles, step: 60, closeAt: 30, exit: 100, long: true }), { pct: 10, over: 90 });
  assert.equal(afterClose({ candles, step: 60, closeAt: 30, exit: 100, long: false })?.pct, -10);
  assert.equal(afterClose({ candles, step: 60, closeAt: null, exit: null, long: true }), null);
});
