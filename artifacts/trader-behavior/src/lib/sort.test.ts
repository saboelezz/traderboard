import assert from "node:assert/strict";
import { test } from "node:test";
import { sorted } from "./sort.ts";

test("numbers and names sort both ways, and empty cells always come last", () => {
  const rows = [{ n: 2, s: "b" }, { n: null, s: "" }, { n: -5, s: "a10" }, { n: 9, s: "A2" }], n = (r: (typeof rows)[number]) => r.n, s = (r: (typeof rows)[number]) => r.s;
  assert.deepEqual(sorted(rows, n, true).map(n), [9, 2, -5, null]);
  assert.deepEqual(sorted(rows, n, false).map(n), [-5, 2, 9, null]);
  assert.deepEqual(sorted(rows, s, false).map(s), ["A2", "a10", "b", ""]);
  assert.deepEqual(sorted(rows, s, true).map(s), ["b", "a10", "A2", ""]);
  assert.equal(rows[0].n, 2);
});
