import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { currentUser } from "../middlewares/requireUser";
import { requestClock } from "../lib/user-time";
import { dataHealth } from "../lib/data-health";

const router: IRouter = Router();

/** GET /api/data-health: a check of the trader's own trades. See lib/data-health.ts. */
router.get("/data-health", async (req, res): Promise<void> => {
  const clock = requestClock(req);
  const rows = await db.select().from(tradesTable).where(eq(tradesTable.userId, currentUser(res)));
  res.json(dataHealth(rows.map(t => ({
    id: t.id, openedAt: t.timestamp, closedAt: t.closedAt, isOpen: t.isOpen,
    realizedPnl: t.realizedPnl, fees: t.fees, exchange: t.exchange, market: t.instrumentType,
    symbol: t.symbol, direction: t.direction, quantity: t.positionSize, entryPrice: t.entryPrice,
    sourceKey: t.sourceKey,
  })), new Date(), d => clock.day(d)));
});

export default router;
