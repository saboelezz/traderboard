import test from "node:test";
import assert from "node:assert/strict";
import { exampleAnswer, exampleBalance, exampleDay, exampleMoney, exampleMonth, exampleYear } from "./example-trades.ts";

const NOW = new Date("2026-12-22T15:00:00Z");
const DAY = 86_400_000;

test("a past day is always the same, and tomorrow only adds to it", () => {
  assert.deepEqual(exampleDay("2026-11-03"), exampleDay("2026-11-03"));
  const later = new Set(exampleYear(new Date(NOW.getTime() + DAY)).trades.map(t => t.key));
  const kept = exampleYear(NOW).trades.filter(t => t.closedAt && t.openedAt.getTime() > NOW.getTime() - 360 * DAY);
  assert.ok(kept.every(t => later.has(t.key)));
});

test("whatever the date, there are results, nothing from the future, two open trades and unique keys", () => {
  for (let i = 0; i < 24; i++) {
    const now = new Date(NOW.getTime() + i * 17 * DAY);
    const { trades } = exampleYear(now);
    const closed = trades.filter(t => t.closedAt);
    assert.equal(trades.length - closed.length, 2);
    assert.equal(new Set(trades.map(t => t.key)).size, trades.length);
    assert.ok(trades.every(t => t.openedAt <= now && (!t.closedAt || (t.closedAt <= now && t.closedAt > t.openedAt))));
    assert.ok(closed.length > 350 && closed.length < 1200, String(closed.length));
    assert.ok(closed.filter(t => t.closedAt!.getTime() > now.getTime() - 30 * DAY).length >= 20);
  }
});

test("the habits are really in the trades", () => {
  const closed = exampleYear(NOW).trades.filter(t => t.closedAt);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const net = (t: (typeof closed)[number]) => t.gross! - t.fees;
  const hold = (t: (typeof closed)[number]) => t.closedAt!.getTime() - t.openedAt.getTime();
  assert.ok(avg(closed.filter(t => net(t) < 0).map(hold)) > 2 * avg(closed.filter(t => net(t) > 0).map(hold)));
  const after = { loss: [] as number[], win: [] as number[] };
  closed.forEach((t, i) => {
    const p = closed[i - 1];
    if (p && p.key.slice(0, 18) === t.key.slice(0, 18)) after[net(p) < 0 ? "loss" : "win"].push(t.size * t.entry);
  });
  assert.ok(avg(after.loss) > 1.5 * avg(after.win));
});

test("payments: a past month never changes, nothing is from the future, and every year has something of each kind", () => {
  assert.deepEqual(exampleMonth("2026-11"), exampleMonth("2026-11"));
  for (let i = 0; i < 24; i++) {
    const now = new Date(NOW.getTime() + i * 17 * DAY), moves = exampleMoney(now), later = new Set(exampleMoney(new Date(now.getTime() + DAY)).map(m => m.key));
    assert.equal(new Set(moves.map(m => m.key)).size, moves.length);
    assert.ok(moves.length > 45 && moves.length < 140, String(moves.length));
    assert.ok(moves.every(m => m.at <= now && m.at.getTime() > now.getTime() - 365 * DAY && m.amount !== 0 && Math.sign(m.usd) === Math.sign(m.amount)));
    assert.ok(moves.filter(m => m.at.getTime() > now.getTime() - 360 * DAY).every(m => later.has(m.key)));
    assert.deepEqual([...new Set(moves.map(m => m.via))].sort(), ["card", "crypto", "p2p", "pay"]);
    assert.ok(moves.every(m => !m.info.address || m.info.address.includes("Example")));
    const sum = (way: number) => moves.filter(m => Math.sign(m.amount) === way).reduce((a, m) => a + Math.abs(m.usd), 0);
    assert.ok(sum(1) > 5_000 && sum(-1) > 3_000 && sum(1) < 16_000 && sum(-1) < 16_000, `${sum(1)} ${sum(-1)}`);
  }
});

test("balance: every day of the year is there, never below nothing, and it follows the trades and payments", () => {
  for (let i = 0; i < 24; i++) {
    const now = new Date(NOW.getTime() + i * 71 * DAY), all = exampleBalance(now), { trades } = exampleYear(now);
    for (const exchange of ["binance", "bybit"] as const) {
      const days = all.filter(r => r.exchange === exchange);
      assert.equal(days.length, 366);
      assert.equal(new Set(days.map(r => r.day)).size, 366);
      assert.equal(+days[365].readAt, +now);
      assert.ok(days.every(r => r.readAt <= now && r.readAt.toISOString().startsWith(r.day) && r.total > 500 && r.total < 60_000 && r.coins.every(c => c.amount > 0 && c.usd > 0)), exchange);
    }
    // The coins of the trades that are still open are really there.
    const last = all.filter(r => r.exchange === "binance").at(-1)!;
    for (const t of trades.filter(t => !t.closedAt)) assert.ok(last.coins.find(c => c.coin === t.asset)!.amount >= t.size - 1e-6);
    // Futures: from one end of the year to the other, only results and fees.
    const bybit = all.filter(r => r.exchange === "bybit"), results = trades.filter(t => t.exchange === "bybit" && t.closedAt! > bybit[0].readAt).reduce((a, t) => a + t.gross! - t.fees, 0);
    assert.ok(Math.abs(bybit.at(-1)!.total - bybit[0].total - results) < 0.01);
  }
});

test("balance: a day of the past stays as it was, however much later it is asked", () => {
  // Only the last days can still change: an open trade gives its place to a newer one.
  const before = new Map(exampleBalance(NOW).map(r => [r.exchange + r.day, r.total]));
  for (const later of [1, 9, 200]) for (const r of exampleBalance(new Date(NOW.getTime() + later * DAY + 5 * 3_600_000))) {
    const had = before.get(r.exchange + r.day);
    if (had !== undefined && Date.parse(r.day) < NOW.getTime() - 12 * DAY) assert.ok(Math.abs(had - r.total) < 0.01, `${r.day} ${had} ${r.total}`);
  }
});

test("the example can be read, never written, and opens nothing else", () => {
  assert.equal(exampleAnswer(undefined, "GET", "/data-health"), "no");
  assert.equal(exampleAnswer("1", "GET", "/tba/live"), "yes");
  assert.equal(exampleAnswer("mt", "GET", "/tba/live"), "yes");
  assert.equal(exampleAnswer("mt", "POST", "/tba/live"), "read_only");
  assert.equal(exampleAnswer("both", "GET", "/tba/live"), "yes");
  assert.equal(exampleAnswer("both", "POST", "/tba/live"), "read_only");
  assert.equal(exampleAnswer("both", "GET", "/exchange-links"), "sign_in");
  for (const h of ["2", "toString", "example", "example-both", ["1", "mt"]]) assert.equal(exampleAnswer(h, "GET", "/data-health"), "no");
  for (const m of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) assert.equal(exampleAnswer("1", m, "/data-health"), "read_only");
  for (const p of ["/admin/me", "/diagnostics", "/exchange-links", "/account", "/data-healthx"]) assert.equal(exampleAnswer("1", "GET", p), "sign_in");
});
