import assert from "node:assert/strict";
import { test } from "node:test";
import { effectsOf } from "./effects.ts";

test("groups are compared with the usual trade, the biggest difference first", () => {
  const { helps, improve, least } = effectsOf([{ key: "focused", n: 30, avg: 20 }, { key: "monday", n: 12, avg: 45 }, { key: "anxious", n: 10, avg: -30 }, { key: "night", n: 9, avg: 9 }], 10, 100);
  assert.equal(least, 5);
  assert.deepEqual(helps.map(g => [g.key, g.diff]), [["monday", 35], ["focused", 10]]);
  assert.deepEqual(improve.map(g => [g.key, g.diff]), [["anxious", -40], ["night", -1]]);
});

test("groups that are too small, or nearly everything, are left out", () => {
  const { helps, improve, least } = effectsOf([{ key: "few", n: 19, avg: 500 }, { key: "nearly all", n: 390, avg: 50 }, { key: "enough", n: 20, avg: 5 }], 10, 400);
  assert.equal(least, 20);
  assert.deepEqual(helps, []);
  assert.deepEqual(improve.map(g => g.key), ["enough"]);
});

test("only the first few are shown", () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ key: String(i), n: 10, avg: i + 1 }));
  assert.equal(effectsOf(many, 0, 200).helps.length, 4);
  assert.equal(effectsOf(many, 0, 200, 2).helps[0].key, "8");
});
