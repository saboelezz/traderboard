import { test } from "node:test";
import assert from "node:assert/strict";
import { dayShape } from "./risk-parts.ts";

test("every day is counted once, with losing and winning days apart", () => {
  const { bins, usualLoss, usualGain, rough } = dayShape([-30, -10, -5, 0, 5, 10, 20, 40]);
  assert.equal(bins.reduce((a, b) => a + b.days, 0), 8);
  assert.ok(bins.some(b => b.to === 0) && bins.every(b => b.to <= 0 || b.from >= 0));
  assert.deepEqual([usualLoss, usualGain, rough], [-10, 15, null]);
  assert.equal(bins.filter(b => b.to <= 0).reduce((a, b) => a + b.days, 0), 3);
});

test("one extreme day does not squeeze the others together", () => {
  const { bins, rough } = dayShape([-5000, ...Array.from({ length: 19 }, (_, i) => i - 9)]);
  assert.ok(bins.length >= 6 && bins[0].end === "low" && bins[0].from === -10);
  assert.equal(rough, -5000);
});

test("small amounts, as in bitcoin, and nothing at all", () => {
  assert.ok(dayShape([0.0002, -0.0001, 0.0004]).bins.length > 2);
  assert.deepEqual(dayShape([]), { bins: [], usualLoss: null, usualGain: null, rough: null });
  assert.deepEqual(dayShape([0, 0]).bins, []);
});
