import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { GetInsightsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/insights", async (_req, res): Promise<void> => {
  const allTrades = await db.select().from(tradesTable);
  const closedTrades = allTrades.filter((t) => !t.isOpen && t.realizedPnl != null);

  const insights: {
    id: string;
    type: string;
    severity: string;
    title: string;
    description: string;
    metric?: string;
    metricValue?: string;
  }[] = [];

  if (closedTrades.length === 0) {
    insights.push({
      id: "no-data",
      type: "behavior",
      severity: "info",
      title: "No closed trades yet",
      description: "Import your trade history or add trades manually to start seeing personalized insights.",
    });
  } else {
    const wins = closedTrades.filter((t) => (t.realizedPnl ?? 0) > 0);
    const losses = closedTrades.filter((t) => (t.realizedPnl ?? 0) < 0);
    const winRate = (wins.length / closedTrades.length) * 100;
    const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + (t.realizedPnl ?? 0), 0) / wins.length : 0;
    const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + (t.realizedPnl ?? 0), 0) / losses.length) : 0;

    insights.push({
      id: "win-rate",
      type: "trend",
      severity: winRate >= 50 ? "positive" : "warning",
      title: `Win rate: ${winRate.toFixed(1)}%`,
      description:
        winRate >= 60
          ? "Strong win rate. Keep consistent with your strategy."
          : winRate >= 50
          ? "Slightly above breakeven. Consider reviewing your entry criteria."
          : "Win rate below 50%. Focus on high-probability setups or tighten stop losses.",
      metric: "Win Rate",
      metricValue: `${winRate.toFixed(1)}%`,
    });

    if (avgWin > 0 && avgLoss > 0) {
      const rr = avgWin / avgLoss;
      insights.push({
        id: "risk-reward",
        type: "behavior",
        severity: rr >= 1.5 ? "positive" : rr >= 1 ? "info" : "warning",
        title: `Risk/reward ratio: ${rr.toFixed(2)}`,
        description:
          rr >= 2
            ? "Excellent risk/reward ratio. Your winners significantly outpace your losers."
            : rr >= 1.5
            ? "Good risk/reward ratio. You are letting winners run and cutting losses."
            : rr >= 1
            ? "Average win barely exceeds average loss. Look for higher reward setups."
            : "Average loss exceeds average win. Consider tightening stop losses or holding winners longer.",
        metric: "Avg Win / Avg Loss",
        metricValue: `${rr.toFixed(2)}x`,
      });
    }

    const totalFees = closedTrades.reduce((s, t) => s + (t.fees ?? 0), 0);
    const totalPnl = closedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
    if (totalPnl !== 0) {
      const feePct = Math.abs(totalFees / Math.abs(totalPnl)) * 100;
      if (feePct > 10) {
        insights.push({
          id: "high-fees",
          type: "risk",
          severity: "warning",
          title: "High fee ratio detected",
          description: `Fees represent ${feePct.toFixed(1)}% of your gross PnL. Consider reducing trade frequency or using lower-fee exchanges.`,
          metric: "Fees / Gross PnL",
          metricValue: `${feePct.toFixed(1)}%`,
        });
      }
    }

    // Check for futures funding costs
    const futuresTrades = closedTrades.filter((t) => t.instrumentType === "futures" && t.fundingRate != null);
    if (futuresTrades.length > 0) {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const recentFutures = futuresTrades.filter((t) => new Date(t.timestamp) >= weekAgo);
      const twoWeeksAgo = new Date();
      twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
      const prevFutures = futuresTrades.filter(
        (t) => new Date(t.timestamp) >= twoWeeksAgo && new Date(t.timestamp) < weekAgo
      );

      if (recentFutures.length > 0 && prevFutures.length > 0) {
        const recentFundingCost = recentFutures.reduce(
          (s, t) => s + Math.abs((t.fundingRate ?? 0)) * t.positionSize * t.entryPrice,
          0
        );
        const prevFundingCost = prevFutures.reduce(
          (s, t) => s + Math.abs((t.fundingRate ?? 0)) * t.positionSize * t.entryPrice,
          0
        );
        if (prevFundingCost > 0) {
          const changePct = ((recentFundingCost - prevFundingCost) / prevFundingCost) * 100;
          if (changePct > 10) {
            insights.push({
              id: "funding-increase",
              type: "risk",
              severity: "warning",
              title: `Average funding cost increased ${changePct.toFixed(0)}% this week`,
              description:
                "Your futures funding costs are rising. Consider reducing leveraged position sizes or timing entries at lower funding rates.",
              metric: "Funding Cost Change",
              metricValue: `+${changePct.toFixed(0)}%`,
            });
          }
        }
      }
    }

    // Behavioral: closing losers faster than winners
    if (wins.length >= 3 && losses.length >= 3) {
      insights.push({
        id: "disposition-effect",
        type: "behavior",
        severity: "info",
        title: "Review your exit strategy",
        description:
          "Track whether you close losing trades faster than winning ones. The 'disposition effect' — holding losers too long and selling winners too early — is one of the most common trading mistakes. Compare your average hold time across wins vs losses.",
      });
    }

    if (closedTrades.length >= 5) {
      const exchangeBreakdown: Record<string, number> = {};
      for (const t of closedTrades) {
        exchangeBreakdown[t.exchange] = (exchangeBreakdown[t.exchange] ?? 0) + (t.realizedPnl ?? 0);
      }
      const bestExchange = Object.entries(exchangeBreakdown).sort(([, a], [, b]) => b - a)[0];
      if (bestExchange) {
        insights.push({
          id: "best-exchange",
          type: "opportunity",
          severity: "positive",
          title: `Best performance on ${bestExchange[0].charAt(0).toUpperCase() + bestExchange[0].slice(1)}`,
          description: `Your realized PnL is strongest on ${bestExchange[0]}. Consider concentrating activity where you perform best.`,
          metric: "PnL on best exchange",
          metricValue: `$${bestExchange[1].toFixed(2)}`,
        });
      }
    }
  }

  res.json(
    GetInsightsResponse.parse({
      insights,
      generatedAt: new Date().toISOString(),
    })
  );
});

export default router;
