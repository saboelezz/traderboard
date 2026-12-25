import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyRates, convertRows, CURRENCIES } from "./fx-rates.ts";
import { publishedRates } from "./more-prices.ts";
import { readFileSync } from "node:fs";

test("pegged riyal needs no prices", async () => {
  const r = await dailyRates("SAR", "2026-01-01", "2026-01-03");
  assert.deepEqual(r, { "2026-01-01": 3.75, "2026-01-02": 3.75, "2026-01-03": 3.75 });
});

test("bitcoin: dollars per coin turned into coins per dollar, gaps take the day before", async () => {
  const fake = async () => new Map([["2025-12-31", 100_000], ["2026-01-02", 50_000]]);
  const r = await dailyRates("BTC", "2026-01-01", "2026-01-03", fake);
  assert.equal(r["2026-01-01"], 1 / 100_000);
  assert.equal(r["2026-01-02"], 1 / 50_000);
  assert.equal(r["2026-01-03"], 1 / 50_000);
});

test("finished trades convert at their closing day's rate, open ones at their opening day's", async () => {
  const rows = [
    { isOpen: false, timestamp: new Date("2026-01-01T10:00:00Z"), closedAt: new Date("2026-01-02T10:00:00Z"), realizedPnl: 10, fees: 1, entryPrice: 100, exitPrice: 110, marginUsed: null, strikePrice: null },
    { isOpen: true, timestamp: new Date("2026-01-01T10:00:00Z"), closedAt: null, realizedPnl: null, fees: 1, entryPrice: 100, exitPrice: null, marginUsed: null, strikePrice: null },
  ];
  await convertRows(rows, "SAR", { "2026-01-01": 3, "2026-01-02": 4 });
  assert.equal(rows[0].realizedPnl, 40);
  assert.equal(rows[0].fees, 4);
  assert.equal(rows[0].entryPrice, 400);
  assert.equal(rows[1].fees, 3);
});

test("money no exchange trades has the central banks' rates", async () => {
  const reply = (async () => new Response(JSON.stringify([{ date: "2026-01-02", base: "USD", quote: "KWD", rate: 0.31 }]))) as unknown as typeof fetch;
  assert.deepEqual([...await publishedRates("KWD", "2026-01-02", "2026-01-02", reply)], [["2026-01-02", 0.31]]);
  const r = await dailyRates("KWD", "2026-01-02", "2026-01-03", async () => new Map([["2026-01-02", 0.31]]));
  assert.deepEqual(r, { "2026-01-02": 0.31, "2026-01-03": 0.31 });
});

test("the site offers what this server can convert, with the same decimals", () => {
  const site = readFileSync(new URL("../../../trader-behavior/src/lib/currencies.ts", import.meta.url), "utf8");
  const there = [...site.matchAll(/code: "([A-Z]{3})".*dec: (\d)/g)].map(m => `${m[1]} ${m[2]}`).sort();
  assert.deepEqual(CURRENCIES.map(c => `${c.code} ${c.decimals}`).sort(), there);
});
