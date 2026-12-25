import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, around, cardsUpTo, datesOf, dayCount, isDay, named, rangeName, startOf, step, type DateKey, type DateRange } from "./dates.ts";

const TODAY = "2026-12-24"; // a Thursday
const span = (r: DateRange | null) => r && `${r.from} ${r.to} ${r.preset}`;

test("each choice covers the days its name says", () => {
  const at = (k: DateKey, today = TODAY) => { const r = datesOf(k, today); return `${r.from} ${r.to}`; };
  assert.equal(at("last7"), "2026-12-18 2026-12-24");
  assert.equal(dayCount(datesOf("last30", TODAY)), 30);
  assert.equal(at("week"), "2026-12-20 2026-12-24");
  assert.equal(at("lastWeek"), "2026-12-13 2026-12-19");
  assert.equal(at("lastMonth"), "2026-11-01 2026-11-30");
  assert.equal(at("lastQuarter"), "2026-07-01 2026-09-30");
  assert.equal(at("lastQuarter", "2026-02-10"), "2025-10-01 2025-12-31");
  assert.equal(at("lastYear"), "2025-01-01 2025-12-31");
  assert.equal(at("week", "2026-12-20"), "2026-12-20 2026-12-20"); // Sunday starts one
  assert.equal(startOf("month", "2026-01-31", 1), "2026-02-01");
});

test("the arrows go by whole months, or by as many days", () => {
  const month = datesOf("month", TODAY), before = step(month, -1, TODAY)!;
  assert.equal(span(before), "2026-11-01 2026-11-30 lastMonth");
  assert.equal(span(step(before, -1, TODAY)), "2026-10-01 2026-10-31 custom");
  assert.equal(span(step(step(before, -1, TODAY)!, 1, TODAY)), "2026-11-01 2026-11-30 lastMonth");
  assert.equal(span(step(before, 1, TODAY)), "2026-12-01 2026-12-24 month");
  assert.equal(step(month, 1, TODAY), null);
  assert.equal(span(step(datesOf("last7", TODAY), -1, TODAY)), "2026-12-11 2026-12-17 custom");
  assert.equal(span(step({ from: "2026-12-11", to: "2026-12-17", preset: "custom" }, 1, TODAY)), "2026-12-18 2026-12-24 custom");
  assert.equal(step(datesOf("all", TODAY), -1, TODAY), null);
  assert.equal(span(step(datesOf("lastYear", TODAY), -1, TODAY)), "2024-01-01 2024-12-31 custom");
});

test("dates get the name a person would use", () => {
  assert.equal(named("2026-11-01", "2026-11-30", TODAY).preset, "lastMonth");
  assert.equal(named("2026-11-02", "2026-11-30", TODAY).preset, "custom");
  const name = (from: string, to: string) => rangeName({ from, to, preset: "custom" }, TODAY);
  assert.equal(name("2026-10-01", "2026-10-31"), "October 2026");
  assert.equal(name("2026-04-01", "2026-06-30"), "Q2 2026");
  assert.equal(name("2024-01-01", "2024-12-31"), "2024");
  assert.equal(name("2026-10-03", "2026-10-05"), "Oct 3 – Oct 5, 2026");
  assert.equal(name("2025-12-30", "2026-01-02"), "Dec 30, 2025 – Jan 2, 2026");
  assert.equal(name("2026-10-03", "2026-10-03"), "Oct 3, 2026");
});

test("a page with no trades in its dates can go to where the latest one is", () => {
  const to = (from: string, last: string, day: string) => span(around({ from, to: last }, day, TODAY));
  assert.equal(to("2026-12-18", TODAY, "2026-10-14"), "2026-10-11 2026-10-17 custom");
  assert.equal(to("2026-11-25", TODAY, "2026-10-14"), "2026-10-01 2026-10-31 custom");
  assert.equal(to("2026-11-25", "2026-11-26", "2026-12-23"), "2026-12-20 2026-12-24 week");
  assert.equal(to("2026-09-26", TODAY, "2026-03-31"), "2026-01-01 2026-03-31 custom"); // the 90 days up to it
  assert.equal(to("2026-07-01", TODAY, "2026-02-10"), "2025-09-01 2026-02-28 custom"); // six whole months
  assert.equal(to("2025-01-01", "2025-06-30", "2026-12-10"), "2026-07-01 2026-12-24 custom");
});

test("the dashboard's cards go back to the latest trade", () => {
  assert.deepEqual(cardsUpTo("2026-12-01", TODAY), ["month", "lastMonth", "month-2", "month-3", "month-4"]);
  assert.deepEqual(cardsUpTo("2026-10-14", TODAY), ["month-2", "month-3", "month-4", "month-5", "month-6"]);
  assert.equal(cardsUpTo("2026-04-30", TODAY)[4], "month-12");
  assert.deepEqual(cardsUpTo("2026-03-31", TODAY), ["quarter-3", "quarter-4", "quarter-5", "quarter-6", "quarter-7"]);
  assert.equal(cardsUpTo("2026-03-31", "2027-01-10")[0], "quarter-4");
  assert.deepEqual(cardsUpTo("2023-05-05", TODAY).slice(0, 2), ["custom:2023-01-01:2023-12-31", "custom:2022-01-01:2022-12-31"]);
});

test("only real days are days", () => {
  assert.deepEqual(["2026-02-29", "2024-02-29", "2026-1-1", "", null].map(isDay), [false, true, false, false, false]);
  assert.equal(addDays("2026-03-28", 2), "2026-03-30");
});
