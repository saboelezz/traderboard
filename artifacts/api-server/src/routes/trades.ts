import { Router, type IRouter, type Request, type Response } from "express";
import { db, tradesTable, tradeTagsTable } from "@workspace/db";
import { eq, and, gte, lt, lte, desc, inArray, isNull, sql, count } from "drizzle-orm";
import { z } from "zod";

import { currentUser } from "../middlewares/requireUser";
import { requestClock, type Clock } from "../lib/user-time";
import { isSettled, netPnl as netOf } from "../lib/trade-result";
import { ManualTradeBody, manualTradeProblems, manualTradeRow } from "../lib/manual-trade";

const router: IRouter = Router();

const AdvancedTradesQuery = z.object({
  exchange: z.string().optional(),
  instrumentType: z.enum(["spot", "futures", "options"]).optional(),
  asset: z.string().optional(),
  dateFrom: z.string().date().optional(),
  dateTo: z.string().date().optional(),
  direction: z.string().optional(),
  leverageMin: z.coerce.number().optional(),
  leverageMax: z.coerce.number().optional(),
  pnlMin: z.coerce.number().optional(),
  pnlMax: z.coerce.number().optional(),
  tags: z.string().optional(),
  page: z.coerce.number().default(1),
  limit: z.coerce.number().default(50),
});

function buildFilterConditions(params: z.infer<typeof AdvancedTradesQuery>, userId: string, clock: Clock) {
  const conditions = [eq(tradesTable.userId, userId)];
  if (params.exchange) conditions.push(eq(tradesTable.exchange, params.exchange));
  if (params.instrumentType) conditions.push(eq(tradesTable.instrumentType, params.instrumentType));
  if (params.asset) conditions.push(sql`UPPER(${tradesTable.asset}) LIKE ${'%' + params.asset.toUpperCase() + '%'}`);
  if (params.dateFrom) conditions.push(gte(tradesTable.timestamp, clock.startOfDay(params.dateFrom)));
  if (params.dateTo) conditions.push(lt(tradesTable.timestamp, clock.endOfDay(params.dateTo)));
  if (params.direction) {
    if (params.direction === "long") {
      conditions.push(sql`${tradesTable.direction} IN ('buy', 'long', 'open_long')`);
    } else if (params.direction === "short") {
      conditions.push(sql`${tradesTable.direction} IN ('sell', 'short', 'open_short')`);
    }
  }
  if (params.leverageMin != null) conditions.push(gte(tradesTable.leverage, params.leverageMin));
  if (params.leverageMax != null) conditions.push(lte(tradesTable.leverage, params.leverageMax));
  if (params.pnlMin != null) conditions.push(gte(sql`${tradesTable.realizedPnl} - ${tradesTable.fees}`, params.pnlMin));
  if (params.pnlMax != null) conditions.push(lte(sql`${tradesTable.realizedPnl} - ${tradesTable.fees}`, params.pnlMax));
  return conditions;
}

async function applyTagFilter(conditions: ReturnType<typeof buildFilterConditions>, tagsParam: string | undefined, userId: string) {
  if (!tagsParam) return;
  const tags = tagsParam.split(",").map(t => t.trim()).filter(Boolean);
  if (tags.length === 0) return;
  const tagRows = await db
    .select({ tradeId: tradeTagsTable.tradeId })
    .from(tradeTagsTable)
    .innerJoin(tradesTable, eq(tradesTable.id, tradeTagsTable.tradeId))
    .where(and(eq(tradesTable.userId, userId), inArray(tradeTagsTable.tag, tags)));
  const tradeIds = [...new Set(tagRows.map(r => r.tradeId))];
  if (tradeIds.length === 0) {
    conditions.push(sql`1 = 0`);
  } else {
    conditions.push(inArray(tradesTable.id, tradeIds));
  }
}

function computeDuration(t: { timestamp: Date; closedAt: Date | null }): number | null {
  if (!t.closedAt || t.closedAt <= t.timestamp) return null;
  return Math.round((t.closedAt.getTime() - t.timestamp.getTime()) / 60000);
}

router.get("/trades", async (req, res): Promise<void> => {
  const parsed = AdvancedTradesQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const params = parsed.data;
  const { page, limit } = params;
  const conditions = buildFilterConditions(params, currentUser(res), requestClock(req));
  await applyTagFilter(conditions, params.tags, currentUser(res));

  const finalWhere = and(...conditions);
  const offset = (page - 1) * limit;

  const [trades, countResult] = await Promise.all([
    db
      .select()
      .from(tradesTable)
      .where(finalWhere)
      .orderBy(desc(tradesTable.timestamp))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(tradesTable)
      .where(finalWhere),
  ]);

  const totalCount = countResult[0]?.total ?? 0;

  const allTradeIds = trades.map(t => t.id);
  const tagsMap: Record<number, string[]> = {};
  if (allTradeIds.length > 0) {
    const tagRows = await db
      .select()
      .from(tradeTagsTable)
      .where(inArray(tradeTagsTable.tradeId, allTradeIds));
    for (const r of tagRows) {
      if (!tagsMap[r.tradeId]) tagsMap[r.tradeId] = [];
      tagsMap[r.tradeId].push(r.tag);
    }
  }

  const enrichedTrades = trades.map((t) => ({
    id: t.id,
    timestamp: t.timestamp.toISOString(),
    exchange: t.exchange,
    instrumentType: t.instrumentType,
    asset: t.asset,
    symbol: t.symbol,
    direction: t.direction,
    positionSize: t.positionSize,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice ?? null,
    fees: t.fees,
    fundingRate: t.fundingRate ?? null,
    realizedPnl: t.realizedPnl ?? null,
    netPnl: isSettled(t) ? netOf(t) : null,
    remarks: t.remarks ?? null,
    leverage: t.leverage ?? 1,
    marginUsed: t.marginUsed ?? null,
    isOpen: t.isOpen,
    expiry: t.expiry ?? null,
    strikePrice: t.strikePrice ?? null,
    optionType: t.optionType ?? null,
    durationMinutes: computeDuration(t),
    tags: tagsMap[t.id] ?? [],
    closedAt: t.closedAt?.toISOString() ?? null,
    addedByHand: t.sourceKey == null,
  }));

  res.json({
    trades: enrichedTrades,
    total: totalCount,
    page,
    limit,
  });
});

router.get("/trades/analytics", async (req, res): Promise<void> => {
  const parsed = AdvancedTradesQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const params = parsed.data;
  const conditions = buildFilterConditions(params, currentUser(res), requestClock(req));
  await applyTagFilter(conditions, params.tags, currentUser(res));
  const finalWhere = and(...conditions);

  const trades = await db
    .select()
    .from(tradesTable)
    .where(finalWhere)
    .orderBy(desc(tradesTable.timestamp));

  const items = trades.map(t => ({
    asset: t.asset,
    direction: t.direction,
    timestamp: t.timestamp.toISOString(),
    leverage: t.leverage ?? 1,
    netPnl: isSettled(t) ? netOf(t) : null,
    isOpen: t.isOpen,
    durationMinutes: computeDuration(t),
  }));

  res.json({ items, total: items.length });
});

router.get("/trades/narrative", async (req, res): Promise<void> => {
  const parsed = AdvancedTradesQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const params = parsed.data;
  const conditions = buildFilterConditions(params, currentUser(res), requestClock(req));
  await applyTagFilter(conditions, params.tags, currentUser(res));
  const finalWhere = and(...conditions);

  const trades = await db
    .select()
    .from(tradesTable)
    .where(finalWhere)
    .orderBy(desc(tradesTable.timestamp));

  if (trades.length === 0) {
    res.json({ narrative: "No trades match the current filters.", stats: null });
    return;
  }

  const totalTrades = trades.length;
  const closedTrades = trades.filter(isSettled);
  const openTrades = trades.filter(t => t.isOpen);
  const winners = closedTrades.filter(t => netOf(t) > 0);
  const losers = closedTrades.filter(t => netOf(t) <= 0);
  const totalPnl = closedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
  const totalFees = closedTrades.reduce((s, t) => s + t.fees, 0);
  const netPnl = totalPnl - totalFees;
  const winRate = closedTrades.length > 0 ? (winners.length / closedTrades.length * 100) : 0;

  const assetCounts: Record<string, number> = {};
  for (const t of trades) {
    assetCounts[t.asset] = (assetCounts[t.asset] ?? 0) + 1;
  }
  const topAssets = Object.entries(assetCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  const longCount = trades.filter(t => ["buy", "long", "open_long"].includes(t.direction)).length;
  const shortCount = trades.filter(t => ["sell", "short", "open_short"].includes(t.direction)).length;
  const avgLeverage = trades.reduce((s, t) => s + (t.leverage ?? 1), 0) / trades.length;

  const parts: string[] = [];

  parts.push(`Across ${totalTrades} trade${totalTrades !== 1 ? "s" : ""}, you have ${closedTrades.length} closed and ${openTrades.length} open position${openTrades.length !== 1 ? "s" : ""}.`);

  if (closedTrades.length > 0) {
    parts.push(`Your P&L after fees is ${netPnl >= 0 ? "+" : "-"}$${Math.abs(netPnl).toFixed(2)} (${totalFees > 0 ? `$${totalFees.toFixed(2)} in fees` : "no fees"}).`);
    parts.push(`Win rate: ${winRate.toFixed(0)}% (${winners.length}W / ${losers.length}L).`);
  }

  if (topAssets.length > 0) {
    const assetStr = topAssets.map(([a, c]) => `${a} (${c})`).join(", ");
    parts.push(`Most traded: ${assetStr}.`);
  }

  if (longCount > 0 || shortCount > 0) {
    parts.push(`Direction split: ${longCount} long, ${shortCount} short.`);
  }

  if (avgLeverage > 1.5) {
    parts.push(`Average leverage: ${avgLeverage.toFixed(1)}x.`);
  }

  if (winners.length > 0) {
    const bestTrade = winners.reduce((best, t) => netOf(t) > netOf(best) ? t : best);
    parts.push(`Best trade: ${bestTrade.symbol} at +$${netOf(bestTrade).toFixed(2)} after fees.`);
  }

  res.json({
    narrative: parts.join(" "),
    stats: {
      totalTrades,
      closedTrades: closedTrades.length,
      openTrades: openTrades.length,
      winners: winners.length,
      losers: losers.length,
      totalPnl: +totalPnl.toFixed(2),
      totalFees: +totalFees.toFixed(2),
      netPnl: +netPnl.toFixed(2),
      winRate: +winRate.toFixed(1),
      avgLeverage: +avgLeverage.toFixed(1),
    },
  });
});

type Row = typeof tradesTable.$inferSelect;
const shown = (t: Row) => ({
  ...t,
  timestamp: t.timestamp.toISOString(),
  closedAt: t.closedAt?.toISOString() ?? null,
  createdAt: t.createdAt.toISOString(),
  addedByHand: t.sourceKey == null,
});

/** Reads a typed-in trade, or answers 400 with what is wrong. */
function readManual(req: Request, res: Response) {
  const parsed = ManualTradeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Some fields are missing or not valid.", fields: parsed.error.issues.map(i => i.path.join(".")) });
    return null;
  }
  const problems = manualTradeProblems(parsed.data, new Date());
  if (problems.length > 0) {
    res.status(400).json({ error: "The trade does not add up.", problems });
    return null;
  }
  return parsed.data;
}

const TradeId = z.coerce.number().int().positive();

/**
 * A trade of this customer that may be changed here, or an answer already sent.
 * Trades from a file are rebuilt from it on every import, so changes would not last.
 */
async function ownManualTrade(rawId: unknown, userId: string, res: Response) {
  const id = TradeId.safeParse(Array.isArray(rawId) ? rawId[0] : rawId);
  if (!id.success) {
    res.status(400).json({ error: "Not a trade number." });
    return null;
  }
  const [trade] = await db.select({ id: tradesTable.id, sourceKey: tradesTable.sourceKey }).from(tradesTable)
    .where(and(eq(tradesTable.id, id.data), eq(tradesTable.userId, userId)));
  if (!trade) {
    res.status(404).json({ error: "Trade not found" });
    return null;
  }
  if (trade.sourceKey != null) {
    res.status(409).json({ error: "This trade came from an imported file. Import a corrected file instead." });
    return null;
  }
  return trade.id;
}

router.post("/trades", async (req, res): Promise<void> => {
  const body = readManual(req, res);
  if (!body) return;
  const [trade] = await db.insert(tradesTable).values(manualTradeRow(body, currentUser(res))).returning();
  res.status(201).json(shown(trade));
});

router.put("/trades/:id", async (req, res): Promise<void> => {
  const userId = currentUser(res);
  const body = readManual(req, res);
  if (!body) return;
  const id = await ownManualTrade(req.params.id, userId, res);
  if (id == null) return;
  const { userId: _owner, ...change } = manualTradeRow(body, userId);
  const [trade] = await db.update(tradesTable).set(change)
    .where(and(eq(tradesTable.id, id), eq(tradesTable.userId, userId), isNull(tradesTable.sourceKey)))
    .returning();
  if (!trade) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }
  res.json(shown(trade));
});

router.delete("/trades/:id", async (req, res): Promise<void> => {
  const userId = currentUser(res);
  const id = await ownManualTrade(req.params.id, userId, res);
  if (id == null) return;
  const [deleted] = await db.delete(tradesTable)
    .where(and(eq(tradesTable.id, id), eq(tradesTable.userId, userId), isNull(tradesTable.sourceKey)))
    .returning({ id: tradesTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
