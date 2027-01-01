import { test } from "node:test";
import assert from "node:assert/strict";
import { FeedBody, readFeed, serverZone } from "./metatrader-feed.ts";
import { mtKey } from "./metatrader-report.ts";

const T = Date.UTC(2026, 10, 2, 10) / 1000, NOW = Date.UTC(2026, 11, 28, 12);
const BUY = 0, SELL = 1, BALANCE = 2, CREDIT = 3, IN = 0, OUT = 1, INOUT = 2;
let ticket = 100;
const deal = (position: number, hour: number, type: number, entry: number, lots: number, price: number, profit = 0, commission = 0, swap = 0, symbol = "EURUSD.m") =>
  [String(position), T + hour * 3600, type, entry, symbol, lots, price, profit, commission, swap, 0, String(ticket++)];
const feed = (deals: unknown[], more: object = {}) =>
  readFeed(FeedBody.parse({ v: 1, mt: 5, login: "5551234", currency: "USD", offset: 0, balance: 1000, equity: 1000, deals, ...more }), NOW);
const near = (a: number | null | undefined, b: number) => assert.ok(Math.abs(a! - b) < 1e-9, `${a} is not ${b}`);

test("a closed position is one trade, with the key a report gives it", () => {
  const { trades: [t, ...others] } = feed([deal(7, 0, BUY, IN, 0.5, 1.08, 0, -2), deal(7, 5, SELL, OUT, 0.5, 1.09, 500, -2, -1)]);
  assert.equal(others.length, 0);
  assert.equal(t.key, mtKey("5551234", "7"));
  assert.deepEqual([t.symbol, t.asset, t.direction, t.isOpen, t.lots, t.entryPrice, t.exitPrice, t.fees, t.realizedPnl], ["EURUSD", "EUR", "buy", false, 0.5, 1.08, 1.09, 4, 499]);
  assert.equal(t.timestamp.toISOString(), "2026-11-02T10:00:00.000Z");
  near(t.positionSize, 50_000);
});

test("half closed: one closed trade and one still open, and the opening cost is shared between them", () => {
  const r = feed([deal(8, 0, SELL, IN, 1, 1.10, 0, -4), deal(8, 1, SELL, IN, 1, 1.12, 0, -4), deal(8, 2, BUY, OUT, 0.5, 1.10, 50, -1)], { open: [["8", 1.10, 150, -3]] });
  const [done, open] = r.trades;
  assert.deepEqual([done.isOpen, done.lots, open.isOpen, open.lots, open.exitPrice, open.realizedPnl], [false, 0.5, true, 1.5, null, null]);
  near(done.entryPrice, 1.11); near(open.entryPrice, 1.11);
  near(done.fees, 3); near(open.fees, 6);
  assert.equal(open.key, done.key + ":open");
  assert.deepEqual(r.open, { [open.key]: [1.10, 147] });
});

test("a position turned the other way ends one trade and begins another", () => {
  const { trades } = feed([deal(9, 0, BUY, IN, 1, 1.10), deal(9, 1, SELL, INOUT, 3, 1.11, 1000), deal(9, 2, BUY, OUT, 2, 1.10, 2000)]);
  assert.deepEqual(trades.map(t => [t.direction, t.lots, t.entryPrice, t.exitPrice, t.realizedPnl]), [["buy", 1, 1.10, 1.11, 1000], ["sell", 2, 1.11, 1.10, 2000]]);
  assert.equal(trades[1].key, trades[0].key + ".1");
});

test("a position whose opening is gone is left out, and a deal sent twice counts once", () => {
  const twice = deal(11, 0, BUY, IN, 1, 1.10), r = feed([deal(10, 0, SELL, OUT, 1, 1.10, 5), twice, twice], { open: [["11", 1.1, 0, 0]] });
  assert.deepEqual([r.missing, r.trades.length, r.trades[0].lots], [1, 1, 1]);
});

test("money in, money out and a bonus", () => {
  const { flows, trades } = feed([deal(0, 0, BALANCE, IN, 0, 0, 5000, 0, 0, ""), deal(0, 1, BALANCE, IN, 0, 0, -200, 0, 0, ""), deal(0, 2, CREDIT, IN, 0, 0, 50, 0, 0, "")]);
  assert.equal(trades.length, 0);
  assert.deepEqual(flows.map(f => [f.kind, f.wallet, f.amount]), [["deposit", "account", 5000], ["withdrawal", "account", -200], ["other", "metatrader", 50]]);
});

test("the size of a market we don't know comes from MetaTrader itself", () => {
  const { trades: [t] } = feed([deal(12, 0, BUY, IN, 2, 5000, 0, 0, 0, "US500.cash")], { per: { "US500.cash": 10 } });
  near(t.positionSize, 20);
});

test("server time: the usual broker zone with its summer time, or a fixed difference", () => {
  assert.equal(serverZone(2 * 3600, NOW), "Europe/Athens");
  assert.equal(serverZone(undefined, NOW), "Europe/Athens");
  assert.equal(serverZone(3 * 3600 - 4, NOW), 180);
  const { trades: [t] } = feed([deal(13, 0, BUY, IN, 1, 1.1)], { offset: 2 * 3600 });
  assert.equal(t.timestamp.toISOString(), "2026-11-02T08:00:00.000Z");
});
