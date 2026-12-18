import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PLAN, checkInMessage, compareDays, dueKinds, importMessage, localNow, patternFacts, patternMessage } from "./alert-messages.ts";
import { clockFor } from "./user-time.ts";

const clock = clockFor("Asia/Riyadh");
const plan = { ...DEFAULT_PLAN, checkIn: { time: "08:30", days: 0b0011111 } }; // Sunday to Thursday

test("an alert is due from its time for an hour, in the trader's own time zone, on chosen days", () => {
  // 18 Dec 2026 is a Friday; 17 Dec a Thursday.
  assert.deepEqual(dueKinds(plan, "Asia/Riyadh", new Date("2026-12-17T05:29:00Z")), []); // 08:29 Riyadh
  assert.deepEqual(dueKinds(plan, "Asia/Riyadh", new Date("2026-12-17T05:30:00Z")), ["check_in"]);
  assert.deepEqual(dueKinds(plan, "Asia/Riyadh", new Date("2026-12-17T06:29:00Z")), ["check_in"]);
  assert.deepEqual(dueKinds(plan, "Asia/Riyadh", new Date("2026-12-17T06:30:00Z")), []);
  assert.deepEqual(dueKinds(plan, "Asia/Riyadh", new Date("2026-12-18T05:40:00Z")), []); // Friday is off
  assert.deepEqual(localNow("Asia/Riyadh", new Date("2026-12-17T22:30:00Z")), { date: "2026-12-18", weekday: 5, minutes: 90 });
});

const day = (date: string, net: number, hour = 14) => {
  const openedAt = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00+03:00`);
  return { openedAt, closedAt: new Date(openedAt.getTime() + 30 * 60_000), notional: 1000, net, fees: 1, gross: net + 1 };
};

test("today's weekday is named only when it is clearly the weakest", () => {
  // Thursdays lose, other days win; ten weeks back from Thursday 17 Dec 2026.
  const trades = [];
  for (let w = 1; w <= 10; w++) {
    const thu = new Date(Date.UTC(2026, 11, 17 - 7 * w)).toISOString().slice(0, 10);
    const mon = new Date(Date.UTC(2026, 11, 14 - 7 * w)).toISOString().slice(0, 10);
    trades.push(day(thu, -30), day(mon, 20));
  }
  const facts = patternFacts(trades, clock, "2026-12-17", 4);
  const weekday = facts.find(f => f.kind === "weekday");
  assert.ok(weekday && weekday.kind === "weekday");
  assert.equal(weekday.days, 10);
  assert.equal(weekday.avgNet, -30);
  assert.equal(weekday.otherAvgNet, 20);
  assert.equal(patternFacts(trades, clock, "2026-12-14", 1).some(f => f.kind === "weekday"), false); // Monday is fine
});

test("the costliest behaviour of the last 30 days is named", () => {
  const trades = [];
  for (let d = 1; d <= 6; d++) {
    const date = `2026-12-${String(d).padStart(2, "0")}`;
    trades.push(day(date, -20, 2), day(date, 25, 15)); // night losses
  }
  const facts = patternFacts(trades, clock, "2026-12-17", 4);
  assert.deepEqual(facts, [{ kind: "behaviour", id: "late_night", trades: 6, net: -120 }]);
  const msg = patternMessage("en", facts)!;
  assert.equal(msg.body, 'Last 30 days, "late-night trades" cost you -$120.00.');
  assert.match(patternMessage("ar", facts)!.body, /صفقات آخر الليل.*\u2066-\$120\.00\u2069/);
  assert.equal(patternMessage("en", []), null);
});

test("days with a mood are compared with other noted days, only with enough of each", () => {
  const days = [
    { mood: "anxious", sleep: "poor", net: -40 }, { mood: "anxious", sleep: "poor", net: -20 }, { mood: "anxious", sleep: "good", net: 0 },
    { mood: "focused", sleep: "good", net: 30 }, { mood: "focused", sleep: "good", net: 10 }, { mood: "neutral", sleep: null, net: 20 },
  ];
  assert.deepEqual(compareDays(days, "mood", "anxious"), { key: "anxious", days: 3, avgNet: -20, otherDays: 3, otherAvgNet: 20 });
  assert.equal(compareDays(days, "sleep", "poor"), null); // only 2 poor nights
  assert.equal(compareDays(days, "mood", null), null);
});

test("the import reminder waits a day and needs earlier trades", () => {
  const now = new Date("2026-12-18T06:00:00Z");
  assert.equal(importMessage("en", null, now), null);
  assert.equal(importMessage("en", new Date("2026-12-17T20:00:00Z"), now), null);
  assert.match(importMessage("en", new Date("2026-12-14T20:00:00Z"), now)!.body, /: 3\./);
  assert.equal(checkInMessage("ar").url, "/check-in");
});
