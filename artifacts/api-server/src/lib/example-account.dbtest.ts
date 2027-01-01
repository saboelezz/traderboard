import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, dayNotesTable, db, expensesTable, pool, tradeTagsTable, tradesTable } from "@workspace/db";
import { freshExample } from "./example-account";
import { EXAMPLES } from "./example-trades";

const COINS = EXAMPLES["1"], FOREX = EXAMPLES.mt, BOTH = EXAMPLES.both, MINUTE = 60_000;
mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-22T15:00:00Z") });
after(async () => { mock.timers.reset(); await pool.end(); });

const fill = () => Promise.all([COINS, FOREX, BOTH].map(freshExample));
/** All that is stored of an example, as lines that can be laid beside those of another one. */
async function held(user: string) {
  const lines = (rows: object[], ...leave: string[]) => rows.map(r => JSON.stringify(Object.entries(r).filter(([k]) => !["id", "userId", "createdAt", "updatedAt", ...leave].includes(k)))).sort();
  const trades = await db.select().from(tradesTable).where(eq(tradesTable.userId, user));
  return {
    trades: lines(trades), ids: new Map(trades.map(t => [t.sourceKey, t.id])), open: trades.filter(t => t.isOpen).length,
    tags: lines(await db.select({ key: tradesTable.sourceKey, tag: tradeTagsTable.tag }).from(tradeTagsTable).innerJoin(tradesTable, eq(tradeTagsTable.tradeId, tradesTable.id)).where(eq(tradesTable.userId, user))),
    moves: lines(await db.select().from(accountFlowsTable).where(eq(accountFlowsTable.userId, user))),
    worth: lines(await db.select().from(balanceDaysTable).where(eq(balanceDaysTable.userId, user))),
    notes: await db.select().from(dayNotesTable).where(eq(dayNotesTable.userId, user)),
    costs: await db.select().from(expensesTable).where(eq(expensesTable.userId, user)),
  };
}

test("one trader with both holds all that the other two hold, each thing once, whatever the date", async () => {
  for (const day of ["2026-12-22T15:00:00Z", "2027-01-01T00:20:00Z", "2027-03-31T23:50:00Z"]) {
    mock.timers.setTime(Date.parse(day));
    await fill();
    const [coins, forex, both] = await Promise.all([COINS, FOREX, BOTH].map(held));
    for (const what of ["trades", "tags", "moves", "worth"] as const) {
      assert.ok(coins[what].length > 5 && forex[what].length > 5, `${day} ${what}`);
      assert.deepEqual(both[what], [...coins[what], ...forex[what]].sort(), `${day} ${what}`);
    }
    assert.equal(both.open, coins.open + forex.open);
    // A day has one note. Where both wrote one, the one of whoever left the plan is kept.
    const written = [...coins.notes, ...forex.notes];
    assert.deepEqual(both.notes.map(n => n.date).sort(), [...new Set(written.map(n => n.date))].sort());
    for (const n of both.notes) assert.equal(n.planFollowed, written.filter(w => w.date === n.date).every(w => w.planFollowed), n.date);
    // What both pay for is paid once.
    assert.deepEqual(both.costs.map(c => c.name).sort(), [...new Set([...coins.costs, ...forex.costs].map(c => c.name))].sort());
  }
});

test("bringing it up to now again leaves what was there", async () => {
  mock.timers.setTime(Date.parse("2027-04-13T12:00:00Z")); // well inside a month: the costs move on with the months
  await fill();
  const before = await held(BOTH);
  mock.timers.tick(11 * MINUTE);
  await fill();
  const now = await held(BOTH), stayed = [...before.ids].filter(([key]) => now.ids.has(key));
  assert.ok(stayed.length > before.ids.size - 20, `${stayed.length} of ${before.ids.size}`);
  assert.ok(stayed.every(([key, id]) => now.ids.get(key) === id));
  assert.equal(new Set(now.ids.keys()).size, now.trades.length);
  const ids = (rows: { id: number }[]) => rows.map(r => r.id).sort((a, b) => a - b);
  assert.deepEqual(ids(now.costs), ids(before.costs));
});
