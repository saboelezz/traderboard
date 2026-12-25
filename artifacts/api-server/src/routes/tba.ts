import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { eq, and, gte, lt, desc, asc, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { currentUser } from "../middlewares/requireUser";
import { requestClock, requestRange, startOfPeriod } from "../lib/user-time";
import { isSettled, netPnl as netOf } from "../lib/trade-result";
import { CURRENCIES, dailyRates } from "../lib/fx-rates";
import { readNews } from "../lib/news";

/** The calendar, single days, tags, notes, Behaviour, Risk and the Strategy & Assets page are answered in Python (artifacts/api-python). */
const router: IRouter = Router();

// ── helpers ──────────────────────────────────────────────────────────────────

/** The customer's trades from `start` up to, but not including, `end`. */
function tradesWhere(userId: string, start: Date | null, end: Date | null) {
  const conditions: SQL[] = [eq(tradesTable.userId, userId)];
  if (start) conditions.push(gte(tradesTable.timestamp, start));
  if (end) conditions.push(lt(tradesTable.timestamp, end));
  return and(...conditions);
}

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

// ── GET /tba/fx?cur=&from=&to= ───────────────────────────────────────────────
/** Units of a display currency per dollar for each day in the range, to convert trade results. */
router.get("/tba/fx", async (req, res): Promise<void> => {
  const cur = String(req.query.cur ?? "USD").toUpperCase();
  const from = String(req.query.from ?? ""), to = String(req.query.to ?? "");
  const info = CURRENCIES.find(c => c.code === cur);
  if (!info || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    res.status(400).json({ error: "Give cur, from and to (YYYY-MM-DD)" }); return;
  }
  try {
    const rates = await dailyRates(cur, from, to);
    res.json({ cur, decimals: info.decimals, rates });
  } catch {
    res.status(503).json({ error: "Rates for this currency can't be read right now" });
  }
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
    // Funding is part of a trade's result; here it has a line of its own.
    const gross = (t.realizedPnl ?? 0) - t.funding;
    const fee = (t.fees ?? 0) - t.funding;
    const day   = clock.day(t.timestamp);
    const month = day.slice(0, 7);
    const exch  = t.exchange ?? "Unknown";
    const instr = t.instrumentType ?? "Spot";

    if (gross > 0) grossRevenue += gross; else tradingLosses += gross;
    tradingFees += t.fees ?? 0;
    fundingFees -= t.funding;
    totalFundingRateCost -= t.funding;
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

// ── GET /tba/news ───────────────────────────────────────────────────────────
const newsLang = z.enum(["en", "ar", "tr", "es", "zh", "ru", "ko"]).catch("en");

router.get("/tba/news", async (req, res): Promise<void> => {
  const lang = newsLang.parse(req.query["lang"]);
  const recentTrades = await db
    .select({ asset: tradesTable.asset, symbol: tradesTable.symbol })
    .from(tradesTable)
    .where(and(eq(tradesTable.userId, currentUser(res)), gte(tradesTable.timestamp, new Date(Date.now() - 90 * 86400000))))
    .catch(() => []);
  const activeAssets = [...new Set(recentTrades.map(t => (t.asset ?? t.symbol ?? "").toUpperCase().replace(/USDT$|USD$|BUSD$|PERP$/i, "")).filter(Boolean))];
  const { articles, ...about } = await readNews(lang, activeAssets);
  if (articles.length === 0) { res.status(502).json({ error: "No news source answered" }); return; }
  res.json({ articles, ...about, activeAssets, now: Date.now() });
});

export default router;

