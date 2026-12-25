import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { GetPositionsQueryParams, GetPositionsResponse } from "@workspace/api-zod";

import { currentUser } from "../middlewares/requireUser";
import { requestClock } from "../lib/user-time";
import { dataHealth } from "../lib/data-health";

const router: IRouter = Router();

router.get("/positions", async (req, res): Promise<void> => {
  const parsed = GetPositionsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { exchange, instrumentType } = parsed.data;

  const conditions = [eq(tradesTable.userId, currentUser(res)), eq(tradesTable.isOpen, true)];
  if (exchange) conditions.push(eq(tradesTable.exchange, exchange));
  if (instrumentType) conditions.push(eq(tradesTable.instrumentType, instrumentType));

  const openTrades = await db
    .select()
    .from(tradesTable)
    .where(and(...conditions));

  const positions = openTrades.map((t) => ({
    id: t.id,
    exchange: t.exchange,
    instrumentType: t.instrumentType,
    asset: t.asset,
    symbol: t.symbol,
    direction: t.direction,
    positionSize: t.positionSize,
    entryPrice: t.entryPrice,
    currentPrice: null,
    unrealizedPnl: null,
    unrealizedPnlPct: null,
    leverage: null,
    marginRatio: null,
    expiry: t.expiry ?? null,
    strikePrice: t.strikePrice ?? null,
    optionType: t.optionType ?? null,
    greeksAvailable: false,
    timestamp: t.timestamp.toISOString(),
  }));

  res.json(
    GetPositionsResponse.parse({
      positions,
      totalUnrealizedPnl: 0,
    })
  );
});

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
