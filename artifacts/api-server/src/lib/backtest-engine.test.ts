import { test } from "node:test";
import assert from "node:assert/strict";
import { runBacktest, warmupDays, type BacktestParams } from "./backtest-engine.ts";

const params: BacktestParams = { symbol: "BTCUSDT", strategy: "sma_crossover", fastPeriod: 2, slowPeriod: 5, initialCapital: 10000, days: 30 };
const candles = (closes: number[]) => closes.map((close, i) => ({ time: Date.UTC(2026, 0, 1 + i), close }));

test("a steady fall gives no trades, and nothing to compare", () => {
  const p = { ...params };
  const r = runBacktest(candles(Array.from({ length: 30 + warmupDays(p) }, (_, i) => 200 - i)), p).summary;
  assert.deepEqual([r.entered, r.totalTrades, r.winRate, r.sharpeRatio, r.totalPnl, r.finalEquity, r.days], [false, 0, null, null, 0, 10000, 30]);
  assert.ok(r.buyHoldReturn < 0);
});

test("the strategy can act from the first day, even over 30 days with a 30-day average", () => {
  const p = { ...params, fastPeriod: 10, slowPeriod: 30 };
  const closes = Array.from({ length: 60 }, (_, i) => (i < 31 ? 100 - i * 0.1 : 100 + (i - 30) * 3));
  const r = runBacktest(candles(closes), p);
  assert.equal(r.summary.days, 30);
  assert.equal(r.trades[0].action, "buy");
});

test("profit includes both fees and adds up to the final value", () => {
  const closes = [10, 10, 10, 10, 10, 10, 11, 12, 13, 14, 15, 14, 12, 10, 9, 8, 8, 8];
  const r = runBacktest(candles(closes), params);
  assert.deepEqual(r.trades.map(t => t.action), ["buy", "sell"]);
  const [buy, sell] = r.trades;
  const expected = 10000 * 0.999 * (sell.price / buy.price) * 0.999 - 10000;
  assert.ok(Math.abs(sell.pnl! - expected) < 0.01);
  assert.ok(Math.abs(r.summary.totalPnl - expected) < 0.01);
  assert.ok(Math.abs(r.summary.finalEquity - 10000 - expected) < 0.01);
  assert.equal(r.summary.totalTrades, 1);
  assert.equal(r.summary.stillOpen, false);
});
