import { Router, type IRouter, type Request } from "express";
import { db, tradesTable, tradeTagsTable, dayNotesTable } from "@workspace/db";
import { eq, and, gte, lt, desc, asc, inArray, sql, type SQL } from "drizzle-orm";
import {
  GetTbaCalendarQueryParams,
  GetTbaBehaviorQueryParams,
  AddTbaTradeTagParams,
  AddTbaTradeTagBody,
  RemoveTbaTradeTagParams,
  UpsertTbaJournalBody,
} from "@workspace/api-zod";
import { z } from "zod";
import { analyseBehavior } from "../lib/behavior-evidence";
import { currentUser } from "../middlewares/requireUser";
import { requestClock, requestRange, startOfPeriod, type Clock } from "../lib/user-time";
import { isSettled, netPnl as netOf } from "../lib/trade-result";
import { upcomingEvents } from "../lib/macro-events";

const DateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected date format YYYY-MM-DD");

const router: IRouter = Router();

// ── helpers ──────────────────────────────────────────────────────────────────

/** The customer's trades from `start` up to, but not including, `end`. */
function tradesWhere(userId: string, start: Date | null, end: Date | null) {
  const conditions: SQL[] = [eq(tradesTable.userId, userId)];
  if (start) conditions.push(gte(tradesTable.timestamp, start));
  if (end) conditions.push(lt(tradesTable.timestamp, end));
  return and(...conditions);
}

const PERIOD_DAYS: Record<string, number> = { week: 7, month: 30, quarter: 90, year: 365 };

/** Reads ?from=&to=, or else ?period=. Null when a date is malformed. */
function periodRange(req: Request, clock: Clock): { period: string; start: Date | null; end: Date | null } | null {
  const raw = String(req.query.period ?? "month");
  const period = raw === "all" || PERIOD_DAYS[raw] ? raw : "month";
  const range = requestRange(req, clock);
  if (!range) return null;
  if (range.start) return { period, ...range };
  return { period, start: period === "all" ? null : new Date(Date.now() - PERIOD_DAYS[period] * 86400000), end: range.end };
}

async function ownsTrade(userId: string, tradeId: number): Promise<boolean> {
  const rows = await db.select({ id: tradesTable.id }).from(tradesTable)
    .where(and(eq(tradesTable.id, tradeId), eq(tradesTable.userId, userId))).limit(1);
  return rows.length > 0;
}

/** Callers must pass only trades that belong to the signed-in user. */
async function getTagsMap(tradeIds: number[]): Promise<Record<number, string[]>> {
  if (tradeIds.length === 0) return {};
  const rows = await db
    .select()
    .from(tradeTagsTable)
    .where(inArray(tradeTagsTable.tradeId, tradeIds));
  const map: Record<number, string[]> = {};
  for (const r of rows) {
    if (!map[r.tradeId]) map[r.tradeId] = [];
    map[r.tradeId].push(r.tag);
  }
  return map;
}

// ── shared: compute day object from a group of trades ────────────────────────
function computeDayEntry(
  date: string,
  ts: { realizedPnl: number | null; fees: number; isOpen: boolean }[],
  tagsMap: Record<number, string[]>,
  idsByDate?: Map<string, number[]>,
) {
  const wins   = ts.filter(t => netOf(t) > 0);
  const netPnl = ts.reduce((s, t) => s + netOf(t), 0);
  const fees   = ts.reduce((s, t) => s + t.fees, 0);

  // tags from tagsMap (keyed by trade id — caller maps ids to ts)
  const allTags: string[] = [];
  if (idsByDate) {
    const ids = idsByDate.get(date) ?? [];
    for (const id of ids) for (const tag of tagsMap[id] ?? []) allTags.push(tag);
  }
  const tagCounts: Record<string, number> = {};
  for (const tag of allTags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
  const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);

  return {
    date,
    netPnl,
    realizedPnl: ts.reduce((s, t) => s + (t.realizedPnl ?? 0), 0),
    fees,
    tradeCount: ts.length,
    winCount: wins.length,
    lossCount: ts.length - wins.length,
    topTags,
    hasMacroEvent: false,
  };
}

// ── GET /tba/calendar-year?year=YYYY ─────────────────────────────────────────
router.get("/tba/calendar-year", async (req, res): Promise<void> => {
  const yearSchema = z.object({ year: z.string().regex(/^\d{4}$/, "Expected year YYYY") });
  const parsed = yearSchema.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "year must be YYYY" }); return; }
  const year = parseInt(parsed.data.year, 10);

  const clock = requestClock(req);
  const start = clock.startOfDay(`${parsed.data.year}-01-01`);
  const end   = clock.startOfDay(`${String(year + 1).padStart(4, "0")}-01-01`);

  const trades = (await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), start, end))
    .orderBy(asc(tradesTable.timestamp))).filter(isSettled);

  const tradeIds = trades.map(t => t.id);
  const tagsMap  = await getTagsMap(tradeIds);

  // Group by date
  const byDate    = new Map<string, typeof trades>();
  const idsByDate = new Map<string, number[]>();
  for (const t of trades) {
    const d = clock.day(t.timestamp);
    if (!byDate.has(d)) { byDate.set(d, []); idsByDate.set(d, []); }
    byDate.get(d)!.push(t);
    idsByDate.get(d)!.push(t.id);
  }

  const days = Array.from(byDate.entries()).map(([date, ts]) =>
    computeDayEntry(date, ts, tagsMap, idsByDate),
  );

  const tradingDays  = days.length;
  const totalNetPnl  = days.reduce((s, d) => s + d.netPnl, 0);
  const totalTrades  = days.reduce((s, d) => s + d.tradeCount, 0);
  const totalWins    = days.reduce((s, d) => s + d.winCount, 0);

  res.json({
    year: parsed.data.year,
    days,
    yearSummary: {
      totalNetPnl,
      totalTrades,
      winRate: totalTrades > 0 ? totalWins / totalTrades : 0,
      tradingDays,
    },
  });
});

// ── GET /tba/calendar?month=YYYY-MM ──────────────────────────────────────────
router.get("/tba/calendar", async (req, res): Promise<void> => {
  const parsed = GetTbaCalendarQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { month } = parsed.data;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: "month must be YYYY-MM" });
    return;
  }

  const [year, mon] = month.split("-").map(Number);
  if (mon < 1 || mon > 12) { res.status(400).json({ error: "month must be YYYY-MM" }); return; }
  const clock = requestClock(req);
  const start = clock.startOfDay(`${month}-01`);
  const end = clock.startOfDay(new Date(Date.UTC(year, mon, 1)).toISOString().slice(0, 10));

  const trades = (await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), start, end))
    .orderBy(asc(tradesTable.timestamp))).filter(isSettled);

  const tradeIds = trades.map(t => t.id);
  const tagsMap = await getTagsMap(tradeIds);

  // Group by date
  const byDate = new Map<string, typeof trades>();
  for (const t of trades) {
    const d = clock.day(t.timestamp);
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(t);
  }

  const days = Array.from(byDate.entries()).map(([date, ts]) => {
    const wins = ts.filter(t => netOf(t) > 0);
    const losses = ts.filter(t => netOf(t) <= 0);
    const netPnl = ts.reduce((s, t) => s + netOf(t), 0);
    const realizedPnl = ts.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
    const fees = ts.reduce((s, t) => s + t.fees, 0);
    const allTags = ts.flatMap(t => tagsMap[t.id] ?? []);
    const tagCounts: Record<string, number> = {};
    for (const tag of allTags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);

    return {
      date,
      netPnl,
      realizedPnl,
      fees,
      tradeCount: ts.length,
      winCount: wins.length,
      lossCount: losses.length,
      topTags,
      hasMacroEvent: false,
    };
  });

  const allNetPnls = days.map(d => d.netPnl);
  const tradingDays = days.length;
  const totalNetPnl = allNetPnls.reduce((s, v) => s + v, 0);
  const totalFees = days.reduce((s, d) => s + d.fees, 0);
  const totalTrades = days.reduce((s, d) => s + d.tradeCount, 0);
  const totalWins = days.reduce((s, d) => s + d.winCount, 0);
  const winRate = totalTrades > 0 ? totalWins / totalTrades : 0;

  res.json({
    month,
    days,
    monthSummary: {
      totalNetPnl,
      totalFees,
      totalTrades,
      winRate,
      bestDay: allNetPnls.length > 0 ? Math.max(...allNetPnls) : 0,
      worstDay: allNetPnls.length > 0 ? Math.min(...allNetPnls) : 0,
      tradingDays,
    },
  });
});

// ── GET /tba/day/:date ────────────────────────────────────────────────────────
router.get("/tba/day/:date", async (req, res): Promise<void> => {
  const parsed = DateParam.safeParse(req.params.date);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const date = parsed.data;
  if (Number.isNaN(Date.parse(date))) { res.status(400).json({ error: "No such date" }); return; }
  const clock = requestClock(req);

  const [trades, journal] = await Promise.all([
    db.select().from(tradesTable)
      .where(tradesWhere(currentUser(res), clock.startOfDay(date), clock.endOfDay(date)))
      .orderBy(asc(tradesTable.timestamp)),
    db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, currentUser(res)), eq(dayNotesTable.date, date))).limit(1),
  ]);

  const tagsMap = await getTagsMap(trades.map(t => t.id));

  const taggedTrades = trades.map(t => ({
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
    realizedPnl: t.realizedPnl ?? null,
    netPnl: isSettled(t) ? netOf(t) : null,
    isOpen: t.isOpen,
    tags: tagsMap[t.id] ?? [],
    remarks: t.remarks ?? null,
  }));

  const closed = trades.filter(isSettled);
  const wins = closed.filter(t => netOf(t) > 0);
  const netPnl = closed.reduce((s, t) => s + netOf(t), 0);
  const realizedPnl = closed.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
  const fees = closed.reduce((s, t) => s + t.fees, 0);

  const j = journal[0];

  res.json({
    date,
    summary: {
      netPnl,
      realizedPnl,
      fees,
      fundingCosts: 0,
      tradeCount: closed.length,
      winCount: wins.length,
      lossCount: closed.length - wins.length,
    },
    trades: taggedTrades,
    journal: j
      ? {
          date: j.date,
          notes: j.notes ?? null,
          emotionalState: j.emotionalState ?? null,
          planFollowed: j.planFollowed ?? null,
          sleepQuality: j.sleepQuality ?? null,
          marketContext: j.marketContext ?? null,
          createdAt: j.createdAt.toISOString(),
        }
      : null,
  });
});

// ── GET /tba/trades/summary ───────────────────────────────────────────────────
router.get("/tba/trades/summary", async (req, res): Promise<void> => {
  const clock = requestClock(req);
  const range = requestRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  const days = Math.min(Math.max(parseInt(String(req.query.days ?? "90"), 10) || 90, 1), 365);
  const since = range.start ?? new Date(Date.now() - days * 86400000);

  const trades = (await db.select().from(tradesTable)
    .where(tradesWhere(currentUser(res), since, range.end))
    .orderBy(desc(tradesTable.timestamp))).filter(isSettled);

  interface PairStats {
    symbol: string;
    market: string;
    exchange: string;
    tradeCount: number;
    winCount: number;
    grossPnl: number;
    netPnl: number;
    totalFees: number;
    lastTraded: string;
  }

  const byPairMap = new Map<string, PairStats>();

  for (const t of trades) {
    const symbol = t.symbol ?? "Unknown";
    const market = t.instrumentType ?? "Spot";
    const exchange = t.exchange ?? "";
    const key = `${symbol}|${market}|${exchange}`;
    const net = netOf(t);
    const dateStr = clock.day(t.timestamp);

    const existing = byPairMap.get(key);
    const gross = t.realizedPnl ?? 0;
    if (!existing) {
      byPairMap.set(key, {
        symbol,
        market,
        exchange,
        tradeCount: 1,
        winCount: net > 0 ? 1 : 0,
        grossPnl: gross,
        netPnl: net,
        totalFees: t.fees,
        lastTraded: dateStr,
      });
    } else {
      existing.tradeCount++;
      if (net > 0) existing.winCount++;
      existing.grossPnl += gross;
      existing.netPnl += net;
      existing.totalFees += t.fees;
      if (dateStr > existing.lastTraded) existing.lastTraded = dateStr;
    }
  }

  const byPair = Array.from(byPairMap.values())
    .sort((a, b) => b.lastTraded.localeCompare(a.lastTraded) || b.tradeCount - a.tradeCount);

  res.json({ byPair, totalTrades: trades.length });
});

// ── GET /tba/behavior?period= ─────────────────────────────────────────────────
router.get("/tba/behavior", async (req, res): Promise<void> => {
  const clock = requestClock(req);
  const range = periodRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  const { period } = range;

  const trades = await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), range.start, range.end))
    .orderBy(asc(tradesTable.timestamp));

  const tagsMap = await getTagsMap(trades.map(t => t.id));

  const closed = trades.filter(isSettled);
  const pnls = closed.map(t => netOf(t));
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);

  const winRate = closed.length > 0 ? wins.length / closed.length : 0;
  const avgWinner = wins.length > 0 ? wins.reduce((s, v) => s + v, 0) / wins.length : 0;
  const avgLoser = losses.length > 0 ? Math.abs(losses.reduce((s, v) => s + v, 0) / losses.length) : 0;
  const profitFactor = avgLoser > 0 ? (avgWinner * wins.length) / (avgLoser * losses.length) : 0;
  const expectancy = winRate * avgWinner - (1 - winRate) * avgLoser;

  // Median holding time, only from trades with a known close time
  const medianHours = (win: boolean): number | null => {
    const hours = closed
      .filter(t => t.closedAt && t.closedAt > t.timestamp && (netOf(t) > 0) === win)
      .map(t => (t.closedAt!.getTime() - t.timestamp.getTime()) / 3600000)
      .sort((a, b) => a - b);
    if (hours.length === 0) return null;
    const m = hours.length >> 1;
    return hours.length % 2 ? hours[m] : (hours[m - 1] + hours[m]) / 2;
  };

  const tradingDays = new Set(trades.map(t => clock.day(t.timestamp))).size;
  const tradesPerDay = tradingDays > 0 ? trades.length / tradingDays : 0;

  const tzOffset = Number(req.query.tzOffset);
  const evidence = analyseBehavior(
    closed.map(t => ({
      openedAt: t.timestamp,
      closedAt: t.closedAt,
      notional: Math.abs(t.entryPrice * t.positionSize),
      grossPnl: t.realizedPnl ?? 0,
      fees: t.fees,
    })),
    Number.isFinite(tzOffset) && Math.abs(tzOffset) <= 840 ? tzOffset : 0,
  );

  // Tag stats
  const tagPnl: Record<string, { count: number; pnl: number; wins: number }> = {};
  for (const t of closed) {
    const tags = tagsMap[t.id] ?? [];
    const pnl = netOf(t);
    for (const tag of tags) {
      if (!tagPnl[tag]) tagPnl[tag] = { count: 0, pnl: 0, wins: 0 };
      tagPnl[tag].count++;
      tagPnl[tag].pnl += pnl;
      if (pnl > 0) tagPnl[tag].wins++;
    }
  }
  const tagStats = Object.entries(tagPnl).map(([tag, s]) => ({
    tag,
    tradeCount: s.count,
    totalPnl: s.pnl,
    avgPnl: s.count > 0 ? s.pnl / s.count : 0,
    winRate: s.count > 0 ? s.wins / s.count : 0,
    pnlImpact: `${s.pnl >= 0 ? "+" : ""}${s.pnl.toFixed(2)} USDT this ${period}`,
  })).sort((a, b) => Math.abs(b.totalPnl) - Math.abs(a.totalPnl));

  // Best/worst hour
  const hourPnl: Record<number, number[]> = {};
  for (const t of closed) {
    const h = clock.hour(t.timestamp);
    if (!hourPnl[h]) hourPnl[h] = [];
    hourPnl[h].push(netOf(t));
  }
  const hourAvg = Object.entries(hourPnl).map(([h, ps]) => ({
    h: Number(h),
    avg: ps.reduce((s, v) => s + v, 0) / ps.length,
  }));
  const bestHour = hourAvg.length > 0 ? hourAvg.sort((a, b) => b.avg - a.avg)[0].h : null;
  const worstHour = hourAvg.length > 0 ? hourAvg.sort((a, b) => a.avg - b.avg)[0].h : null;

  // Full hourly breakdown (all 24h slots that have data)
  const hourlyBreakdown = Object.entries(hourPnl).map(([h, ps]) => ({
    hour: Number(h),
    tradeCount: ps.length,
    totalPnl: ps.reduce((s, v) => s + v, 0),
    avgPnl: ps.reduce((s, v) => s + v, 0) / ps.length,
    winRate: ps.filter(p => p > 0).length / ps.length,
  })).sort((a, b) => a.hour - b.hour);

  res.json({
    period,
    overallScore: evidence.score?.points ?? null,
    evidence,
    metrics: {
      winRate,
      profitFactor,
      expectancy,
      avgWinner,
      avgLoser,
      avgHoldingWinnerHours: medianHours(true),
      avgHoldingLoserHours: medianHours(false),
      tradesPerDay,
    },
    tagStats,
    hourlyBreakdown,
    bestPerformingHour: bestHour,
    worstPerformingHour: worstHour,
  });
});

// ── POST /tba/trades/:id/tags ─────────────────────────────────────────────────
router.post("/tba/trades/:id/tags", async (req, res): Promise<void> => {
  const idParsed = AddTbaTradeTagParams.safeParse({ id: req.params.id });
  if (!idParsed.success) { res.status(400).json({ error: idParsed.error.message }); return; }
  const bodyParsed = AddTbaTradeTagBody.safeParse(req.body);
  if (!bodyParsed.success) { res.status(400).json({ error: bodyParsed.error.message }); return; }

  const { id } = idParsed.data;
  const { tag } = bodyParsed.data;

  if (!(await ownsTrade(currentUser(res), id))) { res.status(404).json({ error: "Trade not found" }); return; }

  const existing = await db.select().from(tradeTagsTable)
    .where(and(eq(tradeTagsTable.tradeId, id), eq(tradeTagsTable.tag, tag))).limit(1);

  if (!existing[0]) {
    await db.insert(tradeTagsTable).values({ tradeId: id, tag });
  }

  const allTags = await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, id));
  res.json({ tradeId: id, tags: allTags.map(r => r.tag) });
});

// ── DELETE /tba/trades/:id/tags/:tag ─────────────────────────────────────────
router.delete("/tba/trades/:id/tags/:tag", async (req, res): Promise<void> => {
  const parsed = RemoveTbaTradeTagParams.safeParse({ id: req.params.id, tag: req.params.tag });
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { id, tag } = parsed.data;
  if (!(await ownsTrade(currentUser(res), id))) { res.status(404).json({ error: "Trade not found" }); return; }

  await db.delete(tradeTagsTable)
    .where(and(eq(tradeTagsTable.tradeId, id), eq(tradeTagsTable.tag, tag)));

  const allTags = await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, id));
  res.json({ tradeId: id, tags: allTags.map(r => r.tag) });
});

// ── GET /tba/journal/:date ────────────────────────────────────────────────────
router.get("/tba/journal/:date", async (req, res): Promise<void> => {
  const parsed = DateParam.safeParse(req.params.date);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const rows = await db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, currentUser(res)), eq(dayNotesTable.date, parsed.data))).limit(1);
  if (!rows[0]) {
    res.json({ date: parsed.data, notes: null, emotionalState: null, planFollowed: null, sleepQuality: null, marketContext: null, createdAt: null });
    return;
  }
  const j = rows[0];
  res.json({
    date: j.date,
    notes: j.notes ?? null,
    emotionalState: j.emotionalState ?? null,
    planFollowed: j.planFollowed ?? null,
    sleepQuality: j.sleepQuality ?? null,
    marketContext: j.marketContext ?? null,
    createdAt: j.createdAt.toISOString(),
  });
});

// ── PUT /tba/journal/:date ────────────────────────────────────────────────────
router.put("/tba/journal/:date", async (req, res): Promise<void> => {
  const paramParsed = DateParam.safeParse(req.params.date);
  if (!paramParsed.success) { res.status(400).json({ error: paramParsed.error.message }); return; }
  const bodyParsed = UpsertTbaJournalBody.safeParse(req.body);
  if (!bodyParsed.success) { res.status(400).json({ error: bodyParsed.error.message }); return; }

  const date = paramParsed.data;
  const data = bodyParsed.data;

  const existing = await db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, currentUser(res)), eq(dayNotesTable.date, date))).limit(1);

  let row;
  if (existing[0]) {
    const [updated] = await db.update(dayNotesTable)
      .set({
        notes: data.notes ?? null,
        emotionalState: data.emotionalState ?? null,
        planFollowed: data.planFollowed ?? null,
        sleepQuality: data.sleepQuality ?? null,
        marketContext: data.marketContext ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(dayNotesTable.userId, currentUser(res)), eq(dayNotesTable.date, date)))
      .returning();
    row = updated;
  } else {
    const [inserted] = await db.insert(dayNotesTable).values({
      userId: currentUser(res),
      date,
      notes: data.notes ?? null,
      emotionalState: data.emotionalState ?? null,
      planFollowed: data.planFollowed ?? null,
      sleepQuality: data.sleepQuality ?? null,
      marketContext: data.marketContext ?? null,
    }).returning();
    row = inserted;
  }

  res.json({
    date: row.date,
    notes: row.notes ?? null,
    emotionalState: row.emotionalState ?? null,
    planFollowed: row.planFollowed ?? null,
    sleepQuality: row.sleepQuality ?? null,
    marketContext: row.marketContext ?? null,
    createdAt: row.createdAt.toISOString(),
  });
});

// ── GET /tba/source/health ────────────────────────────────────────────────────
router.get("/tba/source/health", async (req, res): Promise<void> => {
  const now = new Date();

  // Check DB connectivity as primary source health
  let dbStatus: "operational" | "degraded" | "outage" = "operational";
  let dbLatency = 0;
  try {
    const t0 = Date.now();
    await db.select({ count: sql<number>`count(*)` }).from(tradesTable);
    dbLatency = Date.now() - t0;
  } catch {
    dbStatus = "outage";
  }

  res.json({
    sources: [
      {
        name: "Trade Ledger (PostgreSQL)",
        status: dbStatus,
        latencyMs: dbLatency,
        lastSuccessAt: dbStatus === "operational" ? now.toISOString() : null,
        dataDelay: "real-time",
        note: dbStatus === "operational" ? "All trade records are live" : "Database unreachable",
        isPrimary: true,
      },
      {
        name: "Exchange Price Feed",
        status: "fallback_active",
        latencyMs: null,
        lastSuccessAt: null,
        dataDelay: "N/A",
        note: "Live exchange prices not yet connected — manual entry active",
        isPrimary: false,
      },
      {
        name: "Macro Event Calendar",
        status: "unknown",
        latencyMs: null,
        lastSuccessAt: null,
        dataDelay: "N/A",
        note: "Not yet integrated",
        isPrimary: false,
      },
    ],
    checkedAt: now.toISOString(),
    overallStatus: dbStatus === "operational" ? "operational" : "degraded",
  });
});

// ── GET /tba/fear-greed ──────────────────────────────────────────────────────
router.get("/tba/fear-greed", async (req, res): Promise<void> => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? "30"), 10) || 30, 90);
    const response = await fetch(`https://api.alternative.me/fng/?limit=${limit}&date_format=us`);
    if (!response.ok) throw new Error("upstream error");
    const data = await response.json();
    res.json(data);
  } catch {
    res.status(502).json({ error: "Failed to fetch Fear & Greed data" });
  }
});

// ── GET /tba/fear-greed-multi ───────────────────────────────────────────────

interface FGSourceEntry {
  date: string;
  value: number;
  classification: string;
}

interface FGSourceResult {
  id: string;
  name: string;
  available: boolean;
  current: number | null;
  classification: string | null;
  history: FGSourceEntry[];
}

interface AltMeFngItem { value: string; value_classification: string; timestamp: string }
interface AltMeFngResponse { data?: AltMeFngItem[] }
interface CoinglassItem { timestamp: number; value: number }
interface CoinglassResponse { data?: CoinglassItem[] }
interface CryptoCompareReddit { active_users?: number; subscribers?: number }
interface CryptoCompareTwitter { followers?: number }
interface CryptoCompareSocialData { Reddit?: CryptoCompareReddit; Twitter?: CryptoCompareTwitter }
interface CryptoCompareSocialResponse { Data?: CryptoCompareSocialData }

const fgClassify = (v: number): string =>
  v >= 75 ? "Extreme Greed" : v >= 55 ? "Greed" : v >= 45 ? "Neutral" : v >= 25 ? "Fear" : "Extreme Fear";

router.get("/tba/fear-greed-multi", async (req, res): Promise<void> => {
  const limitParam = Math.min(parseInt(String(req.query.limit ?? "30"), 10) || 30, 90);
  const timeframe = String(req.query.timeframe ?? "30d");
  const limit = timeframe === "24h" ? 1 : timeframe === "7d" ? 7 : limitParam;

  const altMePromise = (async (): Promise<FGSourceResult> => {
    try {
      const r = await fetch(`https://api.alternative.me/fng/?limit=${limit}`);
      if (!r.ok) throw new Error("upstream");
      const json = (await r.json()) as AltMeFngResponse;
      const entries: FGSourceEntry[] = (json.data ?? []).map((d) => ({
        date: new Date(parseInt(d.timestamp, 10) * 1000).toISOString().split("T")[0],
        value: parseInt(d.value, 10),
        classification: d.value_classification,
      }));
      return {
        id: "alternative_me",
        name: "Alternative.me",
        available: entries.length > 0,
        current: entries.length > 0 ? entries[0].value : null,
        classification: entries.length > 0 ? entries[0].classification : null,
        history: entries.reverse(),
      };
    } catch {
      return { id: "alternative_me", name: "Alternative.me", available: false, current: null, classification: null, history: [] };
    }
  })();

  const coinglassPromise = (async (): Promise<FGSourceResult> => {
    try {
      const r = await fetch("https://open-api.coinglass.com/public/v2/index/fear-greed-history?symbol=BTC");
      if (!r.ok) throw new Error("upstream");
      const json = (await r.json()) as CoinglassResponse;
      const rawEntries: CoinglassItem[] = json.data ?? [];
      const sorted = [...rawEntries]
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);
      const entries: FGSourceEntry[] = sorted.map((d) => ({
        date: new Date(d.timestamp * 1000).toISOString().split("T")[0],
        value: Math.round(d.value),
        classification: fgClassify(Math.round(d.value)),
      }));
      const newest = entries.length > 0 ? entries[0] : null;
      return {
        id: "coinglass",
        name: "CoinGlass",
        available: entries.length > 0,
        current: newest?.value ?? null,
        classification: newest?.classification ?? null,
        history: entries.reverse(),
      };
    } catch {
      return { id: "coinglass", name: "CoinGlass", available: false, current: null, classification: null, history: [] };
    }
  })();

  const socialPromise = (async (): Promise<FGSourceResult> => {
    try {
      const r = await fetch("https://min-api.cryptocompare.com/data/social/coin/latest?coinId=1182");
      if (!r.ok) throw new Error("upstream");
      const json = (await r.json()) as CryptoCompareSocialResponse;
      const socialData = json.Data;
      if (!socialData) throw new Error("no data");

      const redditActive = socialData.Reddit?.active_users ?? 0;
      const redditSubscribers = socialData.Reddit?.subscribers ?? 0;
      const twitterFollowers = socialData.Twitter?.followers ?? 0;

      const activityRatio = redditSubscribers > 0 ? Math.min(redditActive / redditSubscribers * 500, 100) : 50;
      const twitterScore = Math.min(twitterFollowers / 100000, 100);
      const overallSocial = Math.round((activityRatio + twitterScore) / 2);
      const score = Math.max(0, Math.min(100, overallSocial));

      const today = new Date().toISOString().split("T")[0];
      return {
        id: "social_sentiment",
        name: "Social Sentiment",
        available: true,
        current: score,
        classification: fgClassify(score),
        history: [{ date: today, value: score, classification: fgClassify(score) }],
      };
    } catch {
      return { id: "social_sentiment", name: "Social Sentiment", available: false, current: null, classification: null, history: [] };
    }
  })();

  const sources: FGSourceResult[] = await Promise.all([altMePromise, coinglassPromise, socialPromise]);

  const availableSources = sources.filter(s => s.available && s.current != null);
  const compositeScore = availableSources.length > 0
    ? Math.round(availableSources.reduce((sum, s) => sum + (s.current ?? 0), 0) / availableSources.length)
    : null;

  const allDates = new Set<string>();
  for (const src of sources) {
    for (const e of src.history) allDates.add(e.date);
  }
  const sortedDates = [...allDates].sort();
  const compositeHistory = sortedDates.map(date => {
    const vals: number[] = [];
    const contributors: string[] = [];
    for (const src of sources) {
      const entry = src.history.find(e => e.date === date);
      if (entry) { vals.push(entry.value); contributors.push(src.id); }
    }
    const avg = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    return { date, value: avg, classification: avg != null ? fgClassify(avg) : null, contributors };
  });

  res.json({
    composite: {
      score: compositeScore,
      classification: compositeScore != null ? fgClassify(compositeScore) : null,
      sourcesAvailable: availableSources.length,
      sourcesTotal: sources.length,
    },
    sources,
    compositeHistory,
    timeframe,
  });
});

// ── GET /tba/income-statement ─────────────────────────────────────────────────
router.get("/tba/income-statement", async (req, res): Promise<void> => {
  const rawPeriod = String(req.query.period ?? "month");
  const clock = requestClock(req);
  const range = requestRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }

  const trades = (await db.select().from(tradesTable)
    .where(tradesWhere(currentUser(res), range.start ?? startOfPeriod(clock, rawPeriod), range.end))).filter(isSettled);

  let grossRevenue = 0, tradingLosses = 0, tradingFees = 0, fundingFees = 0;
  let totalMarginUsed = 0, totalFundingRateCost = 0, leveragedTradeCount = 0, leverageSum = 0;
  const tradingDays = new Set<string>();
  const byExchangeMap = new Map<string, { grossPnl: number; fees: number; netPnl: number; trades: number }>();
  const byInstrumentMap = new Map<string, { grossPnl: number; fees: number; netPnl: number; trades: number }>();
  const byMonthMap = new Map<string, { revenue: number; losses: number; fees: number }>();

  for (const t of trades) {
    const gross = t.realizedPnl ?? 0;
    const fee = t.fees ?? 0;
    const day   = clock.day(t.timestamp);
    const month = day.slice(0, 7);
    const exch  = t.exchange ?? "Unknown";
    const instr = t.instrumentType ?? "Spot";

    if (gross > 0) grossRevenue += gross; else tradingLosses += gross;
    tradingFees += fee;
    tradingDays.add(day);

    const lev = t.leverage ?? 1;
    const posValue = t.positionSize * t.entryPrice;
    const margin = t.marginUsed ?? (lev > 1 ? posValue / lev : posValue);
    totalMarginUsed += margin;
    leverageSum += lev;
    if (lev > 1) leveragedTradeCount++;

    if (t.fundingRate != null) {
      const fundingCost = Math.abs(t.fundingRate) * posValue;
      totalFundingRateCost += fundingCost;
      fundingFees += fundingCost;
    }

    const em = byExchangeMap.get(exch) ?? { grossPnl: 0, fees: 0, netPnl: 0, trades: 0 };
    em.grossPnl += gross; em.fees += fee; em.netPnl += gross - fee; em.trades++;
    byExchangeMap.set(exch, em);

    const im = byInstrumentMap.get(instr) ?? { grossPnl: 0, fees: 0, netPnl: 0, trades: 0 };
    im.grossPnl += gross; im.fees += fee; im.netPnl += gross - fee; im.trades++;
    byInstrumentMap.set(instr, im);

    const mm = byMonthMap.get(month) ?? { revenue: 0, losses: 0, fees: 0 };
    if (gross > 0) mm.revenue += gross; else mm.losses += gross;
    mm.fees += fee;
    byMonthMap.set(month, mm);
  }

  const grossProfit   = grossRevenue + tradingLosses;
  const totalExpenses = tradingFees + fundingFees;
  const netPnl        = grossProfit - totalExpenses;
  const tradeCount    = trades.length;

  const monthly = Array.from(byMonthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v, net: v.revenue + v.losses - v.fees }));

  res.json({
    period: rawPeriod,
    grossRevenue,
    tradingLosses,
    grossProfit,
    tradingFees,
    fundingFees,
    otherCosts: 0,
    totalExpenses,
    netPnl,
    tradeCount,
    tradingDays: tradingDays.size,
    avgFeePerTrade: tradeCount > 0 ? tradingFees / tradeCount : 0,
    feeAsPctOfGross: Math.abs(grossProfit) > 0 ? totalExpenses / Math.abs(grossProfit) : 0,
    byExchange: Array.from(byExchangeMap.entries())
      .map(([exchange, v]) => ({ exchange, ...v }))
      .sort((a, b) => Math.abs(b.netPnl) - Math.abs(a.netPnl)),
    byInstrument: Array.from(byInstrumentMap.entries())
      .map(([type, v]) => ({ type, ...v }))
      .sort((a, b) => Math.abs(b.netPnl) - Math.abs(a.netPnl)),
    monthly,
    leverageAnalysis: {
      avgLeverage: trades.length > 0 ? Math.round((leverageSum / trades.length) * 100) / 100 : 1,
      leveragedTradeCount,
      totalMarginUsed: Math.round(totalMarginUsed * 100) / 100,
      fundingRateCosts: Math.round(totalFundingRateCost * 100) / 100,
      returnOnMargin: totalMarginUsed > 0 ? Math.round((netPnl / totalMarginUsed) * 10000) / 100 : 0,
    },
  });
});

// ── GET /tba/capital-efficiency ────────────────────────────────────────────────
router.get("/tba/capital-efficiency", async (req, res): Promise<void> => {
  const rawPeriod = String(req.query.period ?? "month");
  const since = rawPeriod === "week" ? new Date(Date.now() - 7 * 86400000) : startOfPeriod(requestClock(req), rawPeriod);

  const trades = await db.select().from(tradesTable).where(tradesWhere(currentUser(res), since, null));

  const closed = trades.filter(isSettled);

  let totalMarginUsed = 0;
  let totalPositionValue = 0;
  let leveragedTradeCount = 0;
  let leverageSum = 0;
  let totalNetPnl = 0;
  let spotPnl = 0;
  let futuresPnl = 0;
  let marginPnl = 0;

  const byLeverageBucket = new Map<string, { trades: number; netPnl: number; marginUsed: number }>();
  const byPositionSize = new Map<string, { trades: number; netPnl: number; avgEfficiency: number; totalPosValue: number }>();

  for (const t of closed) {
    const net = netOf(t);
    const lev = t.leverage ?? 1;
    const posValue = t.positionSize * t.entryPrice;
    const margin = t.marginUsed ?? (lev > 1 ? posValue / lev : posValue);

    totalNetPnl += net;
    totalPositionValue += posValue;
    totalMarginUsed += margin;
    leverageSum += lev;

    if (lev > 1) leveragedTradeCount++;

    if (t.instrumentType === "futures" || t.instrumentType === "inverse") {
      futuresPnl += net;
    } else if (lev > 1) {
      marginPnl += net;
    } else {
      spotPnl += net;
    }

    const bucketKey = lev <= 1 ? "1x" : lev <= 3 ? "2-3x" : lev <= 10 ? "4-10x" : lev <= 25 ? "11-25x" : "25x+";
    const bucket = byLeverageBucket.get(bucketKey) ?? { trades: 0, netPnl: 0, marginUsed: 0 };
    bucket.trades++;
    bucket.netPnl += net;
    bucket.marginUsed += margin;
    byLeverageBucket.set(bucketKey, bucket);

    const sizeBucket = posValue < 100 ? "<$100" : posValue < 500 ? "$100-500" : posValue < 1000 ? "$500-1K" : posValue < 5000 ? "$1K-5K" : posValue < 10000 ? "$5K-10K" : "$10K+";
    const sb = byPositionSize.get(sizeBucket) ?? { trades: 0, netPnl: 0, avgEfficiency: 0, totalPosValue: 0 };
    sb.trades++;
    sb.netPnl += net;
    sb.totalPosValue += posValue;
    byPositionSize.set(sizeBucket, sb);
  }

  const avgLeverage = closed.length > 0 ? leverageSum / closed.length : 1;
  const returnOnMargin = totalMarginUsed > 0 ? (totalNetPnl / totalMarginUsed) * 100 : 0;
  const capitalEfficiency = totalPositionValue > 0 ? (totalNetPnl / totalPositionValue) * 100 : 0;

  const leverageBucketOrder = ["1x", "2-3x", "4-10x", "11-25x", "25x+"];
  const byLeverage = leverageBucketOrder
    .filter(k => byLeverageBucket.has(k))
    .map(k => ({ bucket: k, ...byLeverageBucket.get(k)! }));

  res.json({
    period: rawPeriod,
    totalTrades: closed.length,
    leveragedTradeCount,
    totalMarginUsed: Math.round(totalMarginUsed * 100) / 100,
    totalPositionValue: Math.round(totalPositionValue * 100) / 100,
    avgLeverage: Math.round(avgLeverage * 100) / 100,
    returnOnMargin: Math.round(returnOnMargin * 100) / 100,
    capitalEfficiency: Math.round(capitalEfficiency * 10000) / 10000,
    netPnl: Math.round(totalNetPnl * 100) / 100,
    byType: {
      spot: Math.round(spotPnl * 100) / 100,
      futures: Math.round(futuresPnl * 100) / 100,
      margin: Math.round(marginPnl * 100) / 100,
    },
    byLeverage,
    byPositionSize: ["<$100", "$100-500", "$500-1K", "$1K-5K", "$5K-10K", "$10K+"]
      .filter(k => byPositionSize.has(k))
      .map(k => {
        const s = byPositionSize.get(k)!;
        return {
          bucket: k,
          trades: s.trades,
          netPnl: Math.round(s.netPnl * 100) / 100,
          totalPosValue: Math.round(s.totalPosValue * 100) / 100,
          efficiency: s.totalPosValue > 0 ? Math.round((s.netPnl / s.totalPosValue) * 10000) / 100 : 0,
        };
      }),
  });
});

// ── GET /tba/behavior/deep ─────────────────────────────────────────────────
router.get("/tba/behavior/deep", async (req, res): Promise<void> => {
  const clock = requestClock(req);
  const range = periodRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  const { period } = range;

  const trades = await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), range.start, range.end))
    .orderBy(asc(tradesTable.timestamp));

  const tagsMap = await getTagsMap(trades.map(t => t.id));
  const closed = trades.filter(isSettled);
  const pnls = closed.map(t => netOf(t));

  // ── 2. Streak Analysis ──────────────────────────────────────────────────
  const streaks: { type: "win" | "loss"; length: number; totalPnl: number; startIdx: number; endIdx: number }[] = [];
  if (pnls.length > 0) {
    let curType: "win" | "loss" = pnls[0] > 0 ? "win" : "loss";
    let curLen = 1;
    let curPnl = pnls[0];
    let startIdx = 0;
    for (let i = 1; i < pnls.length; i++) {
      const t = pnls[i] > 0 ? "win" : "loss";
      if (t === curType) {
        curLen++;
        curPnl += pnls[i];
      } else {
        streaks.push({ type: curType, length: curLen, totalPnl: curPnl, startIdx, endIdx: i - 1 });
        curType = t;
        curLen = 1;
        curPnl = pnls[i];
        startIdx = i;
      }
    }
    streaks.push({ type: curType, length: curLen, totalPnl: curPnl, startIdx, endIdx: pnls.length - 1 });
  }

  const winStreaks = streaks.filter(s => s.type === "win");
  const lossStreaks = streaks.filter(s => s.type === "loss");
  const longestWin = winStreaks.length > 0 ? Math.max(...winStreaks.map(s => s.length)) : 0;
  const longestLoss = lossStreaks.length > 0 ? Math.max(...lossStreaks.map(s => s.length)) : 0;
  const avgWinStreak = winStreaks.length > 0 ? winStreaks.reduce((s, v) => s + v.length, 0) / winStreaks.length : 0;
  const avgLossStreak = lossStreaks.length > 0 ? lossStreaks.reduce((s, v) => s + v.length, 0) / lossStreaks.length : 0;

  const pnlByStreakPosition: { position: number; avgPnl: number; count: number }[] = [];
  for (const streak of streaks) {
    for (let j = 0; j < streak.length; j++) {
      const pos = j + 1;
      const existing = pnlByStreakPosition.find(p => p.position === pos);
      const pnl = pnls[streak.startIdx + j];
      if (existing) {
        existing.avgPnl = (existing.avgPnl * existing.count + pnl) / (existing.count + 1);
        existing.count++;
      } else {
        pnlByStreakPosition.push({ position: pos, avgPnl: pnl, count: 1 });
      }
    }
  }
  pnlByStreakPosition.sort((a, b) => a.position - b.position);

  const postStreakTransitions: { fromStreak: "win" | "loss"; nextPnl: number }[] = [];
  for (const streak of streaks) {
    const nextIdx = streak.endIdx + 1;
    if (nextIdx < pnls.length) {
      postStreakTransitions.push({ fromStreak: streak.type, nextPnl: pnls[nextIdx] });
    }
  }
  const avgPnlAfterWinStreak = postStreakTransitions.filter(t => t.fromStreak === "win").length > 0
    ? postStreakTransitions.filter(t => t.fromStreak === "win").reduce((s, t) => s + t.nextPnl, 0) / postStreakTransitions.filter(t => t.fromStreak === "win").length
    : null;
  const avgPnlAfterLossStreak = postStreakTransitions.filter(t => t.fromStreak === "loss").length > 0
    ? postStreakTransitions.filter(t => t.fromStreak === "loss").reduce((s, t) => s + t.nextPnl, 0) / postStreakTransitions.filter(t => t.fromStreak === "loss").length
    : null;

  // ── 3. Emotional-P&L Correlation ───────────────────────────────────────
  const tradeDates = [...new Set(closed.map(t => clock.day(t.timestamp)))];
  const dayNotes = tradeDates.length > 0
    ? await db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, currentUser(res)), inArray(dayNotesTable.date, tradeDates)))
    : [];
  const notesByDate: Record<string, { emotionalState: string | null; sleepQuality: string | null; planFollowed: boolean | null }> = {};
  for (const n of dayNotes) {
    notesByDate[n.date] = {
      emotionalState: n.emotionalState,
      sleepQuality: n.sleepQuality,
      planFollowed: n.planFollowed,
    };
  }

  const emotionPnl: Record<string, { totalPnl: number; count: number; wins: number }> = {};
  const sleepPnl: Record<string, { totalPnl: number; count: number; wins: number }> = {};
  const planPnl: Record<string, { totalPnl: number; count: number; wins: number }> = {};

  for (const t of closed) {
    const d = clock.day(t.timestamp);
    const note = notesByDate[d];
    if (!note) continue;
    const pnl = netOf(t);
    const isWin = pnl > 0;

    if (note.emotionalState) {
      if (!emotionPnl[note.emotionalState]) emotionPnl[note.emotionalState] = { totalPnl: 0, count: 0, wins: 0 };
      emotionPnl[note.emotionalState].totalPnl += pnl;
      emotionPnl[note.emotionalState].count++;
      if (isWin) emotionPnl[note.emotionalState].wins++;
    }
    if (note.sleepQuality) {
      if (!sleepPnl[note.sleepQuality]) sleepPnl[note.sleepQuality] = { totalPnl: 0, count: 0, wins: 0 };
      sleepPnl[note.sleepQuality].totalPnl += pnl;
      sleepPnl[note.sleepQuality].count++;
      if (isWin) sleepPnl[note.sleepQuality].wins++;
    }
    if (note.planFollowed != null) {
      const key = note.planFollowed ? "followed" : "deviated";
      if (!planPnl[key]) planPnl[key] = { totalPnl: 0, count: 0, wins: 0 };
      planPnl[key].totalPnl += pnl;
      planPnl[key].count++;
      if (isWin) planPnl[key].wins++;
    }
  }

  const emotionalCorrelation = Object.entries(emotionPnl).map(([state, s]) => ({
    state,
    avgPnl: s.count > 0 ? s.totalPnl / s.count : 0,
    totalPnl: s.totalPnl,
    tradeCount: s.count,
    winRate: s.count > 0 ? s.wins / s.count : 0,
  })).sort((a, b) => b.avgPnl - a.avgPnl);

  const sleepCorrelation = Object.entries(sleepPnl).map(([quality, s]) => ({
    quality,
    avgPnl: s.count > 0 ? s.totalPnl / s.count : 0,
    totalPnl: s.totalPnl,
    tradeCount: s.count,
    winRate: s.count > 0 ? s.wins / s.count : 0,
  })).sort((a, b) => b.avgPnl - a.avgPnl);

  const planCorrelation = Object.entries(planPnl).map(([adherence, s]) => ({
    adherence,
    avgPnl: s.count > 0 ? s.totalPnl / s.count : 0,
    totalPnl: s.totalPnl,
    tradeCount: s.count,
    winRate: s.count > 0 ? s.wins / s.count : 0,
  }));

  // ── 4. Tagging Consistency ─────────────────────────────────────
  const taggedTrades = closed.filter(t => (tagsMap[t.id] ?? []).length > 0);
  const tagRate = closed.length > 0 ? taggedTrades.length / closed.length : 0;

  const weeklyTagConsistency: { week: string; tagRate: number; tradeCount: number }[] = [];
  const weekMap: Record<string, { tagged: number; total: number }> = {};
  for (const t of closed) {
    const wk = clock.weekStart(t.timestamp);
    if (!weekMap[wk]) weekMap[wk] = { tagged: 0, total: 0 };
    weekMap[wk].total++;
    if ((tagsMap[t.id] ?? []).length > 0) weekMap[wk].tagged++;
  }
  for (const [week, s] of Object.entries(weekMap)) {
    weeklyTagConsistency.push({ week, tagRate: s.total > 0 ? s.tagged / s.total : 0, tradeCount: s.total });
  }
  weeklyTagConsistency.sort((a, b) => a.week.localeCompare(b.week));

  const topTags = Object.entries(
    closed.reduce((acc, t) => {
      for (const tag of (tagsMap[t.id] ?? [])) {
        acc[tag] = (acc[tag] || 0) + 1;
      }
      return acc;
    }, {} as Record<string, number>)
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  // ── 5. Profitability-by-Hour Heatmap ────────────────────────────────────
  const dayNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const heatmapData: { day: number; dayName: string; hour: number; avgPnl: number; winRate: number; tradeCount: number }[] = [];
  const dhMap: Record<string, number[]> = {};
  for (const t of closed) {
    const d = clock.weekday(t.timestamp);
    const h = clock.hour(t.timestamp);
    const key = `${d}-${h}`;
    if (!dhMap[key]) dhMap[key] = [];
    dhMap[key].push(netOf(t));
  }
  for (const [key, ps] of Object.entries(dhMap)) {
    const [d, h] = key.split("-").map(Number);
    heatmapData.push({
      day: d,
      dayName: dayNames[d],
      hour: h,
      avgPnl: ps.reduce((s, v) => s + v, 0) / ps.length,
      winRate: ps.filter(p => p > 0).length / ps.length,
      tradeCount: ps.length,
    });
  }

  res.json({
    period,
    streakAnalysis: {
      longestWinStreak: longestWin,
      longestLossStreak: longestLoss,
      avgWinStreakLength: avgWinStreak,
      avgLossStreakLength: avgLossStreak,
      pnlByStreakPosition: pnlByStreakPosition.slice(0, 8),
      avgPnlAfterWinStreak,
      avgPnlAfterLossStreak,
      totalStreaks: streaks.length,
    },
    emotionalCorrelation: {
      byEmotion: emotionalCorrelation,
      bySleep: sleepCorrelation,
      byPlanAdherence: planCorrelation,
      journaledDays: dayNotes.length,
      coverage: closed.length > 0
        ? closed.filter(t => notesByDate[clock.day(t.timestamp)]).length / closed.length
        : 0,
    },
    strategyConsistency: {
      tagRate,
      weeklyTagConsistency,
      topTags: topTags.map(([tag, count]) => ({ tag, count })),
    },
    heatmap: heatmapData,
  });
});

// ── GET /tba/risk ───────────────────────────────────────────────────────────
router.get("/tba/risk", async (req, res): Promise<void> => {
  try {
  const clock = requestClock(req);
  const range = periodRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  const { period } = range;

  const trades = await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), range.start, range.end))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(isSettled);
  const pnls = closed.map(t => netOf(t));

  const cumulativePnl: number[] = [];
  let running = 0;
  for (const p of pnls) {
    running += p;
    cumulativePnl.push(running);
  }

  // In dollars: without the account balance, a percentage would be invented.
  // The best point starts at zero, so a loss on the first trade counts too.
  let maxDrawdown = 0;
  let peak = 0;
  const drawdownCurve = cumulativePnl.map((cumPnl, i) => {
    peak = Math.max(peak, cumPnl);
    maxDrawdown = Math.max(maxDrawdown, peak - cumPnl);
    return { trade: i + 1, drawdown: Math.round((cumPnl - peak) * 100) / 100, cumPnl };
  });
  // Keep about 100 points for the chart, always including the deepest one.
  const step = Math.max(1, Math.floor(drawdownCurve.length / 100));
  const deepest = drawdownCurve.reduce((m, p, i) => (p.drawdown < drawdownCurve[m].drawdown ? i : m), 0);

  const avgReturn = pnls.length > 0 ? pnls.reduce((s, v) => s + v, 0) / pnls.length : 0;
  const stdDev = pnls.length > 1
    ? Math.sqrt(pnls.reduce((s, v) => s + (v - avgReturn) ** 2, 0) / (pnls.length - 1))
    : 0;
  const negativeReturns = pnls.filter(p => p < avgReturn);
  const downsideDev = negativeReturns.length > 0
    ? Math.sqrt(negativeReturns.reduce((s, v) => s + (v - avgReturn) ** 2, 0) / negativeReturns.length)
    : 0;

  const riskFreeRate = 0;
  const sharpeRatio = stdDev > 0 ? (avgReturn - riskFreeRate) / stdDev : 0;
  const sortinoRatio = downsideDev > 0 ? (avgReturn - riskFreeRate) / downsideDev : 0;

  const sortedPnls = [...pnls].sort((a, b) => a - b);
  const varIndex = Math.floor(sortedPnls.length * 0.05);
  const var95 = sortedPnls.length > 0 ? sortedPnls[Math.max(0, varIndex)] : 0;
  const cvar95 = sortedPnls.length > 0
    ? sortedPnls.slice(0, Math.max(1, varIndex + 1)).reduce((s, v) => s + v, 0) / Math.max(1, varIndex + 1)
    : 0;

  const assetPnl: Record<string, { pnl: number; count: number; pct: number }> = {};
  for (const t of closed) {
    const asset = t.asset ?? t.symbol ?? "Unknown";
    if (!assetPnl[asset]) assetPnl[asset] = { pnl: 0, count: 0, pct: 0 };
    assetPnl[asset].pnl += netOf(t);
    assetPnl[asset].count++;
  }
  const totalTrades = closed.length;
  const concentration = Object.entries(assetPnl)
    .map(([asset, d]) => ({ asset, ...d, pct: totalTrades > 0 ? (d.count / totalTrades) * 100 : 0 }))
    .sort((a, b) => b.count - a.count);

  const topAsset = concentration[0];
  const concentrationRisk = topAsset && totalTrades > 0 ? topAsset.pct : 0;

  const dailyPnl: Record<string, number> = {};
  for (const t of closed) {
    const d = clock.day(t.timestamp);
    dailyPnl[d] = (dailyPnl[d] ?? 0) + netOf(t);
  }
  const dailyValues = Object.values(dailyPnl);
  const dailyAvg = dailyValues.length > 0 ? dailyValues.reduce((s, v) => s + v, 0) / dailyValues.length : 0;
  const dailyStd = dailyValues.length > 1
    ? Math.sqrt(dailyValues.reduce((s, v) => s + (v - dailyAvg) ** 2, 0) / (dailyValues.length - 1))
    : 0;
  const dailySharpe = dailyStd > 0 ? dailyAvg / dailyStd : 0;

  let maxConsecLoss = 0, curConsecLoss = 0;
  for (const p of pnls) {
    if (p < 0) { curConsecLoss++; maxConsecLoss = Math.max(maxConsecLoss, curConsecLoss); }
    else curConsecLoss = 0;
  }

  const assetDailyPnl: Record<string, Record<string, number>> = {};
  for (const t of closed) {
    const asset = t.asset ?? t.symbol ?? "Unknown";
    const d = clock.day(t.timestamp);
    if (!assetDailyPnl[asset]) assetDailyPnl[asset] = {};
    assetDailyPnl[asset][d] = (assetDailyPnl[asset][d] ?? 0) + netOf(t);
  }

  const assetNames = Object.keys(assetDailyPnl);
  const allDates = [...new Set(Object.values(assetDailyPnl).flatMap(d => Object.keys(d)))].sort();
  const correlationMatrix: { asset1: string; asset2: string; correlation: number }[] = [];

  if (assetNames.length >= 2 && allDates.length >= 3) {
    const assetVectors: Record<string, number[]> = {};
    for (const asset of assetNames) {
      assetVectors[asset] = allDates.map(d => assetDailyPnl[asset][d] ?? 0);
    }

    const pearson = (a: number[], b: number[]): number => {
      const n = a.length;
      const meanA = a.reduce((s, v) => s + v, 0) / n;
      const meanB = b.reduce((s, v) => s + v, 0) / n;
      let num = 0, denA = 0, denB = 0;
      for (let i = 0; i < n; i++) {
        const da = a[i] - meanA;
        const db = b[i] - meanB;
        num += da * db;
        denA += da * da;
        denB += db * db;
      }
      const den = Math.sqrt(denA * denB);
      return den > 0 ? num / den : 0;
    };

    for (let i = 0; i < assetNames.length; i++) {
      for (let j = i + 1; j < assetNames.length; j++) {
        const corr = pearson(assetVectors[assetNames[i]], assetVectors[assetNames[j]]);
        correlationMatrix.push({
          asset1: assetNames[i],
          asset2: assetNames[j],
          correlation: Math.round(corr * 1000) / 1000,
        });
      }
    }
    correlationMatrix.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }

  res.json({
    period,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    sharpeRatio: Math.round(sharpeRatio * 1000) / 1000,
    sortinoRatio: Math.round(sortinoRatio * 1000) / 1000,
    var95: Math.round(var95 * 100) / 100,
    cvar95: Math.round(cvar95 * 100) / 100,
    avgReturn: Math.round(avgReturn * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    dailySharpe: Math.round(dailySharpe * 1000) / 1000,
    maxConsecutiveLosses: maxConsecLoss,
    concentrationRisk: Math.round(concentrationRisk * 100) / 100,
    concentration: concentration.slice(0, 10),
    correlationMatrix: correlationMatrix.slice(0, 20),
    drawdownCurve: drawdownCurve.filter((_, i) => i % step === 0 || i === deepest || i === drawdownCurve.length - 1),
    totalTrades,
  });
  } catch (err) {
    console.error("Risk endpoint error:", err);
    res.status(500).json({ error: "Failed to compute risk metrics" });
  }
});

// ── GET /tba/trends ─────────────────────────────────────────────────────────
router.get("/tba/trends", async (req, res): Promise<void> => {
  try {
  const clock = requestClock(req);
  const range = requestRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  const since = range.start ?? new Date(Date.now() - 365 * 86400000);
  const until = range.end ?? new Date();

  const trades = await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), since, range.end))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(isSettled);

  const rollingPnl = (windowDays: number) => {
    const cutoff = new Date(until.getTime() - windowDays * 86400000);
    const rangeStart = cutoff > since ? cutoff : since;
    const filtered = closed.filter(t => t.timestamp >= rangeStart);
    const byDay: Record<string, number> = {};
    for (const t of filtered) {
      const d = clock.day(t.timestamp);
      byDay[d] = (byDay[d] ?? 0) + netOf(t);
    }
    let cum = 0;
    return Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([date, pnl]) => {
      cum += pnl;
      return { date, dailyPnl: Math.round(pnl * 100) / 100, cumulativePnl: Math.round(cum * 100) / 100 };
    });
  };

  const winRateTrend: { date: string; winRate: number; tradeCount: number }[] = [];
  const weekMap: Record<string, { wins: number; total: number }> = {};
  for (const t of closed) {
    const wk = clock.weekStart(t.timestamp);
    if (!weekMap[wk]) weekMap[wk] = { wins: 0, total: 0 };
    weekMap[wk].total++;
    if (netOf(t) > 0) weekMap[wk].wins++;
  }
  for (const [date, d] of Object.entries(weekMap).sort(([a], [b]) => a.localeCompare(b))) {
    winRateTrend.push({ date, winRate: d.total > 0 ? Math.round((d.wins / d.total) * 10000) / 100 : 0, tradeCount: d.total });
  }

  const avgSizeTrend: { date: string; avgSize: number; tradeCount: number }[] = [];
  const sizeWeekMap: Record<string, { totalSize: number; count: number }> = {};
  for (const t of closed) {
    const wk = clock.weekStart(t.timestamp);
    if (!sizeWeekMap[wk]) sizeWeekMap[wk] = { totalSize: 0, count: 0 };
    sizeWeekMap[wk].totalSize += t.positionSize * t.entryPrice;
    sizeWeekMap[wk].count++;
  }
  for (const [date, d] of Object.entries(sizeWeekMap).sort(([a], [b]) => a.localeCompare(b))) {
    avgSizeTrend.push({ date, avgSize: Math.round((d.totalSize / d.count) * 100) / 100, tradeCount: d.count });
  }

  const dowNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const dowPerformance: { day: string; dayIndex: number; avgPnl: number; winRate: number; tradeCount: number }[] = [];
  const dowMap: Record<number, { pnls: number[]; wins: number }> = {};
  for (const t of closed) {
    const dow = clock.weekday(t.timestamp);
    if (!dowMap[dow]) dowMap[dow] = { pnls: [], wins: 0 };
    const pnl = netOf(t);
    dowMap[dow].pnls.push(pnl);
    if (pnl > 0) dowMap[dow].wins++;
  }
  for (let i = 0; i < 7; i++) {
    const d = dowMap[i];
    if (d) {
      const avg = d.pnls.reduce((s, v) => s + v, 0) / d.pnls.length;
      dowPerformance.push({ day: dowNames[i], dayIndex: i, avgPnl: Math.round(avg * 100) / 100, winRate: Math.round((d.wins / d.pnls.length) * 10000) / 100, tradeCount: d.pnls.length });
    }
  }

  res.json({
    rollingPnl7d: rollingPnl(7),
    rollingPnl30d: rollingPnl(30),
    rollingPnl90d: rollingPnl(90),
    winRateTrend,
    avgSizeTrend,
    dowPerformance,
  });
  } catch (err) {
    console.error("Trends endpoint error:", err);
    res.status(500).json({ error: "Failed to compute trends" });
  }
});

// ── GET /tba/reports/summary ────────────────────────────────────────────────
router.get("/tba/reports/summary", async (req, res): Promise<void> => {
  try {
  const clock = requestClock(req);
  const range = requestRange(req, clock);
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  const since = range.start ?? new Date(Date.now() - 30 * 86400000);

  const trades = await db
    .select()
    .from(tradesTable)
    .where(tradesWhere(currentUser(res), since, range.end))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(isSettled);
  const pnls = closed.map(t => netOf(t));
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);
  const totalPnl = pnls.reduce((s, v) => s + v, 0);
  const totalFees = closed.reduce((s, t) => s + t.fees, 0);

  const byAsset: Record<string, { count: number; pnl: number; wins: number }> = {};
  for (const t of closed) {
    const asset = t.asset ?? t.symbol ?? "Unknown";
    if (!byAsset[asset]) byAsset[asset] = { count: 0, pnl: 0, wins: 0 };
    byAsset[asset].count++;
    byAsset[asset].pnl += netOf(t);
    if (netOf(t) > 0) byAsset[asset].wins++;
  }

  const byDay: Record<string, { count: number; pnl: number }> = {};
  for (const t of closed) {
    const d = clock.day(t.timestamp);
    if (!byDay[d]) byDay[d] = { count: 0, pnl: 0 };
    byDay[d].count++;
    byDay[d].pnl += netOf(t);
  }

  const dailyData = Object.entries(byDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({ date, tradeCount: d.count, pnl: Math.round(d.pnl * 100) / 100 }));

  const assetData = Object.entries(byAsset)
    .map(([asset, d]) => ({ asset, tradeCount: d.count, pnl: Math.round(d.pnl * 100) / 100, winRate: d.count > 0 ? Math.round((d.wins / d.count) * 10000) / 100 : 0 }))
    .sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl));

  const csvSafe = (val: string): string => {
    const trimmed = val.trim();
    const dangerous = /^[=+\-@\t\r]/;
    const needsPrefix = dangerous.test(trimmed);
    const safe = needsPrefix ? "'" + trimmed : trimmed;
    if (safe.includes(",") || safe.includes('"') || safe.includes("\n"))
      return '"' + safe.replace(/"/g, '""') + '"';
    return safe;
  };
  const csvRows = [
    ["Date","Symbol","Direction","Entry","Exit","Size","Fees","Realized PnL","Net PnL"].join(","),
    ...closed.map(t => [
      csvSafe(clock.day(t.timestamp)),
      csvSafe(t.symbol ?? ""),
      csvSafe(t.direction),
      String(Number(t.entryPrice.toPrecision(8))),
      t.exitPrice == null ? "" : String(Number(t.exitPrice.toPrecision(8))),
      String(Number(t.positionSize.toPrecision(8))),
      t.fees.toFixed(4),
      (t.realizedPnl ?? 0).toFixed(4),
      netOf(t).toFixed(4),
    ].join(","))
  ].join("\n");

  res.json({
    from: clock.day(since),
    to: clock.day(range.end ? new Date(range.end.getTime() - 1) : new Date()),
    totalTrades: closed.length,
    totalPnl: Math.round(totalPnl * 100) / 100,
    totalFees: Math.round(totalFees * 100) / 100,
    winRate: closed.length > 0 ? Math.round((wins.length / closed.length) * 10000) / 100 : 0,
    avgWinner: wins.length > 0 ? Math.round((wins.reduce((s, v) => s + v, 0) / wins.length) * 100) / 100 : 0,
    avgLoser: losses.length > 0 ? Math.round((Math.abs(losses.reduce((s, v) => s + v, 0) / losses.length)) * 100) / 100 : 0,
    tradingDays: Object.keys(byDay).length,
    bestDay: dailyData.length > 0 ? dailyData.reduce((b, d) => d.pnl > b.pnl ? d : b).pnl : 0,
    worstDay: dailyData.length > 0 ? dailyData.reduce((w, d) => d.pnl < w.pnl ? d : w).pnl : 0,
    byAsset: assetData,
    dailyData,
    csv: csvRows,
  });
  } catch (err) {
    console.error("Reports endpoint error:", err);
    res.status(500).json({ error: "Failed to generate report" });
  }
});

// ── GET /tba/news ───────────────────────────────────────────────────────────
router.get("/tba/news", async (_req, res): Promise<void> => {
  let activeAssets: string[] = [];
  try {
    const recentTrades = await db
      .select({ asset: tradesTable.asset, symbol: tradesTable.symbol })
      .from(tradesTable)
      .where(and(eq(tradesTable.userId, currentUser(res)), gte(tradesTable.timestamp, new Date(Date.now() - 90 * 86400000))));

    activeAssets = [...new Set(recentTrades.map(t => (t.asset ?? t.symbol ?? "").toUpperCase().replace(/USDT$|USD$|BUSD$|PERP$/i, "")).filter(Boolean))];
  } catch { /* proceed with empty assets */ }

  try {
    const response = await fetch("https://min-api.cryptocompare.com/data/v2/news/?lang=EN&sortOrder=popular");
    if (!response.ok) throw new Error("upstream error");
    const data = await response.json() as { Data?: Array<{ id: string; title: string; body: string; url: string; imageurl: string; source: string; published_on: number; categories: string }> };

    const allArticles = (data.Data ?? []).map(a => {
      const cats = a.categories?.split("|").filter(Boolean) ?? [];
      const titleUpper = a.title.toUpperCase();
      const bodyUpper = a.body.toUpperCase();

      const matchedAssets = activeAssets.filter(asset =>
        titleUpper.includes(asset) || bodyUpper.includes(asset) || cats.some(c => c.toUpperCase() === asset)
      );
      const isRelevant = matchedAssets.length > 0;

      const positiveWords = ["surge","rally","bullish","gain","rise","soar","jump","high","record","breakout","adoption","upgrade"];
      const negativeWords = ["crash","drop","fall","bear","decline","plunge","hack","exploit","ban","fraud","lawsuit","loss","dump","fear"];
      const textLower = (a.title + " " + a.body).toLowerCase();
      const posScore = positiveWords.filter(w => textLower.includes(w)).length;
      const negScore = negativeWords.filter(w => textLower.includes(w)).length;
      const sentiment: "positive" | "negative" | "neutral" = posScore > negScore ? "positive" : negScore > posScore ? "negative" : "neutral";

      return {
        id: a.id,
        title: a.title,
        body: a.body.substring(0, 200) + (a.body.length > 200 ? "…" : ""),
        url: a.url,
        imageUrl: a.imageurl,
        source: a.source,
        publishedAt: new Date(a.published_on * 1000).toISOString(),
        categories: cats,
        sentiment,
        isRelevant,
        matchedAssets,
      };
    });

    const relevant = allArticles.filter(a => a.isRelevant);
    const other = allArticles.filter(a => !a.isRelevant);
    const articles = [...relevant, ...other].slice(0, 30);

    res.json({ articles, activeAssets, fetchedAt: new Date().toISOString() });
  } catch {
    res.json({ articles: [], activeAssets, fetchedAt: new Date().toISOString(), error: "Unable to fetch news at this time" });
  }
});

// ── GET /tba/fundamentals ───────────────────────────────────────────────────
router.get("/tba/fundamentals", async (_req, res): Promise<void> => {
  try {
    const [globalRes, btcRes, ethRes, gasRes] = await Promise.all([
      fetch("https://api.coingecko.com/api/v3/global"),
      fetch("https://api.coingecko.com/api/v3/coins/bitcoin?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=true"),
      fetch("https://api.coingecko.com/api/v3/coins/ethereum?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=true"),
      fetch("https://api.etherscan.io/api?module=gastracker&action=gasoracle"),
    ]);

    let globalData: { total_market_cap?: Record<string, number>; market_cap_change_percentage_24h_usd?: number; total_volume?: Record<string, number>; market_cap_percentage?: Record<string, number>; active_cryptocurrencies?: number } = {};
    if (globalRes.ok) {
      const raw = await globalRes.json() as { data?: typeof globalData };
      globalData = raw.data ?? {};
    }

    let btcData: { market_data?: { current_price?: Record<string, number>; price_change_percentage_24h?: number; market_cap?: Record<string, number> }; market_cap_rank?: number } = {};
    if (btcRes.ok) btcData = await btcRes.json() as typeof btcData;

    let ethData: { market_data?: { current_price?: Record<string, number>; price_change_percentage_24h?: number } } = {};
    if (ethRes.ok) ethData = await ethRes.json() as typeof ethData;

    let gasData: { result?: { SafeGasPrice?: string; ProposeGasPrice?: string; FastGasPrice?: string } } = {};
    try { if (gasRes.ok) gasData = await gasRes.json() as typeof gasData; } catch { /* gas is best effort */ }

    const btcDominance = globalData.market_cap_percentage?.btc ?? 0;
    const ethDominance = globalData.market_cap_percentage?.eth ?? 0;
    const totalMarketCap = globalData.total_market_cap?.usd ?? 0;
    const totalVolume24h = globalData.total_volume?.usd ?? 0;
    const marketCapChange24h = globalData.market_cap_change_percentage_24h_usd ?? 0;

    const macroEvents = upcomingEvents(new Date(), 60);

    res.json({
      overview: {
        totalMarketCap,
        totalVolume24h,
        marketCapChange24h: Math.round(marketCapChange24h * 100) / 100,
        activeCryptos: globalData.active_cryptocurrencies ?? 0,
        btcDominance: Math.round(btcDominance * 100) / 100,
        ethDominance: Math.round(ethDominance * 100) / 100,
      },
      btc: {
        price: btcData.market_data?.current_price?.usd ?? 0,
        change24h: Math.round((btcData.market_data?.price_change_percentage_24h ?? 0) * 100) / 100,
        marketCap: btcData.market_data?.market_cap?.usd ?? 0,
      },
      eth: {
        price: ethData.market_data?.current_price?.usd ?? 0,
        change24h: Math.round((ethData.market_data?.price_change_percentage_24h ?? 0) * 100) / 100,
      },
      gas: {
        safe: gasData.result?.SafeGasPrice ? parseInt(gasData.result.SafeGasPrice) : null,
        standard: gasData.result?.ProposeGasPrice ? parseInt(gasData.result.ProposeGasPrice) : null,
        fast: gasData.result?.FastGasPrice ? parseInt(gasData.result.FastGasPrice) : null,
      },
      macroEvents,
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    res.status(502).json({ error: "Failed to fetch market data" });
  }
});

export default router;

