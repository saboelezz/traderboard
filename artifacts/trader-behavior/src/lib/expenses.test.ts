import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, draftsFrom, readDay, readRepeats, toSave, wrongIn } from "./expenses.ts";
import { zip } from "./report-files.ts";
import { cellsOf, readSheet } from "./sheet.ts";

const TODAY = "2026-12-27";
const sheet = (rows: string[][]) => ({ rows, shift: 0 });

test("a list of subscriptions with headings of its own", () => {
  const read = draftsFrom(sheet([["My costs 2026"], ["Service", "Type", "Price (USD)", "Billing", "Start date", "End date", "Comment"], ["Charts", "Software", "$14.95", "Monthly", "2026-01-05", "", ""],
    ["Course", "", "1,200.00", "one-time", "13/02/2026", "", "paid in two parts"], ["Data feed", "", "-29", "per month", "5/3/2026", "20 Aug 2026", ""], ["", "", "", "", "", "", ""], ["Total", "", "1244", "", "", "", ""]]))!;
  assert.deepEqual([read.drafts.length, read.unsure, read.dayFirst], [3, false, true]);
  assert.deepEqual(read.drafts.map(d => [d.name, d.category, d.amount, d.repeats, d.from, d.until]), [["Charts", "subscriptions", "14.95", "monthly", "2026-01-05", ""],
    ["Course", "education", "1,200.00", "once", "2026-02-13", ""], ["Data feed", "data", "29", "monthly", "2026-03-05", "2026-08-20"]]);
  assert.ok(read.drafts.every(d => !wrongIn(d, TODAY).length));
  assert.equal(toSave(read.drafts[1]).amount, 1200);
});

test("dates that can be read two ways are asked about, and nothing is guessed silently", () => {
  const rows = [["Name", "Amount", "Date"], ["A", "5", "5/6/2026"]];
  assert.deepEqual([draftsFrom(sheet(rows))!.unsure, draftsFrom(sheet(rows))!.drafts[0].from, draftsFrom(sheet(rows), false)!.drafts[0].from], [true, "2026-06-05", "2026-05-06"]);
  const other = draftsFrom(sheet([["Name", "Amount", "Repeats", "Date"], ["A", "5 SAR", "every 2 weeks", "soon"], ["B", "€5", "", "2026-02-30"]]))!.drafts;
  assert.deepEqual(other.map(d => wrongIn(d, TODAY)), [["amount", "repeats", "from"], ["amount", "from"]]);
});

test("the page's own headings are read back, the last day too", () => {
  const d = draftsFrom({ rows: [["Name", "Category", "Amount", "Repeats", "First paid on", "Last day"], ["Charts", "Subscriptions", "24.5", "Every month", "2026-01-31", "2026-06-30"]], shift: 0 })!.drafts[0];
  assert.deepEqual([d.from, d.until, d.repeats], ["2026-01-31", "2026-06-30", "monthly"]);
});

test("without headings, and what is no list of expenses", () => {
  assert.deepEqual(draftsFrom(sheet([["Charts", "2026-01-05", "14.95", "monthly"]]))!.drafts[0], { name: "Charts", category: "subscriptions", amount: "14.95", repeats: "monthly", from: "2026-01-05", until: "", note: "" });
  assert.equal(draftsFrom(sheet([["hello"], ["world"]])), null);
  assert.equal(draftsFrom(sheet([])), null);
});

test("days, repeats and the line that is typed", () => {
  assert.deepEqual(["46027", "2026/1/5", "Jan 5, 2026", "5-Jan-26", "31/02/2026", "tomorrow"].map(t => readDay(t)), ["2026-01-05", "2026-01-05", "2026-01-05", "2026-01-05", "", ""]);
  assert.equal(readDay("44565", true, 1462), "2026-01-05");
  assert.deepEqual(["Annual", "per year", "every 3 months", "weekly", "every 2 months", "bi-weekly", ""].map(readRepeats), ["yearly", "yearly", "quarterly", "weekly", "", "", "once"]);
  assert.deepEqual(wrongIn(blank(TODAY), TODAY), ["name", "amount"]);
  assert.deepEqual(wrongIn({ ...blank(TODAY), name: "A", amount: "5", until: "2026-01-01" }, TODAY), ["until"]);
});

test("a CSV file as it is, and an Excel file from its parts", async () => {
  assert.deepEqual(cellsOf('\ufeffName;Amount\r\n"Charts; ""pro""";14,95\r\n\r\n'), [["Name", "Amount"], ['Charts; "pro"', "14,95"]]);
  const c = (at: string, v: string, kind = "") => `<c r="${at}"${kind && ` t="${kind}"`}>${v}</c>`;
  const book = await zip([
    ["xl/workbook.xml", '<workbook xmlns:r="x"><sheets><sheet name="Costs" sheetId="4" r:id="rId7"/></sheets></workbook>'],
    ["xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId7" Type="worksheet" Target="worksheets/costs.xml"/></Relationships>'],
    ["xl/sharedStrings.xml", "<sst><si><t>Name</t></si><si><t>Amount</t></si><si><t>Date</t></si><si><r><t>Charts </t></r><r><t>&amp; more</t></r></si></sst>"],
    ["xl/worksheets/costs.xml", `<worksheet><sheetData><row r="1">${c("A1", "<v>0</v>", "s")}${c("B1", "<v>1</v>", "s")}${c("D1", "<v>2</v>", "s")}</row><row r="2"/><row r="3">${c("A3", "<v>3</v>", "s")}<c r="B3" s="4"/>${c("C3", "<is><t>x</t></is>", "inlineStr")}${c("D3", "<v>46027</v>")}</row></sheetData></worksheet>`],
  ]);
  assert.deepEqual(await readSheet(new Blob([book as BlobPart])), { rows: [["Name", "Amount", "", "Date"], ["Charts & more", "", "x", "46027"]], shift: 0 });
  assert.equal(await readSheet(new Blob([new Uint8Array([0x50, 0x4b, 1, 2, 3])])), null);
  assert.equal(await readSheet(new Blob([new Uint8Array([0xd0, 0xcf, 0, 0])])), null);
});
