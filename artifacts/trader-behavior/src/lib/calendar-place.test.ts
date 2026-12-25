import assert from "node:assert/strict";
import { test } from "node:test";
import { address, backTo, kept, read, type Place } from "./calendar-place.ts";

const back = (p: Place, left: string, today: string) => read(JSON.parse(JSON.stringify(kept(p, left))), today);

test("the calendar comes back the way it was left", () => {
  const march = { view: "month", y: 2025, m: 2 } as const, year = { view: "year", y: 2024, m: 0 } as const;
  assert.deepEqual(back(march, "2026-12-24", "2027-01-05"), march);
  assert.deepEqual(back(year, "2026-12-24", "2027-01-05"), year);
  // Left on the running month or year, it opens on the running one.
  assert.deepEqual(back({ view: "month", y: 2026, m: 11 }, "2026-12-24", "2027-01-05"), { view: "month", y: 2027, m: 0 });
  assert.deepEqual(back({ view: "year", y: 2026, m: 3 }, "2026-12-24", "2027-01-05"), { view: "year", y: 2027, m: 0 });
  for (const bad of [null, 5, {}, { view: "week", y: 2025, m: 1 }, { view: "month", y: 1990, m: 1 }, { view: "month", y: 2025, m: 12 }]) assert.equal(read(bad, "2026-12-24"), null);
});

test("a day leads back to the calendar it was opened from", () => {
  assert.equal(backTo("2025-03-09", null), "/calendar?view=month&y=2025&m=3");
  assert.equal(backTo("2025-03-09", { view: "year", y: 2025, m: 0 }), address({ view: "year", y: 2025, m: 0 }));
  assert.equal(backTo("2025-03-09", { view: "year", y: 2024, m: 0 }), "/calendar?view=month&y=2025&m=3");
  assert.equal(backTo("2025-03-09", { view: "month", y: 2024, m: 5 }), "/calendar?view=month&y=2025&m=3");
});
