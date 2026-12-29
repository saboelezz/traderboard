import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { and, eq } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, db, pool, tradesTable } from "@workspace/db";
import importRouter from "../routes/import";
import { mtReport, type MtBook } from "./example-forex";

let server: Server;
before(async () => {
  server = express().use(express.json({ limit: "5mb" })).use((_req, res, next) => { res.locals.userId = "report"; next(); }).use(importRouter).listen(0);
  await new Promise(done => server.once("listening", done));
});
after(async () => { server.close(); await pool.end(); });

const HOUR = 3_600_000, DAY = 24 * HOUR, monday = Date.parse("2026-11-02T00:00:00Z");
const row = { symbol: "EURUSD", type: "buy", lots: 0.1, entry: 1.1, exit: 1.11, commission: -0.7, swap: 0, profit: 100, digits: 5, tag: null } as const;
const book: MtBook = {
  paid: [{ ticket: 1, at: monday + 8 * HOUR, amount: 1000 }, { ticket: 2, at: monday + 3 * DAY + 9 * HOUR, amount: -200 }], at: monday + 4 * DAY + 20 * HOUR,
  rows: [{ ...row, ticket: 11, openedAt: monday + 10 * HOUR, closedAt: monday + 12 * HOUR }, { ...row, ticket: 12, openedAt: monday + 4 * DAY + 10 * HOUR, closedAt: null, commission: 0, profit: 25 }],
};
const send = async (dryRun: boolean, given = book) => {
  const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/trades/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csvData: mtReport(given), exchange: "metatrader", instrumentType: "futures", dryRun }) });
  return await r.json() as { imported: number; metatrader: object };
};
const days = () => db.select().from(balanceDaysTable).where(eq(balanceDaysTable.userId, "report")).orderBy(balanceDaysTable.day);
const flows = () => db.select().from(accountFlowsTable).where(eq(accountFlowsTable.userId, "report")).orderBy(accountFlowsTable.at);

test("a report brings its trades, deposits, withdrawals and the balance of every day, once", async () => {
  const look = await send(true);
  assert.deepEqual([look.imported, look.metatrader], [2, { version: 5, account: "10000002", currency: "USD", deposits: 1, withdrawals: 1, balance: true }]);
  assert.deepEqual([(await days()).length, (await flows()).length], [0, 0]); // looking saves nothing
  await send(false);
  await send(false);
  assert.deepEqual((await flows()).map(m => [m.kind, m.usd]), [["deposit", 1000], ["withdrawal", -200]]);
  const all = await days();
  assert.deepEqual(all.map(d => [d.day, d.total]), [["2026-11-01", 0], ["2026-11-02", 1099.3], ["2026-11-03", 1099.3], ["2026-11-04", 1099.3], ["2026-11-05", 899.3], ["2026-11-06", 924.3]]);
  assert.equal(all.at(-1)!.coins[0].usd, 899.3); // the open trade is the difference to the total
  const [still] = await db.select().from(tradesTable).where(and(eq(tradesTable.userId, "report"), eq(tradesTable.isOpen, true)));
  assert.deepEqual([all.at(-1)!.open, all[0].open], [{ [still.sourceKey!]: [1.11, 25] }, null]); // and its price and result so far are kept
  assert.equal((await db.select().from(tradesTable).where(eq(tradesTable.userId, "report"))).length, 2);
});

test("a day read later than the report was saved keeps what it has, and a newer report adds its days", async () => {
  const day = and(eq(balanceDaysTable.userId, "report"), eq(balanceDaysTable.day, "2026-11-06"));
  await db.update(balanceDaysTable).set({ total: 5, readAt: new Date(monday + 4 * DAY + 23 * HOUR) }).where(day);
  await send(false);
  assert.equal((await days()).at(-1)!.total, 5);
  await send(false, { ...book, at: monday + 7 * DAY + 12 * HOUR });
  const all = await days();
  assert.deepEqual([all.length, all.at(-1)!.day, all.at(-1)!.total], [9, "2026-11-09", 924.3]);
});
