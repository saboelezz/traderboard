import { test } from "node:test";
import assert from "node:assert/strict";
import { beside, moodBefore, short, story } from "./market-parts.ts";

test("small moves are called still, and longer spans need bigger ones", () => {
  assert.deepEqual(story(0.03, -0.004, "day"), { market: "up", share: "down" });
  assert.deepEqual(story(0.03, -0.004, "month"), { market: "still", share: "still" });
  assert.deepEqual(story(-0.14, null, "month"), { market: "down", share: null });
});

test("a coin beside Bitcoin", () => {
  assert.equal(beside(0.21, 0.1)!.toFixed(4), "0.1000");
  assert.equal(beside(-0.1, -0.1), 0);
  assert.equal(beside(null, 0.1), null);
});

test("large amounts are short", () => assert.deepEqual([1.7836e12, 974.6e9, 999.9e9, 52_140_000, 2300].map(short), ["1.78T", "975B", "1.00T", "52.1M", "2.30K"]));

test("the mood a week before", () => {
  const mood = [{ day: "2026-12-17", value: 30, name: "Fear" }, { day: "2026-12-23", value: 12, name: "Extreme Fear" }, { day: "2026-12-24", value: 13, name: "Extreme Fear" }];
  assert.equal(moodBefore(mood, 7)?.value, 30);
  assert.equal(moodBefore(mood, 3), null);
  assert.equal(moodBefore([], 1), null);
});
