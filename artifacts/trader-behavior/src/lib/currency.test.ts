import { test } from "node:test";
import assert from "node:assert/strict";
import { placed, threeOf } from "./currencies.ts";

/** The choice is read once, when the page opens, so each one gets a fresh copy of the file. */
let copy = 0;
async function written(kept: Record<string, string>) {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => kept[k] ?? null } });
  const c: typeof import("./currency.ts") = await import(`./currency.ts?copy=${++copy}`);
  // Without the invisible marks that carry the exact amount.
  const seen = (s: string) => s.replace(/[\u200b\u200c\u2060\u2063\u2064]/g, "").replace(/\u00a0/g, " ");
  return { c, all: [c.amt(12345.678), c.amt(1234.5), c.amt(12.3), c.signedAmt(-12345.678), c.amtShort(-12345.678), c.amtSum(478912)].map(seen), scale: [c.scaleAmt(-12345.678), c.scaleSum(478912)].map(seen) };
}

test("amounts are written the way the customer chose", async () => {
  assert.deepEqual((await written({})).all, ["$ 12K", "$ 1.2K", "$ 12", "−$ 12K", "−$ 12K", "$ 478.9K"]);
  assert.deepEqual((await written({ tb_numbers: "full" })).all, ["$ 12,346", "$ 1,235", "$ 12", "−$ 12,346", "−$ 12,346", "$ 478,912"]);
  assert.deepEqual((await written({ tb_numbers: "cents" })).all, ["$ 12,345.68", "$ 1,234.50", "$ 12.30", "−$ 12,345.68", "−$ 12,345.68", "$ 478,912.00"]);
});

test("a loss has a minus, in Arabic inside the fence, and what rounds to nothing has none", async () => {
  const { c } = await written({});
  assert.deepEqual([c.signedAmt(-0.2), c.scaleAmt(0), c.withMinus(-0.004, "0%"), c.withMinus(-0.12, "12%"), c.withMinus(0.12, "12%")], ["$\u00a00", "$\u00a00", "0%", "−12%", "12%"]);
  assert.equal(c.lostAmt(-21), "\u2064$\u00a021", "the words around it say it already");
  c.fenceAmounts(true);
  assert.equal(c.signedAmt(-21), "\u2066−\u2060$\u00a021\u2069", "no line ends between the minus and the sign");
  const { c: hidden } = await written({ tb_hide_amounts: "on" });
  assert.deepEqual([hidden.signedAmt(-21), hidden.signedAmt(21), hidden.dayAmt(-21, 5)], ["−\u2060$\u00a0•••", "$\u00a0•••", "−\u2060•••"], "hidden, a loss is still not told by its colour alone");
});

test("a small cell never cuts an amount off", async () => {
  const cell = async (s: string, n: number, room: number) => (await written({ tb_numbers: s })).c.cellAmt(n, room).replace(/\u2060/g, "").replace(/\u00a0/g, " ");
  assert.deepEqual([await cell("cents", 384.58, 8), await cell("cents", -53384.58, 8), await cell("cents", 123660.23, 8), await cell("full", -1235, 8), await cell("short", 53384, 8)], ["$ 384.58", "−$ 53K", "$ 124K", "−$ 1,235", "$ 53K"]);
});

test("a day of the year shows its amount alone, short enough for its box", async () => {
  const day = async (s: string, ns: number[], more = {}) => { const { c } = await written({ tb_numbers: s, ...more }); return ns.map(n => c.dayAmt(n, 5)); };
  assert.deepEqual(await day("short", [-18.4, 1234.5, -53384, 0]), ["−18", "1.2K", "−53K", "0"]);
  assert.deepEqual(await day("full", [-1234.5, 53384]), ["−1.2K", "53K"]);
  assert.deepEqual(await day("cents", [-18.4, 384.58, 1234.5]), ["−18", "385", "1,235"]);
  Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "tb_cur=BTC", addEventListener() {} } });
  try { assert.deepEqual(await day("short", [-0.0012345, 0.000284, 0.0000436, 0.0000004]), ["−0.0012", "0.00028", "0.00004", "0"]); } finally { Reflect.deleteProperty(globalThis, "document"); }
});

test("a column that adds up is written in full up to a million", async () => {
  const whole = async (s: string) => { const { c } = await written({ tb_numbers: s }); return [345.6, 16873.2, 2345678].map(n => c.amtWhole(n).replace(/[\u200b\u200c\u2063]/g, "").replace(/\u00a0/g, " ")); };
  assert.deepEqual(await whole("short"), ["$ 346", "$ 16,873", "$ 2.35M"]);
  assert.deepEqual(await whole("cents"), ["$ 345.60", "$ 16,873.20", "$ 2,345,678.00"]);
});

test("the scale beside a chart stays short, and the old cents switch still counts", async () => {
  for (const s of ["short", "full", "cents"]) assert.deepEqual((await written({ tb_numbers: s })).scale, ["−$ 12K", "$ 478.9K"]);
  assert.equal((await written({ tb_cents: "on" })).c.numberStyle(), "cents");
  assert.equal((await written({ tb_cents: "on", tb_numbers: "short" })).c.numberStyle(), "short");
  assert.equal((await written({ tb_numbers: "nonsense" })).c.numberStyle(), "short");
});

test("each currency is written with its own sign and decimals", async () => {
  const money = async (code: string, style = "short") => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: `a=1; tb_cur=${code}`, addEventListener() {} } });
    try { return (await written({ tb_numbers: style })).all.slice(0, 4); } finally { Reflect.deleteProperty(globalThis, "document"); }
  };
  assert.deepEqual(await money("KWD"), ["KD 12K", "KD 1.2K", "KD 12", "−KD 12K"]);
  assert.deepEqual(await money("KWD", "cents"), ["KD 12,345.678", "KD 1,234.500", "KD 12.300", "−KD 12,345.678"]);
  assert.deepEqual(await money("JPY", "cents"), ["¥ 12,346", "¥ 1,235", "¥ 12", "−¥ 12,346"]);
  assert.deepEqual(await money("BTC"), ["₿ 12,345.678000", "₿ 1,234.500000", "₿ 12.300000", "−₿ 12,345.678000"]);
  assert.equal((await money("ZZZ"))[0], "$ 12K");
});

test("three main currencies, whatever was kept", () => {
  assert.deepEqual(threeOf(null), ["USD", "SAR", "TRY"]);
  assert.deepEqual(threeOf("KWD,ZZZ,KWD"), ["KWD", "USD", "SAR"]);
  assert.deepEqual(threeOf("EUR,GBP,JPY,CHF"), ["EUR", "GBP", "JPY"]);
  assert.deepEqual(placed(["USD", "SAR", "TRY"], 1, "KWD"), ["USD", "KWD", "TRY"]);
  assert.deepEqual(placed(["USD", "SAR", "TRY"], 0, "TRY"), ["TRY", "SAR", "USD"], "one that has a place changes places");
});
