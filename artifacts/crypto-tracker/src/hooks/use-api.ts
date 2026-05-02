import { useQuery, useMutation } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch<T>(path: string, opts?: RequestInit): Promise<T> {
  const r = await fetch(`${BASE}/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!r.ok) throw new Error(`API error ${r.status}`);
  return r.json() as Promise<T>;
}

// ---- Types ----

export interface RiskSummary {
  totalEquity: number;
  maxDrawdownPct: number;
  currentDrawdownPct: number;
  sharpeRatio: number;
  dailyVolatility: number;
  var95Daily: number;
  leverageExposure: number;
  fundingCost7d: number;
  fundingCost30d: number;
  largestSingleLoss: number;
  largestSingleWin: number;
  openPositionsCount: number;
}

export interface RiskData {
  summary: RiskSummary;
  equityCurve: { date: string; equity: number; drawdown: number }[];
  concentration: { asset: string; value: number; pct: number }[];
  exchangeBreakdown: { exchange: string; pnl: number; fees: number; trades: number }[];
  instrumentBreakdown: { type: string; pnl: number; trades: number }[];
}

export interface BacktestSummary {
  finalEquity: number;
  totalReturn: number;
  buyHoldReturn: number;
  totalPnl: number;
  totalFees: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRate: number;
  totalTrades: number;
  wins: number;
  losses: number;
}

export interface BacktestData {
  params: { symbol: string; strategy: string; fastPeriod: number; slowPeriod: number; initialCapital: number; days: number };
  summary: BacktestSummary;
  equityCurve: { date: string; equity: number; price: number }[];
  trades: { date: string; action: "buy" | "sell"; price: number; pnl: number }[];
  disclaimer: string;
}

export interface DiagnosticsData {
  server: { uptimeMs: number; uptimeHuman: string; nodeVersion: string; memoryUsedMb: number; memoryHeapMb: number; checkedAt: string };
  database: { status: string; latencyMs: number | null; lastTradeAt: string | null };
  exchanges: { name: string; endpoint: string; status: string; latencyMs: number | null; dataType: string }[];
  dataQuality: { metric: string; status: string; note: string }[];
}

// ---- Hooks ----

export function useRisk() {
  return useQuery<RiskData>({
    queryKey: ["risk"],
    queryFn: () => apiFetch("/risk"),
    staleTime: 30000,
  });
}

export interface BacktestParams {
  symbol?: string;
  strategy?: string;
  fastPeriod?: number;
  slowPeriod?: number;
  initialCapital?: number;
  days?: number;
}

export function useBacktest(params: BacktestParams, enabled = false) {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v != null)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  return useQuery<BacktestData>({
    queryKey: ["backtest", params],
    queryFn: () => apiFetch(`/backtest?${qs}`),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
}

export function useDiagnostics() {
  return useQuery<DiagnosticsData>({
    queryKey: ["diagnostics"],
    queryFn: () => apiFetch("/diagnostics"),
    staleTime: 10000,
    refetchInterval: 30000,
  });
}
