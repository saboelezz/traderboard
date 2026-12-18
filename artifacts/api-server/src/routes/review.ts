import { Router, type IRouter } from "express";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { db, dayNotesTable, tradesTable } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { requestClock } from "../lib/user-time";
import { isSettled, netPnl } from "../lib/trade-result";
import { reviewPeriod, totalsOf, type ReviewTrade } from "../lib/period-review";

const router: IRouter = Router();

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
/** Longest period one review covers. */
const MAX_DAYS = 366;
/** How far back "usual" size and trades per day look. */
const HISTORY_DAYS = 90;

const validDay = (v: unknown): v is string =>
  typeof v === "string" && DAY.test(v) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);

type Row = typeof tradesTable.$inferSelect;
const asReview = (t: Row) => ({
  openedAt: t.timestamp,
  closedAt: t.closedAt,
  notional: Math.abs(t.entryPrice * t.positionSize),
  net: isSettled(t) ? netPnl(t) : null,
  fees: t.fees,
  gross: isSettled(t) ? t.realizedPnl : null,
});

/**
 * GET /api/review?from=YYYY-MM-DD&to=YYYY-MM-DD (both days included, the customer's own time zone).
 * Also returns the totals of the same number of days just before, to compare with.
 */
router.get("/review", async (req, res): Promise<void> => {
  const { from, to } = req.query;
  if (!validDay(from) || !validDay(to) || from > to) {
    res.status(400).json({ error: "Give from and to as YYYY-MM-DD, with from not after to." });
    return;
  }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  if (days > MAX_DAYS) {
    res.status(400).json({ error: `A review covers at most ${MAX_DAYS} days.` });
    return;
  }
  const userId = currentUser(res);
  const clock = requestClock(req);
  const start = clock.startOfDay(from);
  const end = clock.endOfDay(to);
  const prevFrom = addDays(from, -days);
  const prevStart = clock.startOfDay(prevFrom);
  // A period still running is compared with the same number of days of the one before,
  // or half a month would always look worse than a whole one.
  const today = clock.day(new Date());
  const soFar = to > today && from <= today;
  const prevTo = soFar ? addDays(prevFrom, Math.round((Date.parse(today) - Date.parse(from)) / DAY_MS)) : addDays(from, -1);
  const historyStart = clock.startOfDay(addDays(from, -HISTORY_DAYS));
  const mine = (a: Date, b: Date) => and(eq(tradesTable.userId, userId), gte(tradesTable.timestamp, a), lt(tradesTable.timestamp, b));

  const [period, history, previous, notes, [latest]] = await Promise.all([
    db.select().from(tradesTable).where(mine(start, end)).orderBy(asc(tradesTable.timestamp)),
    db.select().from(tradesTable).where(mine(historyStart, start)).orderBy(asc(tradesTable.timestamp)),
    db.select().from(tradesTable).where(mine(prevStart, clock.endOfDay(prevTo))),
    db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, userId), gte(dayNotesTable.date, from), lt(dayNotesTable.date, addDays(to, 1)))),
    db.select({ at: tradesTable.timestamp }).from(tradesTable).where(eq(tradesTable.userId, userId)).orderBy(desc(tradesTable.timestamp)).limit(1),
  ]);

  const review = reviewPeriod({
    period: period.map(asReview),
    history: history.map(asReview) as ReviewTrade[],
    notes: notes.map(n => ({ date: n.date, mood: n.emotionalState, sleep: n.sleepQuality, planFollowed: n.planFollowed })),
    clock,
  });

  res.json({
    from, to, dayCount: days,
    previous: { from: prevFrom, to: prevTo, soFar, totals: totalsOf(previous.map(asReview), clock) },
    /** The customer's most recent trade, so an empty period can point to where their trades are. */
    latestTradeDay: latest ? clock.day(latest.at) : null,
    ...review,
  });
});

export default router;
