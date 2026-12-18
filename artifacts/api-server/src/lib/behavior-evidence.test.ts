import { test } from "node:test";
import assert from "node:assert/strict";
import { analyseBehavior, reportProgress, type EvidenceTrade, type MeasureId } from "./behavior-evidence.ts";

// Simulated traders with a known bias: the engine must find it, and must stay quiet without one.
function simulate(opts: { seed: number; days?: number; loserHoldFactor?: number; sizeAfterLoss?: number; drift?: number; closeTimes?: boolean }): EvidenceTrade[] {
  const { seed, days = 80, loserHoldFactor = 1, sizeAfterLoss = 1, drift = 0, closeTimes = true } = opts;
  let a = seed;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const trades: EvidenceTrade[] = [];
  for (let d = 0; d < days; d++) {
    let clock = Date.UTC(2026, 0, 1 + d, 8);
    let prevLoss = false;
    for (let i = 0; i < 4; i++) {
      const pnl = (rand() - 0.5) * 100 + drift;
      const hold = (10 + rand() * 60) * 60_000 * (pnl < 0 ? loserHoldFactor : 1);
      const size = 1000 * (0.7 + rand() * 0.6) * (prevLoss ? sizeAfterLoss : 1);
      trades.push({
        openedAt: new Date(clock),
        closedAt: closeTimes ? new Date(clock + hold) : null,
        notional: size, grossPnl: pnl, fees: 0,
      });
      clock += hold + (5 + rand() * 60) * 60_000;
      prevLoss = pnl < 0;
    }
  }
  return trades;
}

const get = (r: ReturnType<typeof analyseBehavior>, id: MeasureId) => r.measures.find(m => m.id === id)!;

test("finds a trader who holds losers longer", () => {
  const r = analyseBehavior(simulate({ seed: 1, loserHoldFactor: 2.5 }));
  assert.equal(get(r, "loss_holding").status, "detected");
  assert.equal(get(r, "size_after_loss").status === "detected", false);
  assert.equal(r.profile, "holds_losers");
});

test("holding losers is not mistaken for raising risk", () => {
  let wrong = 0;
  for (let seed = 300; seed < 400; seed++) {
    const r = analyseBehavior(simulate({ seed, loserHoldFactor: 2.5 }));
    if (r.measures.some(m => m.domain === "risk_after_loss" && m.status === "detected")) wrong++;
  }
  console.log(`${wrong} of 100 loss-holders wrongly flagged for raising risk`);
  assert.ok(wrong <= 5);
});

test("finds a trader who raises size after losses", () => {
  const r = analyseBehavior(simulate({ seed: 2, sizeAfterLoss: 1.8 }));
  assert.equal(get(r, "size_after_loss").status, "detected");
  assert.notEqual(get(r, "loss_holding").status, "detected");
  assert.equal(r.profile, "raises_risk_after_losses");
  // A clear finding must move the score, even when the other risk measure is vague.
  assert.ok(r.score!.points < 75, `score was ${r.score!.points}`);
});

test("labels cutting losers quickly as the opposite, with full points", () => {
  const m = get(analyseBehavior(simulate({ seed: 3, loserHoldFactor: 0.4 })), "loss_holding");
  assert.equal(m.status, "opposite");
  assert.equal(m.points, 100);
});

test("rarely accuses traders who have no bias", () => {
  let falseAlarms = 0;
  for (let seed = 100; seed < 200; seed++) {
    if (analyseBehavior(simulate({ seed })).measures.some(m => m.status === "detected")) falseAlarms++;
  }
  console.log(`${falseAlarms} of 100 unbiased traders flagged`);
  // One-sided alarms should be near 2.5%; allow for simulation noise.
  assert.ok(falseAlarms <= 8, `${falseAlarms} of 100 unbiased traders were flagged`);
});

test("profit does not change the behaviour score", () => {
  const base = simulate({ seed: 4, loserHoldFactor: 1.5 });
  const richer = base.map(t => ({ ...t, grossPnl: t.grossPnl > 0 ? t.grossPnl * 10 : t.grossPnl }));
  const a = analyseBehavior(base), b = analyseBehavior(richer);
  assert.ok(b.result.net > a.result.net);
  assert.equal(get(a, "loss_holding").points, get(b, "loss_holding").points);
  assert.equal(get(a, "size_after_loss").points, get(b, "size_after_loss").points);
});

test("refuses to judge without close times or enough trades", () => {
  const noTimes = analyseBehavior(simulate({ seed: 5, closeTimes: false }));
  assert.equal(noTimes.score, null);
  assert.equal(noTimes.profile, "not_enough_data");
  assert.equal(noTimes.tradesWithoutCloseTime, 320);
  assert.equal(analyseBehavior(simulate({ seed: 6, days: 4 })).score, null);
  assert.equal(analyseBehavior([]).profile, "not_enough_data");
});

test("separates profit from luck", () => {
  assert.equal(analyseBehavior(simulate({ seed: 7, drift: 20 })).result.verdict, "profit_beyond_luck");
  assert.equal(analyseBehavior(simulate({ seed: 8 })).result.verdict, "not_distinguishable_from_luck");
});

test("reports when fees erase a gross profit", () => {
  const trades = simulate({ seed: 9, drift: 5 });
  const gross = trades.reduce((s, t) => s + t.grossPnl, 0);
  assert.ok(gross > 0);
  const r = analyseBehavior(trades.map(t => ({ ...t, fees: (gross * 1.1) / trades.length })));
  assert.equal(r.result.feesErasedProfit, true);
});

test("same trades always give the same report, quickly", () => {
  const trades = simulate({ seed: 10, days: 1000 });
  const start = Date.now();
  const first = analyseBehavior(trades);
  const ms = Date.now() - start;
  assert.deepEqual(analyseBehavior(trades), first);
  console.log(`4,000 trades analysed in ${ms} ms`);
});

test("the getting-started guide says ready exactly when the report has its first comparison", () => {
  const trade = (i: number, win: boolean, days: number): EvidenceTrade => {
    const openedAt = new Date(Date.UTC(2026, 10, 1 + (i % days), 8, i));
    return { openedAt, closedAt: new Date(openedAt.getTime() + 60_000 * (1 + i)), grossPnl: win ? 5 : -5, fees: 1, notional: 100 };
  };
  const book = (wins: number, losses: number, days: number) =>
    Array.from({ length: wins + losses }, (_, i) => trade(i, i < wins, days));
  const cases: [EvidenceTrade[], boolean][] = [
    [book(20, 20, 10), true], [book(19, 40, 10), false], [book(40, 19, 10), false], [book(30, 30, 9), false], [[], false],
    [book(20, 20, 10).map((t, i) => (i ? t : { ...t, closedAt: null })), false],
  ];
  for (const [trades, ready] of cases) {
    assert.equal(reportProgress(trades, d => d.toISOString().slice(0, 10)).ready, ready);
    const holding = analyseBehavior(trades).measures.find(m => m.id === "loss_holding")!;
    assert.equal(holding.status !== "insufficient_data", ready);
  }
});
