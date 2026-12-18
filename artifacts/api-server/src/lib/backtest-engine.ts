export interface Candle { time: number; close: number }

export interface BacktestParams {
  symbol: string;
  strategy: "sma_crossover" | "rsi_mean_revert";
  fastPeriod: number;
  slowPeriod: number;
  initialCapital: number;
  days: number;
}

const FEE_RATE = 0.001; // 0.1% of each buy and each sell

/** Days of earlier prices the strategy needs before it can give its first signal. */
export const warmupDays = (p: Pick<BacktestParams, "strategy" | "fastPeriod" | "slowPeriod">) =>
  p.strategy === "sma_crossover" ? p.slowPeriod : p.fastPeriod;

function sma(prices: number[], period: number, i: number): number {
  let sum = 0;
  for (let k = i - period + 1; k <= i; k++) sum += prices[k];
  return sum / period;
}

function rsi(prices: number[], period: number, i: number): number {
  let gains = 0, losses = 0;
  for (let k = i - period + 1; k <= i; k++) {
    const change = prices[k] - prices[k - 1];
    if (change > 0) gains += change; else losses -= change;
  }
  return losses === 0 ? (gains === 0 ? 50 : 100) : 100 - 100 / (1 + gains / losses);
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Trades the last `days` candles. Older candles only feed the averages, so the strategy can
 * act from the first day and is compared with buy and hold over the same days.
 */
export function runBacktest(candles: Candle[], p: BacktestParams) {
  const closes = candles.map(c => c.close);
  const first = Math.max(warmupDays(p), candles.length - p.days);
  const equity: { date: string; equity: number; price: number }[] = [];
  const trades: { date: string; action: "buy" | "sell"; price: number; pnl: number | null }[] = [];

  let cash = p.initialCapital, units = 0, invested = 0;
  let peak = p.initialCapital, maxDrawdown = 0, wins = 0, losses = 0, fees = 0;

  for (let i = first; i < candles.length; i++) {
    const price = closes[i];
    const date = new Date(candles[i].time).toISOString().slice(0, 10);

    let signal: "buy" | "sell" | null = null;
    if (p.strategy === "sma_crossover") {
      const before = sma(closes, p.fastPeriod, i - 1) - sma(closes, p.slowPeriod, i - 1);
      const now = sma(closes, p.fastPeriod, i) - sma(closes, p.slowPeriod, i);
      if (before <= 0 && now > 0) signal = "buy";
      if (before >= 0 && now < 0) signal = "sell";
    } else {
      const r = rsi(closes, p.fastPeriod, i);
      if (r < 30) signal = "buy";
      if (r > 70) signal = "sell";
    }

    if (signal === "buy" && units === 0) {
      const fee = cash * FEE_RATE;
      fees += fee;
      invested = cash;
      units = (cash - fee) / price;
      cash = 0;
      trades.push({ date, action: "buy", price, pnl: null });
    } else if (signal === "sell" && units > 0) {
      const fee = units * price * FEE_RATE;
      fees += fee;
      cash = units * price - fee;
      units = 0;
      const pnl = cash - invested; // after both fees
      if (pnl > 0) wins++; else losses++;
      trades.push({ date, action: "sell", price, pnl: round(pnl) });
    }

    const value = cash + units * price;
    peak = Math.max(peak, value);
    maxDrawdown = Math.max(maxDrawdown, ((peak - value) / peak) * 100);
    equity.push({ date, equity: round(value), price });
  }

  const final = cash + units * closes[closes.length - 1];
  const returns = equity.slice(1).map((e, i) => e.equity / equity[i].equity - 1);
  const mean = returns.reduce((s, r) => s + r, 0) / (returns.length || 1);
  const spread = Math.sqrt(returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length || 1));
  const completed = wins + losses;

  return {
    summary: {
      finalEquity: round(final),
      totalReturn: round((final / p.initialCapital - 1) * 100),
      buyHoldReturn: round((closes[closes.length - 1] / closes[first] - 1) * 100),
      totalPnl: round(final - p.initialCapital),
      totalFees: round(fees),
      maxDrawdownPct: round(maxDrawdown),
      // Null means there is nothing to measure, which is not the same as zero.
      sharpeRatio: trades.length > 0 && spread > 0 ? round((mean / spread) * Math.sqrt(365)) : null,
      winRate: completed > 0 ? round((wins / completed) * 100) : null,
      totalTrades: completed,
      wins,
      losses,
      stillOpen: units > 0,
      entered: trades.length > 0,
      days: equity.length,
    },
    equityCurve: equity,
    trades,
  };
}
