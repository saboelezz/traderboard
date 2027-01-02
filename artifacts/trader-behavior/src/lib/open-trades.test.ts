import assert from "node:assert/strict";
import test from "node:test";
import { openIn, soFar, type OpenTrade } from "./open-trades.ts";

const t = (id: number, openedAt: string, symbol: string, more: Partial<OpenTrade> = {}) => ({ id, openedAt, symbol, exchange: "binance", market: "futures", side: "long", result: null, ...more }) as OpenTrade;
const OPEN = [t(1, "2026-12-01T12:00:00", "BTCUSDT", { result: 10 }), t(2, "2026-12-31T23:30:00", "WBTCUSDT"), t(3, "2027-01-01T00:10:00", "1000PEPEUSDT", { side: "short", market: "spot", result: -4 })];
const ids = (from: string, to: string, f = {}) => openIn(OPEN, { from, to }, { q: "", exchange: "", market: "", side: "", ...f }).map(r => r.id);

test("a card has the open trades of its dates, narrowed like its finished ones", () => {
  assert.deepEqual([ids("2026-12-01", "2026-12-31"), ids("2027-01-01", "2027-01-31")], [[1, 2], [3]]);
  const all = ["2026-01-01", "2027-12-31"] as const;
  assert.deepEqual([ids(...all, { q: "btc" }), ids(...all, { q: "PEPE" }), ids(...all, { side: "short" }), ids(...all, { market: "Spot" }), ids(...all, { exchange: "okx" })], [[1], [3], [3], [3], []]);
});

test("their result so far adds up what is known, and is not zero when nothing is", () => {
  assert.deepEqual([soFar(OPEN), soFar([OPEN[1]]), soFar([])], [6, null, null]);
});
