import { csvCell, toCsv, toPage, toPaste, toText, type Doc, type DocTable } from "./report-files.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { keysFor } from "./explore.ts";
import { COLS, MOST_ACROSS, OTHERS, acrossOf, daysBefore, factsOf, ordered, readView, rowsOf, viewOf, type ReportTrade } from "./report.ts";

let id = 0;
const t = (day: string, coin: string, net: number, more: Partial<ReportTrade> = {}): ReportTrade => ({
  id: ++id, at: `${day}T10:00:00.000Z`, closedAt: `${day}T10:30:00.000Z`, day, symbol: `${coin}USDT`, coin, market: "futures", exchange: "binance", side: "long",
  gross: net + 1, fees: 1, net, habit: null, mood: null, planFollowed: null, entry: 1, exit: 2, size: 3, ...more,
});
const trades = [t("2026-01-05", "BTC", 10), t("2026-01-20", "BTC", -5, { side: "short", habit: "late_night" }), t("2026-02-03", "ETH", 7), t("2026-02-04", "ETH", -9, { habit: "chasing", planFollowed: false })];
const keys = keysFor("month");

test("rows add up to the whole, and what opens under a row adds up to the row", () => {
  const rows = rowsOf(trades, "coin", ["trades", "gross", "fees", "net"], keys);
  assert.deepEqual(rows.map(r => [r.key, ...r.values]), [["BTC", 2, 7, -2, 5], ["ETH", 2, 0, -2, -2]]);
  assert.equal(rows.reduce((a, r) => a + r.values[3]!, 0), COLS.net.of(trades));
  assert.deepEqual(rowsOf(rows[0].trades, "side", ["net"], keys).map(r => [r.key, r.values[0]]), [["long", 10], ["short", -5]]);
});

test("the running total grows from the first day whatever the order, and only over time", () => {
  const rows = ordered(rowsOf(trades, "time", ["net", "running"], keys), { col: -1, up: false }, k => k, true);
  assert.deepEqual(rows.map(r => [r.key, ...r.values]), [["2026-02-01", -2, 3], ["2026-01-01", 5, 5]]);
  assert.deepEqual(rowsOf(trades, "coin", ["running"], keys).map(r => r.values[0]), [null, null]);
});

test("rows sort by any column, and those without a number stay last", () => {
  const rows = rowsOf(trades, "coin", ["net", "onPlan"], keys), by = (col: number, up: boolean) => ordered(rows, { col, up }, k => k, false).map(r => r.key);
  assert.deepEqual([by(0, true), by(0, false), by(-1, false), by(1, true), by(1, false)], [["ETH", "BTC"], ["BTC", "ETH"], ["ETH", "BTC"], ["ETH", "BTC"], ["ETH", "BTC"]]);
});

test("too many groups across the top end in one for the others, and lose no trade", () => {
  const many = Array.from({ length: 12 }, (_, i) => Array.from({ length: 12 - i }, () => t("2026-03-01", `C${i}`, 1))).flat();
  const { heads, of } = acrossOf(many, "coin", keys);
  assert.deepEqual([heads.length, heads[0], heads.at(-1)], [MOST_ACROSS + 1, "C0", OTHERS]);
  assert.ok(many.every(x => heads.includes(of(x))));
  const days = Array.from({ length: 12 }, (_, i) => t(`2026-${String(i + 1).padStart(2, "0")}-01`, "A", 1)), time = acrossOf(days, "time", keys);
  assert.deepEqual([time.heads[0], time.heads.at(-1), time.of(days[0]), time.of(days[11])], [OTHERS, "2026-12-01", OTHERS, "2026-12-01"]);
});

test("a view survives an address, and nonsense does not", () => {
  const v = { ...viewOf("own"), picks: { coin: ["BTC"] }, own: { rows: "coin" as const, then: "time" as const, across: "side" as const, cols: ["net" as const] } };
  assert.deepEqual(readView(JSON.stringify(v)), v);
  assert.deepEqual([readView(null), readView("{"), readView('{"kind":"x"}'), readView("7")], [null, null, null, null]);
  assert.deepEqual(readView('{"kind":"coins","picks":{"coin":[1],"x":["y"]},"own":{"rows":"no"},"shown":"?"}'), viewOf("coins"));
});

test("a running month is held against the same days of the month before, other days against as many before", () => {
  assert.deepEqual(daysBefore({ from: "2026-12-01", to: "2026-12-24" }, { from: "2026-11-01", to: "2026-11-30" }, "2026-12-24"), { from: "2026-11-01", to: "2026-11-24" });
  assert.deepEqual(daysBefore({ from: "2026-11-01", to: "2026-11-30" }, { from: "2026-10-01", to: "2026-10-31" }, "2026-12-24"), { from: "2026-10-01", to: "2026-10-31" });
  assert.deepEqual(daysBefore({ from: "2026-03-01", to: "2026-03-31" }, { from: "2026-02-01", to: "2026-02-28" }, "2026-03-31"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(daysBefore({ from: "2026-12-10", to: "2026-12-12" }, null, "2026-12-24"), { from: "2026-12-07", to: "2026-12-09" });
});

test("the words say only what the trades show", () => {
  const f = factsOf(trades, [t("2025-12-01", "BTC", 4)]);
  assert.deepEqual([f.net, f.before, f.best?.key, f.bestDay?.day, f.calm?.net, f.habit?.key, f.fees], [3, 4, "BTC", "2026-01-05", 17, "chasing", 4]);
  const bad = factsOf([t("2026-01-05", "BTC", -10)], []);
  assert.deepEqual([bad.best, bad.bestDay, bad.calm, bad.habit, bad.before], [null, null, null, null, null]);
});

test("a file with hidden amounts gives no amount and no size away", () => {
  const table: DocTable = {
    title: "Every trade", cols: [{ name: "Coin", unit: "text" }, { name: "Size", unit: "size" }, { name: "Entry", unit: "price" }, { name: "Net", unit: "money" }],
    rows: [{ cells: ["BTC", 4321, 80_000, -9876] }],
  };
  const doc = (hide: boolean): Doc => ({
    title: "Report", period: "May", made: "", file: "x", lang: "en", dir: "ltr", currency: "USD", dec: 0, hide, scope: [], figures: [{ name: "Net", unit: "money", v: -9876, before: 4321 }], words: [],
    chart: { title: "Net", unit: "money", points: [{ name: "May 1", short: "May 1", v: -9876 }] }, tables: [table], missing: [], foot: "", logo: "",
  });
  for (const make of [(d: Doc) => toCsv(d, table), toPage, toText, (d: Doc) => toPaste(d).html + toPaste(d).text]) assert.ok(!/9,?876|4,?321/.test(make(doc(true))), make.toString());
  assert.match(toCsv(doc(false), table), /BTC,4321,80000,-9876/);
  assert.match(toPage(doc(false)), /9,876/);
});

test("text that looks like a formula stays text in a spreadsheet", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("a,b"), '"a,b"');
});
