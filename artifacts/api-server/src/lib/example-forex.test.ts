import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forexDay, forexYear } from "./example-forex.ts";
import { isMtReport, readMtReport } from "./metatrader-report.ts";

const DAY = 86_400_000, NOW = new Date("2026-12-28T15:00:00Z");

test("a MetaTrader year: a past day never changes, nothing is from the future, two trades are open", () => {
  const later = new Set(forexYear(new Date(NOW.getTime() + DAY)).trades.map(t => t.key));
  for (const t of forexYear(NOW).trades) if (t.closedAt && t.timestamp.getTime() > NOW.getTime() - 360 * DAY) assert.ok(later.has(t.key));
  for (let i = 0; i < 12; i++) {
    const now = new Date(NOW.getTime() + i * 31 * DAY + i * 3_600_000), { trades } = forexYear(now), closed = trades.filter(t => t.closedAt);
    assert.equal(trades.length - closed.length, 2);
    assert.equal(new Set(trades.map(t => t.key)).size, trades.length);
    assert.ok(closed.length > 350 && closed.length < 1200, String(closed.length));
    for (const t of trades) assert.ok((t.closedAt ?? t.timestamp) <= now);
  }
});

test("its trades look like those of a real report: lots, no weekend, amounts of the same size in every market", () => {
  for (const t of forexYear(NOW).trades) {
    assert.equal(t.exchange, "metatrader");
    assert.ok(t.lots! >= 0.01);
    assert.ok(![0, 6].includes(t.timestamp.getUTCDay()));
    const amount = t.positionSize * t.entryPrice;
    assert.ok(amount > 12_000 && amount < 70_000, `${t.symbol} ${amount}`);
    if (t.closedAt) assert.ok(Math.abs((t.exitPrice! - t.entryPrice) * (t.direction === "buy" ? 1 : -1) * t.positionSize - t.realizedPnl!) < 2, `${t.symbol} ${t.realizedPnl}`);
  }
  assert.deepEqual(forexDay("2026-12-26"), { rows: [], note: null });
});

test("the sample report customers can try is read in full", () => {
  const text = readFileSync(new URL("../../../trader-behavior/public/samples/metatrader-5-report.html", import.meta.url), "utf8");
  assert.ok(isMtReport(text));
  const r = readMtReport(text, "Europe/Athens");
  assert.deepEqual([r.version, r.currency, r.issues, r.skipped], [5, "USD", [], 0]);
  assert.ok(r.trades.length > 20);
});

test("the habits are there: losers held longer, bigger trades after a loss", () => {
  const closed = forexYear(NOW).trades.filter(t => t.closedAt).sort((a, b) => +a.timestamp - +b.timestamp);
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length, net = (t: (typeof closed)[number]) => t.realizedPnl! - t.fees;
  const held = (won: boolean) => mean(closed.filter(t => net(t) > 0 === won).map(t => +t.closedAt! - +t.timestamp));
  assert.ok(held(false) > held(true) * 2);
  const size = (lost: boolean) => mean(closed.flatMap((t, i) => (i && t.timestamp.getUTCDate() === closed[i - 1].timestamp.getUTCDate() && net(closed[i - 1]) < 0 === lost ? [t.positionSize * t.entryPrice] : [])));
  assert.ok(size(true) > size(false) * 1.5);
});
