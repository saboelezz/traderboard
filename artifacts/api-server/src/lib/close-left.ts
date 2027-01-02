import { and, between, desc, eq, gt, isNull, like, sql } from "drizzle-orm";
import { accountFlowsTable, balanceDaysTable, db, exchangeLinksTable, tradeFillsTable, tradesTable } from "@workspace/db";
import { buildRoundTrips, leftTo, type Fill } from "./round-trips";
import { goneOf, leavingOf, leftFill, waysOut } from "./left-coins";
import { olderLeft } from "./exchange-older";
import { storeTrades } from "./trade-store";

const DAY = 86_400_000;
/** Coins on their way between two wallets are in neither for a moment, and money moves are read once an hour. So they must be missing this long. */
export const MISSING_MS = 70 * 60_000;
const missing = new Map<string, number>();
type Trade = typeof tradesTable.$inferSelect;

/** Ends the spot trades of coins that left an exchange, where it is known how. Done after each reading of the balance. */
export async function closeLeft(userId: string, exchange: string, now = Date.now()): Promise<number> {
  const open = await db.select().from(tradesTable).where(and(
    eq(tradesTable.userId, userId), eq(tradesTable.exchange, exchange), eq(tradesTable.instrumentType, "spot"), eq(tradesTable.isOpen, true),
    isNull(tradesTable.leftTo), like(tradesTable.sourceKey, "fill:%"),
  ));
  if (!open.length) return 0;
  // While older records are still being read, the sale itself could be missing. Some of Binance's files wait for next month; those don't count.
  const links = await db.select().from(exchangeLinksTable).where(and(eq(exchangeLinksTable.userId, userId), eq(exchangeLinksTable.exchange, exchange)));
  if (links.some(l => { const left = olderLeft(l); return left && !("waitsUntil" in left); })) return 0;
  const readings = await db.selectDistinctOn([balanceDaysTable.account]).from(balanceDaysTable)
    .where(and(eq(balanceDaysTable.userId, userId), eq(balanceDaysTable.exchange, exchange), gt(balanceDaysTable.readAt, new Date(now - 7 * DAY))))
    .orderBy(balanceDaysTable.account, desc(balanceDaysTable.day), desc(balanceDaysTable.id));
  const away = goneOf(open.map(t => ({ key: t.sourceKey!, coin: t.asset.toUpperCase(), size: t.positionSize, openedAt: +t.timestamp })),
    readings.map(r => ({ account: r.account, readAt: +r.readAt, total: r.total, coins: r.coins, unpriced: (r.unpriced ?? []).map(String) })));
  for (const t of open) {
    const id = `${userId}|${t.sourceKey}`;
    if (!away.some(a => a.key === t.sourceKey)) missing.delete(id); else if (!missing.has(id)) missing.set(id, now);
  }
  const gone = away.filter(t => now - missing.get(`${userId}|${t.key}`)! >= MISSING_MS);
  const fills: Fill[] = [];
  for (const coin of new Set(gone.map(t => t.coin))) {
    const flows = await db.select().from(accountFlowsTable).where(and(eq(accountFlowsTable.userId, userId), eq(accountFlowsTable.exchange, exchange), sql`upper(${accountFlowsTable.coin}) = ${coin}`));
    const orders = await db.select().from(tradeFillsTable).where(and(
      eq(tradeFillsTable.userId, userId), eq(tradeFillsTable.exchange, exchange), eq(tradeFillsTable.market, "spot"), sql`upper(${tradeFillsTable.asset}) = ${coin}`,
    )).orderBy(tradeFillsTable.executedAt, tradeFillsTable.id) as Fill[];
    // Bought with one currency and sold for another: a sale that no purchase of its own pair explains.
    const sales = buildRoundTrips(orders).unmatched.filter(u => u.fill.side === "sell" && !leftTo(u.fill.key));
    const before = orders.filter(f => leftTo(f.key)).map(f => ({ at: +f.executedAt, quantity: f.quantity }));
    for (const l of leavingOf(gone.filter(t => t.coin === coin), waysOut(flows, sales), before)) fills.push(leftFill(open.find(t => t.sourceKey === l.key)!, l));
  }
  if (fills.length) await storeTrades(userId, { fills, trades: [] }, true);
  return fills.length;
}

/** What the customer says about such a trade: it ended then, at that price, or they still have the coins. Gives the trade's number now. */
export async function answerLeft(t: Trade, said: { to: "sold" | "sent"; at: number; price: number } | { to: "mine" }): Promise<number> {
  const base = t.sourceKey!.replace(/:(open|left)$/, ""), again = [{ exchange: t.exchange, market: "spot", symbol: t.symbol }];
  const drop = t.isOpen ? [] : (await db.select({ key: tradeFillsTable.key }).from(tradeFillsTable).where(and(
    eq(tradeFillsTable.userId, t.userId!), eq(tradeFillsTable.exchange, t.exchange), eq(tradeFillsTable.symbol, t.symbol), eq(tradeFillsTable.market, "spot"),
    like(tradeFillsTable.key, "left:%"), between(tradeFillsTable.executedAt, t.timestamp, t.closedAt!),
  ))).map(f => f.key);
  await storeTrades(t.userId!, { fills: said.to === "mine" ? [] : [leftFill(t, said)], trades: [], again, drop }, true);
  const key = `${base}:${said.to === "mine" ? "open" : "left"}`;
  const [row] = await db.update(tradesTable).set({ leftTo: said.to }).where(and(eq(tradesTable.userId, t.userId!), eq(tradesTable.sourceKey, key))).returning({ id: tradesTable.id });
  return row?.id ?? t.id;
}
