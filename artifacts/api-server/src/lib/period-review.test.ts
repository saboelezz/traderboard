import { test } from "node:test";
import assert from "node:assert/strict";
import { findPatterns, reviewPeriod } from "./period-review.ts";
import { clockFor } from "./user-time.ts";

const clock = clockFor("Asia/Riyadh");
const MIN = 60_000;
/** A trade opened at a Riyadh wall time, held `minutes`, with a result after fees. */
const trade = (at: string, minutes: number, net: number | null, notional = 1000) => {
  const openedAt = new Date(at + "+03:00");
  return { openedAt, closedAt: net == null ? null : new Date(openedAt.getTime() + minutes * MIN), notional, net, fees: 1, gross: net == null ? null : net + 1 };
};

test("trading again within 30 minutes of a loss is found, a later trade is not", () => {
  const loss = trade("2026-12-06T10:00:00", 30, -50);
  const quick = trade("2026-12-06T10:45:00", 10, 20);
  const later = trade("2026-12-06T12:00:00", 10, 20);
  const found = findPatterns([loss, quick, later], [], clock);
  assert.deepEqual([...found.get("quick_after_loss")!], [quick]);
});

test("a bigger trade after a loss is measured against the trader's own recent size", () => {
  const history = Array.from({ length: 6 }, (_, i) => trade(`2026-11-2${i}T10:00:00`, 30, 5, 1000));
  const loss = trade("2026-12-06T10:00:00", 30, -50, 1000);
  const big = trade("2026-12-06T11:00:00", 30, -80, 2000);
  const normal = trade("2026-12-06T13:00:00", 30, 10, 1100);
  const found = findPatterns([loss, big, normal], history, clock);
  assert.deepEqual([...found.get("bigger_after_loss")!], [big]);
});

test("losers held more than twice as long as the typical winner are found", () => {
  const ts = [trade("2026-12-06T10:00:00", 20, 10), trade("2026-12-07T10:00:00", 20, 10), trade("2026-12-08T10:00:00", 30, -5), trade("2026-12-09T10:00:00", 90, -40)];
  assert.deepEqual([...findPatterns(ts, [], clock).get("held_losers")!], [ts[3]]);
});

test("busy days and late nights use the customer's own clock", () => {
  const usual = ["01", "02", "03", "04"].map(d => trade(`2026-11-${d}T10:00:00`, 10, 5));
  const busy = Array.from({ length: 4 }, (_, i) => trade(`2026-12-06T1${i}:00:00`, 10, -5));
  const night = trade("2026-12-07T02:30:00", 10, -5); // 23:30 UTC the day before
  const found = findPatterns([...busy, night], usual, clock);
  assert.equal(found.get("busy_days")!.size, 4);
  assert.deepEqual([...found.get("late_night")!], [night]);
});

test("the review totals, days, notes and the costliest pattern add up", () => {
  const ts = [
    ...Array.from({ length: 5 }, (_, i) => trade(`2026-12-0${i + 1}T03:00:00`, 30, -20)), // night losses
    ...Array.from({ length: 5 }, (_, i) => trade(`2026-12-0${i + 1}T14:00:00`, 30, 30)),
    trade("2026-12-06T14:00:00", 0, null),
  ];
  const r = reviewPeriod({
    period: ts, history: [], clock,
    notes: [{ date: "2026-12-01", mood: "anxious", sleep: "poor", planFollowed: false }, { date: "2026-12-02", mood: "focused", sleep: "good", planFollowed: true }],
  });
  assert.equal(r.totals.trades, 11);
  assert.equal(r.totals.open, 1);
  assert.equal(r.totals.net, 50);
  assert.equal(r.totals.tradingDays, 6);
  const night = r.patterns.find(p => p.id === "late_night")!;
  assert.deepEqual([night.trades, night.net, night.others, night.comparable], [5, -100, 5, true]);
  assert.equal(r.costliest, "late_night");
  assert.equal(r.days.length, 6);
  assert.deepEqual(r.days[0].patterns, ["late_night"]);
  assert.equal(r.days[0].mood, "anxious");
  assert.equal(r.days[0].weekday, 2); // 1 Dec 2026 is a Tuesday
  assert.equal(r.feelings.notedTradingDays, 2);
  assert.deepEqual(r.feelings.plan.map(g => [g.key, g.days, g.net]).sort(), [["no", 1, 10], ["yes", 1, 10]]);
});

test("a period with too few trades says so instead of naming a costliest pattern", () => {
  const r = reviewPeriod({ period: [trade("2026-12-06T03:00:00", 10, -5)], history: [], notes: [], clock });
  assert.equal(r.costliest, null);
  assert.equal(r.patterns.find(p => p.id === "late_night")!.comparable, false);
  assert.equal(r.bestDay, null);
  assert.deepEqual(r.worstDay, { date: "2026-12-06", net: -5 });
});

test("an empty period is empty, not broken", () => {
  const r = reviewPeriod({ period: [], history: [], notes: [], clock });
  assert.equal(r.totals.trades, 0);
  assert.equal(r.totals.winRate, null);
  assert.deepEqual(r.days, []);
});
