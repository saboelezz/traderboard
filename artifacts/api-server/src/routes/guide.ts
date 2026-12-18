import { Router, type IRouter, type Request, type Response } from "express";
import { and, count, desc, eq, isNotNull, ne, or } from "drizzle-orm";
import { z } from "zod/v4";
import { db, dayNotesTable, settingsTable, tradesTable } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { reportProgress } from "../lib/behavior-evidence";
import { requestClock } from "../lib/user-time";

/**
 * The getting-started guide. Progress is read from the customer's own data, so it is right
 * on every device; only "report opened" and "guide hidden" are stored.
 */
const router: IRouter = Router();

async function guide(req: Request, res: Response) {
  const userId = currentUser(res);
  const mine = eq(tradesTable.userId, userId);
  const [[{ trades }], closed, [latest], [note], [saved]] = await Promise.all([
    db.select({ trades: count() }).from(tradesTable).where(mine),
    // Same rule as isSettled(): closed, with a result.
    db.select({ openedAt: tradesTable.timestamp, closedAt: tradesTable.closedAt, pnl: tradesTable.realizedPnl, fees: tradesTable.fees }).from(tradesTable)
      .where(and(mine, eq(tradesTable.isOpen, false), isNotNull(tradesTable.realizedPnl))),
    db.select({ at: tradesTable.timestamp }).from(tradesTable).where(mine).orderBy(desc(tradesTable.timestamp)).limit(1),
    // A note that was saved empty does not count.
    db.select({ id: dayNotesTable.id }).from(dayNotesTable).where(and(eq(dayNotesTable.userId, userId), or(
      ne(dayNotesTable.notes, ""), ne(dayNotesTable.marketContext, ""),
      isNotNull(dayNotesTable.emotionalState), isNotNull(dayNotesTable.sleepQuality), isNotNull(dayNotesTable.planFollowed),
    ))).limit(1),
    db.select({ seen: settingsTable.reportSeenAt, hidden: settingsTable.guideHiddenAt }).from(settingsTable).where(eq(settingsTable.userId, userId)),
  ]);
  const clock = requestClock(req);
  return {
    trades,
    report: reportProgress(closed.map(t => ({ openedAt: t.openedAt, closedAt: t.closedAt, grossPnl: t.pnl!, fees: t.fees, notional: 0 })), clock.day),
    withoutCloseTime: closed.filter(t => !t.closedAt).length,
    lastDay: latest ? clock.day(latest.at) : null,
    hasNote: !!note,
    reportSeen: !!saved?.seen,
    hidden: !!saved?.hidden,
  };
}

router.get("/guide", async (req, res): Promise<void> => {
  res.json(await guide(req, res));
});

const Update = z.object({ hidden: z.boolean(), reportSeen: z.literal(true) }).partial().strict();

router.post("/guide", async (req, res): Promise<void> => {
  const parsed = Update.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: "invalid_request" });
    return;
  }
  const { hidden, reportSeen } = parsed.data;
  const set = {
    ...(hidden !== undefined && { guideHiddenAt: hidden ? new Date() : null }),
    ...(reportSeen && { reportSeenAt: new Date() }),
  };
  await db.insert(settingsTable).values({ userId: currentUser(res), ...set })
    .onConflictDoUpdate({ target: settingsTable.userId, set });
  res.json(await guide(req, res));
});

export default router;
