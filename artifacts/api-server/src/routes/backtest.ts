import { Router, type IRouter } from "express";
import { runBacktest, warmupDays, type BacktestParams, type Candle } from "../lib/backtest-engine";

const router: IRouter = Router();

function parseBacktestParams(q: Record<string, unknown>): BacktestParams | { error: string } {
  const symbol = typeof q.symbol === "string" ? q.symbol.toUpperCase() : "BTCUSDT";
  if (!/^[A-Z0-9]{5,20}$/.test(symbol)) return { error: "Unknown symbol." };
  const strategy = q.strategy === "rsi_mean_revert" ? "rsi_mean_revert" : "sma_crossover";
  const fastPeriod = Math.max(2, Math.min(50, parseInt(String(q.fastPeriod ?? "10")) || 10));
  const slowPeriod = Math.max(5, Math.min(200, parseInt(String(q.slowPeriod ?? "30")) || 30));
  const initialCapital = Math.max(100, Math.min(1_000_000, parseFloat(String(q.initialCapital ?? "10000")) || 10000));
  const days = Math.max(30, Math.min(365, parseInt(String(q.days ?? "90")) || 90));
  if (fastPeriod >= slowPeriod && strategy === "sma_crossover") {
    return { error: "The fast period must be shorter than the slow period." };
  }
  return { symbol, strategy, fastPeriod, slowPeriod, initialCapital, days };
}

/** Daily candles of finished days only. Today's price is still moving. */
async function fetchCandles(symbol: string, count: number): Promise<Candle[]> {
  try {
    const resp = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&limit=${count + 1}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!resp.ok) return [];
    const raw = await resp.json() as [number, string, string, string, string, string, number][];
    return raw.filter(k => k[6] < Date.now()).slice(-count).map(k => ({ time: k[0], close: Number(k[4]) }));
  } catch {
    return [];
  }
}

router.get("/backtest", async (req, res): Promise<void> => {
  const params = parseBacktestParams(req.query as Record<string, unknown>);
  if ("error" in params) { res.status(400).json({ error: params.error }); return; }

  const warmup = warmupDays(params);
  const candles = await fetchCandles(params.symbol, params.days + warmup);
  if (candles.length === 0) { res.status(502).json({ error: "Price history is not available right now. Please try again." }); return; }
  if (candles.length < warmup + 10) { res.status(422).json({ error: "This symbol does not have enough price history for these settings." }); return; }

  res.json({
    params,
    ...runBacktest(candles, params),
    disclaimer: "Backtesting uses past data and does not guarantee future results. This is for educational purposes only, not financial advice.",
  });
});

export default router;
