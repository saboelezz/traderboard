import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { eq } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, db, exchangeLinksTable, pool, tradeTagsTable, tradesTable } from "@workspace/db";
import { metatraderFeed } from "../routes/metatrader";
import { readMtReport } from "./metatrader-report";
import { storeTrades } from "./trade-store";
import { lock } from "./secret-box";

const SECRET = "0123456789abcdef0123456789abcdef", T = Date.UTC(2026, 10, 2, 10) / 1000;
let server: Server, code = "";
before(async () => {
  const [link] = await db.insert(exchangeLinksTable).values({ userId: "mt", exchange: "metatrader", market: "futures", apiKey: lock(SECRET), apiSecret: "", keyEnd: "cdef" }).returning();
  code = `TB-${link.id}-${SECRET}`;
  server = express().use(express.json()).use(metatraderFeed).listen(0);
  await new Promise(done => server.once("listening", done));
});
after(async () => { server.close(); await pool.end(); });

const send = async (body: object, as = code) => {
  const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/metatrader/feed`, { method: "POST", headers: { "Content-Type": "application/json", "X-TraderBoard-Code": as }, body: JSON.stringify({ v: 1, mt: 5, login: "777", currency: "USD", offset: 0, balance: 1000, equity: 1000, ...body }) });
  return { status: r.status, body: await r.json() as Record<string, unknown> };
};
const buy = ["42", T, 0, 0, "XAUUSD", 1, 2600, 0, -7, 0, 0, "1"], half = ["42", T + 3600, 1, 1, "XAUUSD", 0.4, 2610, 400, 0, 0, 0, "2"], rest = ["42", T + 7200, 1, 1, "XAUUSD", 0.6, 2620, 1200, 0, 0, 0, "3"];
const trades = () => db.select().from(tradesTable).where(eq(tradesTable.userId, "mt")).orderBy(tradesTable.id);
const link = async () => (await db.select().from(exchangeLinksTable).where(eq(exchangeLinksTable.userId, "mt")))[0];

test("a wrong code is refused and nothing is stored", async () => {
  for (const wrong of ["", "TB-1", code.slice(0, -1) + "0", code.replace(/TB-\d+/, "TB-99999")]) assert.equal((await send({ deals: [buy] }, wrong)).status, 401);
  assert.equal((await send({ deals: "x" })).status, 400);
  assert.equal((await send({ currency: "XXX", deals: [buy] })).status, 422);
  assert.equal((await trades()).length, 0);
});

test("an open trade arrives, is half closed and closed, and what was written on it stays", async () => {
  const first = await send({ deals: [["0", T - 60, 2, 0, "", 0, 0, 1000, 0, 0, 0, "9"], buy], open: [["42", 2605, 500, 0]], equity: 1500, until: T });
  assert.deepEqual([first.status, first.body], [200, { ok: true, since: T, next: 10 }]);
  const [open] = await trades();
  assert.deepEqual([open.isOpen, open.lots, open.fees], [true, 1, 7]);
  await db.update(tradesTable).set({ mood: "calm" }).where(eq(tradesTable.id, open.id));
  await db.insert(tradeTagsTable).values({ tradeId: open.id, tag: "patience" });
  const told = (await link()).history!["mt:777"]!;
  assert.deepEqual([told.equity, told.balance, Object.values(told.open)], [1500, 1000, [[2605, 500]]]);

  await send({ deals: [buy, half], open: [["42", 2605, 300, 0]], until: T + 3600 });
  assert.deepEqual((await trades()).map(t => [t.isOpen, t.lots]).sort(), [[false, 0.4], [true, 0.6]]);
  const last = await send({ deals: [buy, half, rest], open: [], until: T + 7200, balance: 2593, equity: 2593 });
  assert.equal(last.body.next, 60);
  const all = await trades();
  assert.deepEqual(all.map(t => [t.isOpen, t.lots, t.realizedPnl, t.fees, t.mood]), [[false, 1, 1600, 7, "calm"]]);
  assert.deepEqual((await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, all[0].id))).map(t => t.tag), ["patience"]);

  await send({ deals: [buy, half, rest], open: [], until: T + 7200 }); // the same again changes nothing
  assert.equal((await trades()).length, 1);
  assert.deepEqual((await db.select().from(accountFlowsTable).where(eq(accountFlowsTable.userId, "mt"))).map(f => [f.kind, f.usd]), [["deposit", 1000]]);
  const [day, ...others] = await db.select().from(balanceDaysTable).where(eq(balanceDaysTable.userId, "mt"));
  assert.deepEqual([others.length, day.account, day.total], [0, "777", 2593]);
});

const REPORT = (open: boolean) => `<html><body><div>Trade History Report</div><table><tr><th>Account: 777 (USD, Demo, Hedge)</th></tr>
<tr><th>${open ? "Open Positions" : "Positions"}</th></tr>
${open ? "<tr><td>Time</td><td>Position</td><td>Symbol</td><td>Type</td><td>Volume</td><td>Price</td><td>S / L</td><td>T / P</td><td>Market Price</td><td>Swap</td><td>Profit</td></tr><tr><td>2026.11.02 10:00:00</td><td>42</td><td>XAUUSD</td><td>buy</td><td>1</td><td>2600</td><td></td><td></td><td>2605</td><td>0</td><td>500</td></tr>"
    : "<tr><td>Time</td><td>Position</td><td>Symbol</td><td>Type</td><td>Volume</td><td>Price</td><td>S / L</td><td>T / P</td><td>Time</td><td>Price</td><td>Commission</td><td>Swap</td><td>Profit</td></tr><tr><td>2026.11.02 10:00:00</td><td>42</td><td>XAUUSD</td><td>buy</td><td>1</td><td>2600</td><td></td><td></td><td>2026.11.02 12:00:00</td><td>2616</td><td>-7</td><td>0</td><td>1600</td></tr>"}
</table></body></html>`;

test("a report of the same position adds nothing, and an older one does not open it again", async () => {
  const store = (user: string, open: boolean) => storeTrades(user, { fills: [], trades: readMtReport(REPORT(open), "UTC").trades }, true);
  assert.equal((await store("mt", true)).duplicates, 1);
  await store("mt", false);
  assert.deepEqual((await trades()).map(t => [t.isOpen, t.lots]), [[false, 1]]);
  // Two reports, without a connection: the second closes the trade the first left open.
  await store("reports", true);
  await store("reports", false);
  assert.deepEqual((await db.select().from(tradesTable).where(eq(tradesTable.userId, "reports"))).map(t => [t.isOpen, t.realizedPnl]), [[false, 1600]]);
});
