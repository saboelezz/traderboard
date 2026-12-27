import { test } from "node:test";
import assert from "node:assert/strict";
import { MEASURES, behind, matches, origins, partOf, tradesLink, type MeasureKey, type SourceSpec, type SourceTrade } from "./source.ts";

const T = (id: number, day: string, symbol: string, gross: number, fees: number, more: Partial<SourceTrade> = {}): SourceTrade => ({
  id, at: `${day}T10:00:00Z`, closedAt: `${day}T12:00:00Z`, day, symbol, coin: symbol.slice(0, 3), market: "futures", exchange: "binance", side: "long",
  gross, fees, net: gross - fees, habit: null, mood: null, planFollowed: null, ...more,
}) as SourceTrade;
const TRADES = [
  T(1, "2026-12-01", "BTCUSDT", 100, 10), T(2, "2026-12-01", "ETHUSDT", -50, 5, { leverage: 5, habit: "late_night" as never, habits: ["late_night", "liquidated"] }),
  T(3, "2026-12-02", "BTCUSDT", 4, 6, { market: "spot", side: "short" }), T(4, "2026-12-09", "1000PEPEUSDT", 20, 1),
];
const spec = (measure: MeasureKey, where?: SourceSpec["where"], to = "2026-12-05"): SourceSpec => ({ name: "x", measure, from: "2026-12-01", to, where });
const value = (s: SourceSpec) => MEASURES[s.measure].of(behind(s, TRADES));

test("each number is worked out from its own trades and dates", () => {
  const all: Partial<Record<MeasureKey, number>> = { net: 33, gross: 54, won: 104, lost: -50, fees: -21, habits: -55, trades: 3, days: 2, avg: 11, avgWin: 52, avgLoss: -50, avgWinNet: 90, avgLossNet: -28.5, avgFee: -7, factor: 2.08, perDay: 1.5, wonTrades: 2, lostTrades: 1, avgGross: 18, lossShare: 50 / 104, netShare: 33 / 104, netDay: 16.5 };
  for (const [k, v] of Object.entries(all)) assert.ok(Math.abs(value(spec(k as MeasureKey))! - v) < 1e-9, `${k}: ${value(spec(k as MeasureKey))}`);
  assert.equal(value(spec("winRate")), 1 / 3); // made 4 but paid 6 in fees: not a win
  assert.equal(value(spec("habits", { side: "short" })), null);
});

test("the last line of every sum is the number itself", () => {
  for (const k of Object.keys(MEASURES) as MeasureKey[]) {
    const ts = behind(spec(k), TRADES), lines = MEASURES[k].lines(ts);
    assert.equal(lines[lines.length - 1].v, MEASURES[k].of(ts), k);
    assert.equal(lines[lines.length - 1].op, "=");
  }
});

test("trades are narrowed the way the pages narrow them", () => {
  const ids = (where: SourceSpec["where"]) => behind(spec("net", where, "2026-12-31"), TRADES).map(t => t.id);
  assert.deepEqual(ids({ q: "btc" }), [1, 3]);
  assert.deepEqual(ids({ q: "pepe" }), [4]);
  assert.deepEqual(ids({ habit: "none" }), [1, 3, 4]);
  assert.deepEqual(ids({ habit: "any" }), [2]);
  assert.deepEqual(ids({ pattern: "liquidated" }), [2]);
  assert.deepEqual(ids({ weekday: 2 }), [1, 2]); // 1 December 2026 is a Tuesday
  assert.deepEqual(ids({ market: "SPOT", side: "short" }), [3]);
  assert.deepEqual(ids({ coin: "BTC", ids: [3, 4] }), [3]);
  assert.deepEqual(ids({ leverage: [3, 5] }), [2]);
  assert.ok(matches(TRADES[0]));
});

test("origins and the way to the Trades page", () => {
  assert.deepEqual(origins(TRADES).map(o => [o.market, o.trades, o.first, o.last]), [["futures", 3, "2026-12-01", "2026-12-09"], ["spot", 1, "2026-12-02", "2026-12-02"]]);
  assert.equal(tradesLink(spec("net", { q: "BTC" }), { side: ["long"] }), "/trades?from=2026-12-01&to=2026-12-05&asset=BTC&side=long");
  assert.equal(tradesLink(spec("net", { habit: "any" })), null);
  assert.equal(tradesLink(spec("net"), { mood: ["calm"] }), null);
});

test("fees are explained by their kinds, once a trade says so", () => {
  const day = "2026-03-02", part = (id: number, fees: number, feeParts: SourceTrade["feeParts"]) => ({ ...T(id, day, "BTCUSDT", 10, fees), feeParts });
  const ts = [part(1, 12, { liquidation: 9, taker: 2, maker: 1, rebate: 0, other: 0 }), part(2, 3, { liquidation: 0, taker: 4, maker: 0, rebate: -1, other: 0 }), part(3, 5, null)];
  const lines = MEASURES.fees.lines(ts);
  assert.deepEqual(lines.map(l => [l.label, l.v === 0 ? 0 : l.v]), [["Taker fees", -6], ["Maker fees", -1], ["Maker rebates", 1], ["Liquidation clearance fees", -9], ["Not split", -5], ["Fees paid", -20]]);
  assert.equal(lines.slice(0, -1).reduce((a, l) => a + l.v!, 0), lines.at(-1)!.v);
  assert.deepEqual(MEASURES.feeLiquidation.only!(ts).map(t => t.id), [1]);
  assert.equal(partOf("feeTaker", ts[1]), -4);
});
