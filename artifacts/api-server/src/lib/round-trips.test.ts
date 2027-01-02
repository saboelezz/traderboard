import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRoundTrips } from "./round-trips.ts";

test("a margin short is a trade of its own, also when the fee is taken from the coins bought back", () => {
  const f = (side: "buy" | "sell", hour: number, quantity: number, price: number, feeInCoin = 0) => ({
    key: `m${hour}`, exchange: "binance" as const, market: "margin" as const, symbol: "ADAUSDT", asset: "ADA", positionSide: "",
    executedAt: new Date(Date.UTC(2021, 4, 1, hour)), side, quantity, price, fee: 1, feeInCoin, pnl: null, closes: false, leverage: null,
  });
  const { trades, unmatched } = buildRoundTrips([f("sell", 1, 1000, 2), f("buy", 2, 1001, 1.5, 1), f("buy", 3, 500, 1.5, 0.5), f("sell", 4, 499.5, 2)]);
  assert.equal(unmatched.length, 0);
  assert.deepEqual(trades.map(t => [t.direction, t.isOpen, t.realizedPnl, t.instrumentType]), [["sell", false, 500, "margin"], ["buy", false, 249.75, "margin"]]);
});

test("a few coins left from years ago do not date a real purchase", () => {
  const f = (day: string, quantity: number, side: "buy" | "sell" = "buy") => ({
    key: day, exchange: "binance" as const, market: "spot" as const, symbol: "BTCUSDT", asset: "BTC", positionSide: "",
    executedAt: new Date(day), side, quantity, price: 100, fee: 0, feeInCoin: 0, pnl: null, closes: false, leverage: null,
  });
  const opened = (...fills: ReturnType<typeof f>[]) => buildRoundTrips(fills).trades.map(t => t.timestamp.toISOString().slice(0, 10));
  assert.deepEqual(opened(f("2021-02-03", 0.5), f("2026-08-02", 60), f("2026-08-03", 40)), ["2026-08-02"]);
  assert.deepEqual(opened(f("2021-02-03", 0.5), f("2025-03-25", 30), f("2025-04-25", 30, "sell"), f("2026-08-02", 40)), ["2025-03-25", "2026-08-02"], "trades that ended stay apart");
  assert.deepEqual(opened(f("2021-02-03", 5), f("2026-08-02", 95)), ["2021-02-03"], "a real first purchase still counts");
});

test("several fills of one second that close a position and turn it around keep every profit", () => {
  const t0 = Date.UTC(2022, 1, 18, 16), T = "2022-02-18T16:03:47Z";
  const f = (key: string, at: number | string, side: "buy" | "sell", quantity: number, price: number, pnl: number) => ({
    key, exchange: "binance" as const, market: "futures" as const, symbol: "BTCBUSD", asset: "BTC", positionSide: "",
    executedAt: new Date(at), side, quantity, price, fee: 0, feeInCoin: 0, pnl, closes: false, leverage: null,
  });
  // Short 0.4 at 40,000. Bought 0.7 at 39,000: the 0.6 closed 0.3 and opened 0.3, whatever the file's order.
  for (const order of [[0, 1, 2], [1, 0, 2], [2, 1, 0]]) {
    const turn = [f("a", T, "buy", 0.05, 39_000, 50), f("big", T, "buy", 0.6, 39_000, 300), f("c", T, "buy", 0.05, 39_000, 50)];
    const { trades, unmatched } = buildRoundTrips([f("open", t0, "sell", 0.4, 40_000, 0), ...order.map(i => turn[i]), f("end", t0 + 3_600_000, "sell", 0.3, 39_100, 30)]);
    assert.equal(unmatched.length, 0);
    assert.deepEqual(trades.map(t => [t.direction, Math.round(t.realizedPnl!), Math.round(t.positionSize * 100) / 100]), [["sell", 400, 0.4], ["buy", 30, 0.3]]);
  }
});

test("coins that left without a sale end their trade, apart from what was sold", () => {
  const f = (key: string, side: "buy" | "sell", day: number, quantity: number, price: number, fee = 0) => ({
    key, exchange: "binance" as const, market: "spot" as const, symbol: "ADAUSDT", asset: "ADA", positionSide: "",
    executedAt: new Date(Date.UTC(2026, 0, day)), side, quantity, price, fee, feeInCoin: 0, pnl: null, closes: key.startsWith("left:"), leverage: null,
  });
  const told = (...fills: ReturnType<typeof f>[]) => buildRoundTrips(fills).trades.map(t => [t.key.split(":").slice(5).join(":"), t.isOpen, t.leftTo ?? null, t.positionSize, t.exitPrice, t.realizedPnl, t.fees]);
  const bought = f("a", "buy", 1, 100, 2, 10), sold = f("b", "sell", 2, 40, 3, 4), left = f("left:futures:x", "sell", 5, 60, 1);
  const before = told(bought, sold);
  assert.deepEqual(before, [["a", false, null, 40, 3, 40, 8], ["a:open", true, null, 60, null, null, 6]]);
  // The part that was sold stays exactly as it was, and a later purchase is a trade of its own.
  assert.deepEqual(told(bought, sold, left, f("c", "buy", 9, 5, 1)), [before[0], ["a:left", false, "futures", 60, 1, -60, 6], ["c:open", true, null, 5, null, null, 0]]);
  assert.deepEqual(told(bought, f("left:sent:x", "sell", 5, 100, 3)), [["a:left", false, "sent", 100, 3, 100, 10]]);
});
