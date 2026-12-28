import { and, eq, inArray, lt, notInArray, sql } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, db, dayNotesTable, expensesTable, settingsTable, tradesTable, tradeTagsTable } from "@workspace/db";
import { exampleBalance, exampleExpenses, exampleMoney, exampleYear } from "./example-trades";

/**
 * The example account: one shared set of invented trades, payments and balances that anyone can look at, signed in or
 * not, and nobody can change. The site asks for it with the "x-example: 1" header
 * (middlewares/requireUser.ts). Sign-in ids start with "user_", so no customer can have this id.
 */
export const EXAMPLE_USER = "example";

const REFRESH_MS = 10 * 60_000;
let filling: Promise<void> | null = null;
let filledAt = 0;

/** Brings the example up to now. Asked for often; does the work every ten minutes at most. */
export function freshExample(): Promise<void> {
  if (Date.now() - filledAt < REFRESH_MS) return Promise.resolve();
  filling ??= fill(new Date()).then(() => { filledAt = Date.now(); }).finally(() => { filling = null; });
  return filling;
}

async function fill(now: Date): Promise<void> {
  const { trades, notes } = exampleYear(now);
  const mine = eq(tradesTable.userId, EXAMPLE_USER);
  const have = new Set((await db.select({ key: tradesTable.sourceKey }).from(tradesTable).where(mine)).map(r => r.key));
  const missing = trades.filter(t => !have.has(t.key));
  const flows = eq(accountFlowsTable.userId, EXAMPLE_USER);
  const paid = new Set((await db.select({ key: accountFlowsTable.key }).from(accountFlowsTable).where(flows)).map(r => r.key));
  const moves = exampleMoney(now).filter(m => !paid.has(m.key));
  // Its accounts are never connected: api-python/traderboard/balance.py knows that these readings are the example's.
  const worth = eq(balanceDaysTable.userId, EXAMPLE_USER), name = (r: { exchange: string; day: string }) => `${r.exchange}:${r.day}`;
  const read = new Map((await db.select({ exchange: balanceDaysTable.exchange, day: balanceDaysTable.day, total: balanceDaysTable.total, readAt: balanceDaysTable.readAt }).from(balanceDaysTable).where(worth)).map(r => [name(r), r]));
  const readings = exampleBalance(now).filter(r => { const had = read.get(name(r)); return !had || +had.readAt !== +r.readAt || Math.abs(had.total - r.total) > 1e-6; });
  // Their days move on with the months, so all of them are written again then.
  const costs = exampleExpenses(now), costOf = eq(expensesTable.userId, EXAMPLE_USER), costKey = (e: { name: string; firstDay: string; amount: number }) => `${e.name}|${e.firstDay}|${e.amount}`;
  const kept = (await db.select().from(expensesTable).where(costOf)).map(costKey).sort().join(), newCosts = kept !== costs.map(costKey).sort().join();
  const tagOf = new Map(missing.map(t => [t.key, t.tag]));
  await db.transaction(async tx => {
    for (let i = 0; i < missing.length; i += 200) {
      // Two servers may fill at the same time: the key is unique, so each trade is stored once.
      const rows = await tx.insert(tradesTable).values(missing.slice(i, i + 200).map(t => ({
        userId: EXAMPLE_USER, sourceKey: t.key, timestamp: t.openedAt, closedAt: t.closedAt, exchange: t.exchange, instrumentType: t.market,
        asset: t.asset, symbol: `${t.asset}USDT`, direction: t.direction, positionSize: t.size, entryPrice: t.entry, exitPrice: t.exit,
        fees: t.fees, realizedPnl: t.gross, leverage: t.leverage, marginUsed: (t.size * t.entry) / t.leverage, isOpen: !t.closedAt,
      }))).onConflictDoNothing().returning({ id: tradesTable.id, key: tradesTable.sourceKey });
      const tags = rows.flatMap(r => { const tag = tagOf.get(r.key!); return tag ? [{ tradeId: r.id, tag }] : []; });
      if (tags.length) await tx.insert(tradeTagsTable).values(tags);
    }
    // Trades that were open and have been replaced, and days that are now more than a year old.
    const open = trades.filter(t => !t.closedAt).map(t => t.key);
    const old = await tx.select({ id: tradesTable.id }).from(tradesTable).where(and(mine, eq(tradesTable.isOpen, true), notInArray(tradesTable.sourceKey, open)));
    const past = new Date(now.getTime() - 370 * 86_400_000);
    old.push(...await tx.select({ id: tradesTable.id }).from(tradesTable).where(and(mine, eq(tradesTable.isOpen, false), lt(tradesTable.timestamp, past))));
    if (old.length) await tx.delete(tradesTable).where(and(mine, inArray(tradesTable.id, old.map(o => o.id))));

    if (moves.length) await tx.insert(accountFlowsTable).values(moves.map(m => ({ ...m, userId: EXAMPLE_USER, exchange: "binance", wallet: "account", kind: m.amount > 0 ? "deposit" : "withdrawal" }))).onConflictDoNothing();
    await tx.delete(accountFlowsTable).where(and(flows, lt(accountFlowsTable.at, past)));

    for (let i = 0; i < readings.length; i += 200) await tx.insert(balanceDaysTable).values(readings.slice(i, i + 200).map(r => ({ ...r, userId: EXAMPLE_USER }))).onConflictDoUpdate({
      target: [balanceDaysTable.userId, balanceDaysTable.exchange, balanceDaysTable.account, balanceDaysTable.day],
      set: { total: sql`excluded.total`, coins: sql`excluded.coins`, readAt: sql`excluded.read_at` },
    });
    await tx.delete(balanceDaysTable).where(and(worth, lt(balanceDaysTable.day, past.toISOString().slice(0, 10))));

    if (notes.length) await tx.insert(dayNotesTable).values(notes.map(n => ({
      userId: EXAMPLE_USER, date: n.date, emotionalState: n.mood, sleepQuality: n.sleep, planFollowed: n.planFollowed,
    }))).onConflictDoNothing();
    if (newCosts) {
      // Two servers may fill at the same time: one waits here and then writes the same list again.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"expenses:" + EXAMPLE_USER}))`);
      await tx.delete(expensesTable).where(costOf);
      await tx.insert(expensesTable).values(costs.map(e => ({ ...e, userId: EXAMPLE_USER })));
    }
    // The getting-started guide is for people with their own trades.
    // A strategy chosen a month ago, so My Strategy has something to show.
    const plan = { strategy: "day", market: "all", rules: { max_loss: 2, max_hold: 12, max_per_day: 5, stop_after_losses: 3, wait_after_loss: 30 }, since: new Date(now.getTime() - 30 * 86_400_000).toISOString() };
    await tx.insert(settingsTable).values({ userId: EXAMPLE_USER, guideHiddenAt: now, reportSeenAt: now, plan }).onConflictDoUpdate({ target: settingsTable.userId, set: { plan } });
  });
}
