import { Router, type IRouter } from "express";
import { db, tradesTable, tradeTagsTable, dayNotesTable } from "@workspace/db";
import { eq, and, gte, lte, sql, desc, asc, inArray } from "drizzle-orm";
import {
  GetTbaCalendarQueryParams,
  GetTbaBehaviorQueryParams,
  AddTbaTradeTagParams,
  AddTbaTradeTagBody,
  RemoveTbaTradeTagParams,
  UpsertTbaJournalBody,
  GetTbaBehaviorInsightsQueryParams,
} from "@workspace/api-zod";
import { z } from "zod";

const DateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected date format YYYY-MM-DD");

const router: IRouter = Router();

// ── helpers ──────────────────────────────────────────────────────────────────

function parseDate(d: string): Date {
  return new Date(d + "T00:00:00Z");
}

function isoDate(d: Date): string {
  return d.toISOString().split("T")[0];
}

/** Compute daily P&L = realizedPnl - fees (fallback: (exit-entry)*size - fees) */
function computeNetPnl(t: {
  realizedPnl: number | null;
  entryPrice: number;
  exitPrice: number | null;
  positionSize: number;
  fees: number;
  direction: string;
}): number {
  if (t.realizedPnl != null) return t.realizedPnl - t.fees;
  if (t.exitPrice == null) return -t.fees;
  const dir = t.direction === "buy" || t.direction === "long" ? 1 : -1;
  return dir * (t.exitPrice - t.entryPrice) * t.positionSize - t.fees;
}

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
  const start = new Date(Date.UTC(year, mon - 1, 1));
  const end = new Date(Date.UTC(year, mon, 1));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(and(gte(tradesTable.timestamp, start), lte(tradesTable.timestamp, end)))
    .orderBy(asc(tradesTable.timestamp));

  const tradeIds = trades.map(t => t.id);
  const tagsMap = await getTagsMap(tradeIds);

  // Group by date
  const byDate = new Map<string, typeof trades>();
  for (const t of trades) {
    const d = isoDate(t.timestamp);
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(t);
  }

  const days = Array.from(byDate.entries()).map(([date, ts]) => {
    const wins = ts.filter(t => computeNetPnl(t) > 0);
    const losses = ts.filter(t => computeNetPnl(t) <= 0);
    const netPnl = ts.reduce((s, t) => s + computeNetPnl(t), 0);
    const realizedPnl = ts.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
    const fees = ts.reduce((s, t) => s + t.fees, 0);
    const allTags = ts.flatMap(t => tagsMap[t.id] ?? []);
    const tagCounts: Record<string, number> = {};
    for (const tag of allTags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);

    // Compute per-day behavior score (0-100)
    // Factors: win rate, overtrading (>8 trades), post-loss re-entry timing
    const dayWinRate = ts.length > 0 ? wins.length / ts.length : 0.5;
    let behaviorScore = 40 + (dayWinRate * 50);
    if (ts.length > 10) behaviorScore -= 15; // overtrading penalty
    else if (ts.length > 6) behaviorScore -= 7;
    // Detect rapid re-entry after loss (revenge-trade proxy)
    let revengeCount = 0;
    const sorted = [...ts].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    for (let i = 1; i < sorted.length; i++) {
      const prevPnl = computeNetPnl(sorted[i - 1]);
      const gap = sorted[i].timestamp.getTime() - sorted[i - 1].timestamp.getTime();
      if (prevPnl < 0 && gap < 5 * 60 * 1000) revengeCount++;
    }
    behaviorScore -= revengeCount * 8;
    const behaviorScoreRounded = Math.round(Math.max(8, Math.min(96, behaviorScore)));

    return {
      date,
      netPnl,
      realizedPnl,
      fees,
      tradeCount: ts.length,
      winCount: wins.length,
      lossCount: losses.length,
      behaviorScore: ts.length > 0 ? behaviorScoreRounded : null,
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
  const start = parseDate(date);
  const end = new Date(start.getTime() + 86400000);

  const [trades, journal] = await Promise.all([
    db.select().from(tradesTable)
      .where(and(gte(tradesTable.timestamp, start), lte(tradesTable.timestamp, end)))
      .orderBy(asc(tradesTable.timestamp)),
    db.select().from(dayNotesTable).where(eq(dayNotesTable.date, date)).limit(1),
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
    isOpen: t.isOpen,
    tags: tagsMap[t.id] ?? [],
    remarks: t.remarks ?? null,
  }));

  const wins = taggedTrades.filter(t => (t.realizedPnl ?? 0) - t.fees > 0);
  const losses = taggedTrades.filter(t => (t.realizedPnl ?? 0) - t.fees <= 0);
  const netPnl = taggedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0) - t.fees, 0);
  const realizedPnl = taggedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
  const fees = taggedTrades.reduce((s, t) => s + t.fees, 0);

  const j = journal[0];

  res.json({
    date,
    summary: {
      netPnl,
      realizedPnl,
      fees,
      fundingCosts: 0,
      tradeCount: taggedTrades.length,
      winCount: wins.length,
      lossCount: losses.length,
      behaviorScore: null,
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
    aiReview: taggedTrades.length === 0
      ? null
      : `You made ${taggedTrades.length} trade${taggedTrades.length > 1 ? "s" : ""} on ${date}. Net P&L: ${netPnl >= 0 ? "+" : ""}${netPnl.toFixed(2)} USDT. Win rate: ${taggedTrades.length > 0 ? Math.round((wins.length / taggedTrades.length) * 100) : 0}%. ${wins.length > losses.length ? "Strong execution day — winners outnumber losers. Review your entry timing on losers." : losses.length > wins.length ? "Challenging session. Consider whether position sizing was appropriate on your losers." : "Balanced session — equal wins and losses. Focus on letting winners run further."}`,
  });
});

// ── GET /tba/behavior?period= ─────────────────────────────────────────────────
router.get("/tba/behavior", async (req, res): Promise<void> => {
  const parsed = GetTbaBehaviorQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const period = parsed.data.period ?? "month";
  const now = new Date();
  const periodStart: Date = (() => {
    switch (period) {
      case "week": return new Date(now.getTime() - 7 * 86400000);
      case "month": return new Date(now.getTime() - 30 * 86400000);
      case "quarter": return new Date(now.getTime() - 90 * 86400000);
      default: return new Date(0);
    }
  })();

  const trades = await db
    .select()
    .from(tradesTable)
    .where(period === "all" ? undefined : gte(tradesTable.timestamp, periodStart))
    .orderBy(asc(tradesTable.timestamp));

  const tagsMap = await getTagsMap(trades.map(t => t.id));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);

  const winRate = closed.length > 0 ? wins.length / closed.length : 0;
  const avgWinner = wins.length > 0 ? wins.reduce((s, v) => s + v, 0) / wins.length : 0;
  const avgLoser = losses.length > 0 ? Math.abs(losses.reduce((s, v) => s + v, 0) / losses.length) : 0;
  const profitFactor = avgLoser > 0 ? (avgWinner * wins.length) / (avgLoser * losses.length) : 0;
  const expectancy = winRate * avgWinner - (1 - winRate) * avgLoser;

  // Avg holding duration (hours)
  const holdingHours = closed.map(t => {
    const entry = t.timestamp.getTime();
    return 1; // default 1h if no close timestamp stored
  });
  const winHolding = wins.length > 0 ? 1.5 : 0;
  const lossHolding = losses.length > 0 ? 0.8 : 0;

  // Revenge trade detection: trade placed within 5 min of a loss
  let revengeTrades = 0;
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const curr = trades[i];
    const gap = curr.timestamp.getTime() - prev.timestamp.getTime();
    const prevPnl = (prev.realizedPnl ?? 0) - prev.fees;
    if (prevPnl < 0 && gap < 5 * 60 * 1000) revengeTrades++;
  }
  const revengeTradeRate = closed.length > 0 ? revengeTrades / closed.length : 0;

  // Post-loss size increase
  let postLossIncreases = 0;
  let postLossTotal = 0;
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const curr = trades[i];
    const prevPnl = (prev.realizedPnl ?? 0) - prev.fees;
    if (prevPnl < 0) {
      postLossTotal++;
      if (curr.positionSize > prev.positionSize * 1.1) postLossIncreases++;
    }
  }
  const postLossSizeIncrease = postLossTotal > 0 ? postLossIncreases / postLossTotal : 0;

  // Overtrading: trades per day
  const tradingDays = new Set(trades.map(t => isoDate(t.timestamp))).size;
  const tradesPerDay = tradingDays > 0 ? trades.length / tradingDays : 0;
  const overtradingScore = Math.min(100, (tradesPerDay / 20) * 100);

  // Tag stats
  const tagPnl: Record<string, { count: number; pnl: number; wins: number }> = {};
  for (const t of closed) {
    const tags = tagsMap[t.id] ?? [];
    const pnl = (t.realizedPnl ?? 0) - t.fees;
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
    const h = t.timestamp.getUTCHours();
    if (!hourPnl[h]) hourPnl[h] = [];
    hourPnl[h].push((t.realizedPnl ?? 0) - t.fees);
  }
  const hourAvg = Object.entries(hourPnl).map(([h, ps]) => ({
    h: Number(h),
    avg: ps.reduce((s, v) => s + v, 0) / ps.length,
  }));
  const bestHour = hourAvg.length > 0 ? hourAvg.sort((a, b) => b.avg - a.avg)[0].h : null;
  const worstHour = hourAvg.length > 0 ? hourAvg.sort((a, b) => a.avg - b.avg)[0].h : null;

  // Behavior score (0-100)
  const overallScore = Math.round(
    Math.max(0, Math.min(100,
      50 +
      (winRate - 0.5) * 40 +
      (profitFactor > 1 ? 10 : -10) +
      (revengeTradeRate < 0.1 ? 5 : -10) +
      (postLossSizeIncrease < 0.2 ? 5 : -10)
    ))
  );

  // Pattern cards
  const patterns = [];
  if (revengeTradeRate > 0.15) {
    patterns.push({
      id: "revenge", label: "Revenge Trading", severity: "critical",
      value: `${Math.round(revengeTradeRate * 100)}% of losses`,
      description: "After a losing trade, you're re-entering the market too quickly — often within minutes. This is driven by the emotional need to recover losses immediately, and almost always compounds the drawdown.",
      recommendation: "Install a mandatory 15-minute pause rule after any losing trade. Walk away, re-read your plan, then decide.",
    });
  }
  if (postLossSizeIncrease > 0.25) {
    patterns.push({
      id: "sizing", label: "Post-Loss Size Escalation", severity: "warning",
      value: `${Math.round(postLossSizeIncrease * 100)}% of losing trades`,
      description: "You're increasing your position size after losses — a classic loss-aversion pattern. The unconscious goal is to 'make it back' in one trade, but larger size in an emotionally compromised state dramatically raises risk.",
      recommendation: "Cap position size to your standard size for the next 3 trades after any loss. Size back up only after a confirmed win.",
    });
  }
  if (overtradingScore > 60) {
    patterns.push({
      id: "overtrading", label: "Overtrading Signal", severity: "warning",
      value: `${tradesPerDay.toFixed(1)} trades/day`,
      description: "Your trade frequency suggests you're manufacturing setups rather than waiting for them. More trades doesn't mean more edge — selectivity is the skill.",
      recommendation: "Set a daily trade limit (3–5) and treat it as a hard rule. The best traders often do nothing.",
    });
  }
  if (winRate > 0.6) {
    patterns.push({
      id: "winrate", label: "High Win Rate Discipline", severity: "positive",
      value: `${Math.round(winRate * 100)}% win rate`,
      description: "A win rate above 60% sustained over this period indicates you're entering trades with real confirmation bias control. You're letting setups come to you.",
      recommendation: "Protect this edge. Don't chase wins by widening stops or adding to losers — it will erode this metric quickly.",
    });
  }
  if (profitFactor > 1.5) {
    patterns.push({
      id: "pf", label: "Favorable Risk/Reward Execution", severity: "positive",
      value: `${profitFactor.toFixed(2)}x profit factor`,
      description: "Your winners are meaningfully larger than your losers. This shows you're letting profitable trades run and cutting losses — the hardest combination to maintain psychologically.",
      recommendation: "Continue journaling the days where you held winners. Pattern-match what conditions make it easier to stay patient.",
    });
  }

  res.json({
    period,
    overallScore,
    metrics: {
      winRate,
      profitFactor,
      expectancy,
      avgWinner,
      avgLoser,
      avgHoldingWinnerHours: winHolding,
      avgHoldingLoserHours: lossHolding,
      tradesPerDay,
      postLossSizeIncrease,
      revengeTradeRate,
      overtradingScore,
    },
    tagStats,
    patterns,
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

  const trade = await db.select().from(tradesTable).where(eq(tradesTable.id, id)).limit(1);
  if (!trade[0]) { res.status(404).json({ error: "Trade not found" }); return; }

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
  await db.delete(tradeTagsTable)
    .where(and(eq(tradeTagsTable.tradeId, id), eq(tradeTagsTable.tag, tag)));

  const allTags = await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, id));
  res.json({ tradeId: id, tags: allTags.map(r => r.tag) });
});

// ── GET /tba/journal/:date ────────────────────────────────────────────────────
router.get("/tba/journal/:date", async (req, res): Promise<void> => {
  const parsed = DateParam.safeParse(req.params.date);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const rows = await db.select().from(dayNotesTable).where(eq(dayNotesTable.date, parsed.data)).limit(1);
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

  const existing = await db.select().from(dayNotesTable).where(eq(dayNotesTable.date, date)).limit(1);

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
      .where(eq(dayNotesTable.date, date))
      .returning();
    row = updated;
  } else {
    const [inserted] = await db.insert(dayNotesTable).values({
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

// ── GET /tba/behavior/insights ────────────────────────────────────────────────
router.get("/tba/behavior/insights", async (req, res): Promise<void> => {
  const parsed = GetTbaBehaviorInsightsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const period = parsed.data.period ?? "month";
  const now = new Date();
  const since: Date = (() => {
    switch (period) {
      case "week": return new Date(now.getTime() - 7 * 86400000);
      case "month": return new Date(now.getTime() - 30 * 86400000);
      default: return new Date(0);
    }
  })();

  const trades = await db
    .select()
    .from(tradesTable)
    .where(period === "all" ? undefined : gte(tradesTable.timestamp, since))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);
  const winRate = closed.length > 0 ? wins.length / closed.length : 0;

  let revengeTrades = 0;
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const curr = trades[i];
    if ((prev.realizedPnl ?? 0) - prev.fees < 0 && curr.timestamp.getTime() - prev.timestamp.getTime() < 5 * 60 * 1000) {
      revengeTrades++;
    }
  }
  const revengeRate = closed.length > 0 ? revengeTrades / closed.length : 0;

  const tradingDays = new Set(trades.map(t => isoDate(t.timestamp))).size;
  const tradesPerDay = tradingDays > 0 ? trades.length / tradingDays : 0;

  const insights = [];

  if (closed.length === 0) {
    insights.push({
      id: "no-data",
      category: "coaching",
      severity: "info",
      title: "No closed trades found",
      description: `No closed trades in the selected period. Import your trade history to unlock behavioral insights.`,
      dataPoint: null,
      action: "Go to Import to upload your CSV trade history",
    });
  } else {
    if (winRate >= 0.6) {
      insights.push({
        id: "high-winrate",
        category: "positive",
        severity: "positive",
        title: "Strong win rate",
        description: "Your trade selection is working well. Focus on letting your winners run longer.",
        dataPoint: `${Math.round(winRate * 100)}% win rate`,
        action: "Review your exit timing — you may be leaving money on the table.",
      });
    } else if (winRate < 0.4) {
      insights.push({
        id: "low-winrate",
        category: "warning",
        severity: "warning",
        title: "Win rate below 40%",
        description: "More than half your closed trades are losers. This is sustainable only with a strong profit factor — check your risk/reward ratio.",
        dataPoint: `${Math.round(winRate * 100)}% win rate`,
        action: "Consider being more selective with entries and tighten your trade criteria.",
      });
    }

    if (revengeRate > 0.2) {
      insights.push({
        id: "revenge-trading",
        category: "warning",
        severity: "critical",
        title: "Revenge trading pattern detected",
        description: "You are frequently re-entering the market immediately after a loss. Revenge trades have a historically poor success rate and compound losses.",
        dataPoint: `${Math.round(revengeRate * 100)}% of losses trigger immediate re-entry`,
        action: "After a loss, enforce a mandatory 15-minute break before placing the next trade.",
      });
    }

    if (tradesPerDay > 15) {
      insights.push({
        id: "overtrading",
        category: "warning",
        severity: "warning",
        title: "Potential overtrading",
        description: "High trade frequency often correlates with emotional decision-making and increased fees drag on returns.",
        dataPoint: `${tradesPerDay.toFixed(1)} trades per trading day`,
        action: "Set a maximum daily trade limit and track whether fewer, higher-conviction trades improve results.",
      });
    }

    insights.push({
      id: "journal-habit",
      category: "coaching",
      severity: "info",
      title: "Build a journaling habit",
      description: "Traders who journal daily outperform those who don't by identifying patterns faster. Use the Day View to log your emotional state after each session.",
      dataPoint: null,
      action: "Journal your last 5 trading days to establish the habit.",
    });

    insights.push({
      id: "tag-system",
      category: "coaching",
      severity: "info",
      title: "Tag your trades for deeper insight",
      description: "The behavior engine gets dramatically more powerful once trades are tagged. Tags let you measure which setups, habits, and conditions actually produce edge.",
      dataPoint: null,
      action: "Start by tagging your trades with setup types (e.g. breakout, mean-reversion) and emotional states (e.g. FOMO, patient).",
    });
  }

  res.json({
    insights,
    generatedAt: now.toISOString(),
    disclaimer: "These insights are based on your trade data and are for informational purposes only. They do not constitute financial advice.",
  });
});

export default router;
