import { test } from "node:test";
import assert from "node:assert/strict";
import { spansOf } from "./review-parts.ts";

const day = (date: string, net: number, finished = 1) => ({ date, net, finished });

test("a short period is shown by day, with the days between and the total so far", () => {
  const { step, spans } = spansOf([day("2026-12-01", 0, 0), day("2026-12-02", 10), day("2026-12-04", -4, 2)], "2026-12-05");
  assert.equal(step, "day");
  assert.deepEqual(spans.map(s => [s.from.slice(8), s.net, s.finished, s.total]), [["02", 10, 1, 10], ["03", 0, 0, 10], ["04", -4, 2, 6], ["05", 0, 0, 6]]);
});

test("a long period is shown in bigger steps that add up to the same", () => {
  const { step, spans } = spansOf([day("2025-01-10", 5), day("2025-08-01", 7), day("2026-11-30", -2)], "2026-12-05");
  assert.equal(step, "month");
  assert.deepEqual([spans[0].from, spans.at(-1)!.to, spans.at(-1)!.total, spans.reduce((a, s) => a + s.net, 0)], ["2025-01-10", "2026-12-05", 10, 10]);
});

test("without a finished trade there is nothing to show", () => assert.deepEqual(spansOf([day("2026-12-01", 0, 0)], "2026-12-05").spans, []));
