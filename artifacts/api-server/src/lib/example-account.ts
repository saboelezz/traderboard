import { and, eq, inArray, lt, notInArray, sql } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, db, dayNotesTable, expensesTable, settingsTable, tradesTable, tradeTagsTable } from "@workspace/db";
import { forexExpenses, forexYear, type MtReading } from "./example-forex";
import type { Flow } from "./trade-flows";
import { EXAMPLES, exampleBalance, exampleExpenses, exampleMoney, exampleYear, type ExampleExpense, type ExampleMove, type ExampleNote, type ExampleReading } from "./example-trades";

/**
 * The example accounts: shared sets of invented trades, payments and balances that anyone can look at, signed in or
 * not, and nobody can change. The site asks for one with the "x-example" header, "1", "mt" or "both"
 * (middlewares/requireUser.ts). Sign-in ids start with "user_", so no customer can have these ids.
 */

const REFRESH_MS = 10 * 60_000;
const filling = new Map<string, Promise<void>>(), filledAt = new Map<string, number>();

/** Brings an example up to now. Asked for often; does the work every ten minutes at most. */
export function freshExample(user: string): Promise<void> {
  if (Date.now() - (filledAt.get(user) ?? 0) < REFRESH_MS) return Promise.resolve();
  let work = filling.get(user);
  if (!work) filling.set(user, work = fill(user, new Date()).then(() => { filledAt.set(user, Date.now()); }).finally(() => filling.delete(user)));
  return work;
}

interface Example {
  trades: (Omit<typeof tradesTable.$inferInsert, "userId" | "sourceKey"> & { key: string; tag: string | null })[];
  notes: ExampleNote[]; moves: (ExampleMove | Flow)[]; costs: ExampleExpense[];
  readings: MtReading[];
}
/** Coins on two exchanges, with payments and a balance. */
function coins(now: Date): Example {
  const { trades, notes } = exampleYear(now);
  return {
    trades: trades.map(({ openedAt, market, size, entry, exit, gross, ...t }) => ({
      ...t, timestamp: openedAt, instrumentType: market, symbol: `${t.asset}USDT`, positionSize: size, entryPrice: entry, exitPrice: exit,
      realizedPnl: gross, marginUsed: (size * entry) / t.leverage, isOpen: !t.closedAt,
    })),
    notes, moves: exampleMoney(now), readings: exampleBalance(now), costs: exampleExpenses(now),
  };
}
/** Currencies, gold and an index from a MetaTrader report, with its deposits and its balance. */
const forex = (now: Date): Example => ({ ...forexYear(now), costs: forexExpenses(now) });
/** One trader with all of that. A day has one note: where both wrote one, the one of whoever left the plan. What both pay for is paid once. */
function both(now: Date): Example {
  const a = coins(now), b = forex(now), notes = new Map<string, ExampleNote>();
  for (const n of [...a.notes, ...b.notes]) if (!notes.has(n.date) || !n.planFollowed) notes.set(n.date, n);
  return {
    trades: [...a.trades, ...b.trades], notes: [...notes.values()], moves: [...a.moves, ...b.moves], readings: [...a.readings, ...b.readings],
    costs: [...a.costs, ...b.costs.filter(c => !a.costs.some(x => x.name === c.name))],
  };
}
const MAKERS: Record<string, (now: Date) => Example> = { [EXAMPLES["1"]]: coins, [EXAMPLES.mt]: forex, [EXAMPLES.both]: both };

async function fill(user: string, now: Date): Promise<void> {
  const { trades, notes, ...all } = MAKERS[user](now);
  const mine = eq(tradesTable.userId, user);
  const have = new Set((await db.select({ key: tradesTable.sourceKey }).from(tradesTable).where(mine)).map(r => r.key));
  const missing = trades.filter(t => !have.has(t.key));
  const flows = eq(accountFlowsTable.userId, user);
  const paid = new Set((await db.select({ key: accountFlowsTable.key }).from(accountFlowsTable).where(flows)).map(r => r.key));
  const moves = all.moves.filter(m => !paid.has(m.key));
  // Its accounts are never connected: api-python/traderboard/balance.py knows that these readings are the example's.
  const worth = eq(balanceDaysTable.userId, user), name = (r: { exchange: string; day: string }) => `${r.exchange}:${r.day}`;
  const read = new Map((await db.select({ exchange: balanceDaysTable.exchange, day: balanceDaysTable.day, total: balanceDaysTable.total, readAt: balanceDaysTable.readAt }).from(balanceDaysTable).where(worth)).map(r => [name(r), r]));
  const readings = all.readings.filter(r => { const had = read.get(name(r)); return !had || +had.readAt !== +r.readAt || Math.abs(had.total - r.total) > 1e-6; });
  // Their days move on with the months, so all of them are written again then.
  const { costs } = all, costOf = eq(expensesTable.userId, user), costKey = (e: { name: string; firstDay: string; amount: number }) => `${e.name}|${e.firstDay}|${e.amount}`;
  const kept = (await db.select().from(expensesTable).where(costOf)).map(costKey).sort().join(), newCosts = kept !== costs.map(costKey).sort().join();
  const tagOf = new Map(missing.map(t => [t.key, t.tag]));
  await db.transaction(async tx => {
    for (let i = 0; i < missing.length; i += 200) {
      // Two servers may fill at the same time: the key is unique, so each trade is stored once.
      const rows = await tx.insert(tradesTable).values(missing.slice(i, i + 200).map(({ key, tag: _tag, ...t }) => ({ ...t, userId: user, sourceKey: key }))).onConflictDoNothing().returning({ id: tradesTable.id, key: tradesTable.sourceKey });
      const tags = rows.flatMap(r => { const tag = tagOf.get(r.key!); return tag ? [{ tradeId: r.id, tag }] : []; });
      if (tags.length) await tx.insert(tradeTagsTable).values(tags);
    }
    // Trades that were open and have closed, those now more than a year old, and all of an earlier version of the example.
    const old = await tx.select({ id: tradesTable.id }).from(tradesTable).where(and(mine, notInArray(tradesTable.sourceKey, trades.map(t => t.key))));
    const past = new Date(now.getTime() - 370 * 86_400_000);
    if (old.length) await tx.delete(tradesTable).where(and(mine, inArray(tradesTable.id, old.map(o => o.id))));

    if (moves.length) await tx.insert(accountFlowsTable).values(moves.map(m => ({ exchange: "binance", wallet: "account", kind: m.amount > 0 ? "deposit" : "withdrawal", ...m, userId: user }))).onConflictDoNothing();
    await tx.delete(accountFlowsTable).where(and(flows, lt(accountFlowsTable.at, past)));

    for (let i = 0; i < readings.length; i += 200) await tx.insert(balanceDaysTable).values(readings.slice(i, i + 200).map(r => ({ ...r, userId: user }))).onConflictDoUpdate({
      target: [balanceDaysTable.userId, balanceDaysTable.exchange, balanceDaysTable.account, balanceDaysTable.day],
      set: { total: sql`excluded.total`, coins: sql`excluded.coins`, readAt: sql`excluded.read_at`, open: sql`excluded.open` },
    });
    await tx.delete(balanceDaysTable).where(and(worth, lt(balanceDaysTable.day, past.toISOString().slice(0, 10))));

    await tx.delete(dayNotesTable).where(and(eq(dayNotesTable.userId, user), notInArray(dayNotesTable.date, notes.map(n => n.date))));
    await tx.insert(dayNotesTable).values(notes.map(n => ({
      userId: user, date: n.date, emotionalState: n.mood, sleepQuality: n.sleep, planFollowed: n.planFollowed,
    }))).onConflictDoUpdate({ target: [dayNotesTable.userId, dayNotesTable.date], set: { emotionalState: sql`excluded.emotional_state`, sleepQuality: sql`excluded.sleep_quality`, planFollowed: sql`excluded.plan_followed` },
      setWhere: sql`(${dayNotesTable.emotionalState}, ${dayNotesTable.sleepQuality}, ${dayNotesTable.planFollowed}) is distinct from (excluded.emotional_state, excluded.sleep_quality, excluded.plan_followed)` });
    if (newCosts) {
      // Two servers may fill at the same time: one waits here and then writes the same list again.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"expenses:" + user}))`);
      await tx.delete(expensesTable).where(costOf);
      await tx.insert(expensesTable).values(costs.map(e => ({ ...e, userId: user })));
    }
    // The getting-started guide is for people with their own trades.
    // A strategy chosen a month ago, so My Strategy has something to show.
    const plan = { strategy: "day", market: "all", rules: { max_loss: 2, max_hold: 12, max_per_day: 5, stop_after_losses: 3, wait_after_loss: 30 }, since: new Date(now.getTime() - 30 * 86_400_000).toISOString() };
    await tx.insert(settingsTable).values({ userId: user, guideHiddenAt: now, reportSeenAt: now, plan }).onConflictDoUpdate({ target: settingsTable.userId, set: { plan } });
  });
}
