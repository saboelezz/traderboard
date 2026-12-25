import { test } from "node:test";
import assert from "node:assert/strict";
import { placed, threeOf } from "./currencies.ts";

/** The choice is read once, when the page opens, so each one gets a fresh copy of the file. */
let copy = 0;
async function written(kept: Record<string, string>) {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => kept[k] ?? null } });
  const c: typeof import("./currency.ts") = await import(`./currency.ts?copy=${++copy}`);
  // Without the invisible marks that carry the exact amount.
  const seen = (s: string) => s.replace(/[\u200b\u200c\u2063\u2064]/g, "").replace(/\u00a0/g, " ");
  return { c, all: [c.amt(12345.678), c.amt(1234.5), c.amt(12.3), c.signedAmt(-12345.678), c.amtShort(-12345.678), c.amtSum(478912)].map(seen), scale: [c.scaleAmt(-12345.678), c.scaleSum(478912)].map(seen) };
}

test("amounts are written the way the customer chose", async () => {
  assert.deepEqual((await written({})).all, ["$ 12K", "$ 1.2K", "$ 12", "($ 12K)", "($ 12K)", "$ 478.9K"]);
  assert.deepEqual((await written({ tb_numbers: "full" })).all, ["$ 12,346", "$ 1,235", "$ 12", "($ 12,346)", "($ 12,346)", "$ 478,912"]);
  assert.deepEqual((await written({ tb_numbers: "cents" })).all, ["$ 12,345.68", "$ 1,234.50", "$ 12.30", "($ 12,345.68)", "($ 12,345.68)", "$ 478,912.00"]);
});

test("a small cell never cuts an amount off", async () => {
  const cell = async (s: string, n: number, room: number) => (await written({ tb_numbers: s })).c.cellAmt(n, room).replace(/\u00a0/g, " ");
  assert.deepEqual([await cell("cents", 384.58, 8), await cell("cents", -53384.58, 8), await cell("cents", 123660.23, 8), await cell("full", -1235, 8), await cell("short", 53384, 8)], ["$ 384.58", "$ 53,385", "$ 124K", "$ 1,235", "$ 53K"]);
});

test("the scale beside a chart stays short, and the old cents switch still counts", async () => {
  for (const s of ["short", "full", "cents"]) assert.deepEqual((await written({ tb_numbers: s })).scale, ["$ 12K", "$ 478.9K"]);
  assert.equal((await written({ tb_cents: "on" })).c.numberStyle(), "cents");
  assert.equal((await written({ tb_cents: "on", tb_numbers: "short" })).c.numberStyle(), "short");
  assert.equal((await written({ tb_numbers: "nonsense" })).c.numberStyle(), "short");
});

test("each currency is written with its own sign and decimals", async () => {
  const money = async (code: string, style = "short") => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: `a=1; tb_cur=${code}`, addEventListener() {} } });
    try { return (await written({ tb_numbers: style })).all.slice(0, 4); } finally { Reflect.deleteProperty(globalThis, "document"); }
  };
  assert.deepEqual(await money("KWD"), ["KD 12K", "KD 1.2K", "KD 12", "(KD 12K)"]);
  assert.deepEqual(await money("KWD", "cents"), ["KD 12,345.678", "KD 1,234.500", "KD 12.300", "(KD 12,345.678)"]);
  assert.deepEqual(await money("JPY", "cents"), ["¥ 12,346", "¥ 1,235", "¥ 12", "(¥ 12,346)"]);
  assert.deepEqual(await money("BTC"), ["₿ 12,345.678000", "₿ 1,234.500000", "₿ 12.300000", "(₿ 12,345.678000)"]);
  assert.equal((await money("ZZZ"))[0], "$ 12K");
});

test("three main currencies, whatever was kept", () => {
  assert.deepEqual(threeOf(null), ["USD", "SAR", "TRY"]);
  assert.deepEqual(threeOf("KWD,ZZZ,KWD"), ["KWD", "USD", "SAR"]);
  assert.deepEqual(threeOf("EUR,GBP,JPY,CHF"), ["EUR", "GBP", "JPY"]);
  assert.deepEqual(placed(["USD", "SAR", "TRY"], 1, "KWD"), ["USD", "KWD", "TRY"]);
  assert.deepEqual(placed(["USD", "SAR", "TRY"], 0, "TRY"), ["TRY", "SAR", "USD"], "one that has a place changes places");
});
