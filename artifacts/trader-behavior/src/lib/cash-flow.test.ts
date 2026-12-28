import { test } from "node:test";
import assert from "node:assert/strict";
import { SPLITS, amountOf, entriesOf, gainOf, partsOf, spansOf, type CashColumn, type CashKey, type Entry } from "./cash-flow.ts";

const D = (day: string, total: number, more: object = {}) => ({ day, total, parts: {}, coins: {}, in: 0, out: 0, futures: 0, price: 0, costs: 0, other: 0, real: true, ...more });
const DAYS = [
  D("2026-11-29", 1000), D("2026-11-30", 1090, { futures: 100, costs: -10 }),
  D("2026-12-01", 1590, { in: 500 }), D("2026-12-02", 1400, { out: 200, price: 10 }),
];

test("a period starts where the one before it ended, and its parts add up to its end", () => {
  const [nov, dec] = spansOf(DAYS, d => d.slice(0, 7));
  assert.deepEqual([nov.start, nov.end, dec.start, dec.end], [1000, 1090, 1090, 1400]);
  for (const m of [nov, dec]) assert.equal(m.start + m.in - m.out + gainOf(m), m.end);
});

test("money of an account that was read for the first time was there before", () => {
  const [m] = spansOf([D("2026-12-01", 100), D("2026-12-02", 400)], () => "");
  assert.deepEqual([m.start, m.end], [400, 400]);
});

const NONE = { joined: null, in: null, out: null, result: null, fee: null, funding: null, forced: null, cost: null, price: null, other: null, high: null, low: null, average: null, toFutures: null, toSpot: null };
const ENTRIES: Entry[] = [
  { day: "2026-11-02", kind: "bank", who: "", coin: "USDT", value: 50 }, { day: "2026-12-01", kind: "p2p", who: "Omar  A", coin: "USDT", value: 300 },
  { day: "2026-12-03", kind: "p2p", who: "omar a", coin: "USDT", value: 200 }, { day: "2026-12-02", kind: "crypto", who: "TX…1", coin: "BTC", value: -200 },
];
const NOV: CashColumn = { ...NONE, month: "2026-11", from: "2026-11-01", to: "2026-11-30", partial: false, known: false, start: null, end: 1000, accounts: [{ id: "binance:spot", start: 0, end: 1000 }], coins: [{ coin: "$", end: 1000, endAmount: 1000 }] };
const DEC: CashColumn = {
  ...NONE, month: "2026-12", from: "2026-12-01", to: "2026-12-31", partial: false, known: true, start: 1000, joined: 0, in: 500, out: 200, result: 90, fee: -8, funding: -2, forced: 0, cost: -5, price: 25, other: 0, end: 1400,
  accounts: [{ id: "binance:spot", start: 1000, end: 1320 }, { id: "binance:futures", start: 0, end: 80 }],
  coins: [{ coin: "$", start: 1000, end: 900 }, { coin: "BTC", end: 500, endAmount: 0.005, price: 25, futures: 80, bought: 475 }],
};
const dec = entriesOf(DEC, ENTRIES), nov = entriesOf(NOV, ENTRIES), sum = (ps: { v: number }[]) => ps.reduce((a, p) => a + p.v, 0);

test("the lines of the cash flow add up to the balance at the end", () => {
  const v = (k: CashKey) => amountOf(DEC, k, dec)!;
  assert.deepEqual([v("net"), v("futures"), v("made"), v("change"), v("bought")], [300, 80, 100, 400, 475]);
  assert.equal(v("start") + v("change"), v("end"));
});

const CLOSED = { won: 160, lost: -60, fees: -10, net: 90, coins: [{ coin: "BTC", won: 160, lost: -20, fees: -7 }, { coin: "ETH", won: 0, lost: -40, fees: -3 }] };
test("closed trades and what the market changed on top of them add up to what trading made", () => {
  const c = { ...DEC, closed: CLOSED }, v = (k: CashKey) => amountOf(c, k, dec)!;
  assert.deepEqual([v("won"), v("lost"), v("fees"), v("pnl")], [160, -60, -10, 90]);
  assert.equal(v("won") + v("lost") + v("fees"), v("pnl"));
  assert.equal(v("pnl") + v("market"), v("made"));
  assert.equal(v("start") + v("net") + v("pnl") + v("market"), v("end"));
});

test("closed trades are known where the balance is not", () => {
  const v = (k: CashKey) => amountOf({ ...NOV, closed: CLOSED }, k, nov);
  assert.deepEqual([v("pnl"), v("both"), v("market"), v("made")], [90, 140, null, null]);
  assert.deepEqual([amountOf(NOV, "pnl", nov), amountOf(NOV, "both", nov), amountOf(DEC, "market", dec)], [null, null, null]);
});

test("before the balance is known only money in and out are", () => {
  const v = (k: CashKey) => amountOf(NOV, k, nov);
  assert.deepEqual([v("in"), v("out"), v("net"), v("made"), v("change"), v("start"), v("end")], [50, 0, 50, null, null, null, 1000]);
  assert.deepEqual([amountOf(NOV, "in", null), amountOf(NOV, "net", null)], [null, null]);
});

test("what a line is made of adds up to the line", () => {
  const c = { ...DEC, closed: CLOSED };
  for (const k of Object.keys(SPLITS) as CashKey[]) for (const by of SPLITS[k]!) {
    // Fees of spot trades belong to no coin.
    const missing = k === "made" && by === "coin" ? -5 : 0;
    assert.equal(sum(partsOf(c, k, by, dec)) + missing, amountOf(c, k, dec), `${k} by ${by}`);
  }
  assert.deepEqual(partsOf(DEC, "in", "who", dec), [{ key: "omar a", name: "Omar  A", v: 500, n: 2 }]);
  assert.deepEqual(partsOf(DEC, "out", "kind", dec), [{ key: "crypto", name: undefined, v: 200, n: 1 }]);
});
