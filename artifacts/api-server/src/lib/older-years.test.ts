import { test } from "node:test";
import assert from "node:assert/strict";
import { OPENED, nextYear, paused, retry, traded, type File } from "./older-years.ts";

const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const newest = Date.parse("2026-09-25T00:00:00Z");

test("every year is asked for, back to the day the market opened, also past empty ones", () => {
  const files: File[] = [];
  for (let y; (y = nextYear(files, newest, OPENED.usdm)); ) files.push({ ...y, state: "done", trades: 0 });
  assert.equal(files.length, 8);
  assert.equal(day(files.at(-1)!.from), "2019-09-01");
  files.slice(1).forEach((f, i) => assert.equal(f.to, files[i].from - 1, "no gap and no overlap"));
});

test("a key without this market is not asked again", () => {
  assert.equal(nextYear([{ to: 0 }], newest, OPENED.coinm), null);
});

test("a refused file waits for the next month, three times at most", () => {
  const f: File = { from: 1, to: 2, state: "refused", at: "2026-12-23T17:00:00Z", tries: 1 };
  const dec = Date.parse("2026-12-31T23:00:00Z"), jan = Date.parse("2027-01-01T00:01:00Z");
  assert.equal(paused([f], dec), true);
  assert.equal(retry([f], dec), undefined);
  assert.equal(paused([f], jan), false);
  assert.equal(retry([f], jan), f);
  assert.equal(retry([{ ...f, tries: 3 }], jan), undefined);
});

test("a file of trades is only spent on a year the ledger has trades in", () => {
  const f = (state: File["state"], trades?: number): File => ({ from: 1, to: 2, state, trades });
  const ledger = [f("done", 5), f("done", 0), f("refused"), f("asked")];
  assert.deepEqual([0, 1, 2, 3, 4].map(i => traded(ledger, i)), [true, false, true, "unread", "unread"]);
});
