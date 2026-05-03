import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, TrendingUp, Clock, BrainCircuit, Zap, Timer, BarChart2, Activity } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, CartesianGrid, ReferenceLine,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/* ── Fear & Greed ─────────────────────────────────────────────────────── */
interface FearGreedEntry {
  value: string;
  value_classification: string;
  timestamp: string;
}
interface FearGreedResponse { data: FearGreedEntry[] }

const FG_COLOR = (v: number) =>
  v >= 75 ? "#f97316" : v >= 55 ? "#facc15" : v >= 45 ? "#a3a3a3" : v >= 25 ? "#60a5fa" : "#3b82f6";

const FG_LABEL_COLOR = (cls: string) => ({
  "Extreme Fear": "text-blue-400",
  Fear: "text-sky-400",
  Neutral: "text-gray-400",
  Greed: "text-yellow-400",
  "Extreme Greed": "text-orange-400",
})[cls] ?? "text-foreground";

function FearGreedWidget() {
  const { data, isLoading } = useQuery<FearGreedResponse>({
    queryKey: ["fear-greed"],
    queryFn: () => fetch("/api/tba/fear-greed?limit=30").then(r => r.json()),
    staleTime: 3_600_000,
  });

  if (isLoading) return <Skeleton className="h-36 w-full rounded-xl" />;
  if (!data?.data?.length) return null;

  const current = data.data[0];
  const score = parseInt(current.value, 10);
  const chartData = [...data.data].reverse().map((d) => ({
    ts: new Date(parseInt(d.timestamp, 10) * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    value: parseInt(d.value, 10),
    cls: d.value_classification,
  }));

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/20">
        <Activity className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Crypto Fear & Greed Index</h2>
        <span className="ms-auto text-[10px] text-muted-foreground">alternative.me · 30 days</span>
      </div>
      <div className="flex items-stretch gap-0 divide-x divide-border">
        {/* Current score */}
        <div className="flex flex-col items-center justify-center px-6 py-4 min-w-[120px] gap-1">
          <span className="text-4xl font-black" style={{ color: FG_COLOR(score) }}>{score}</span>
          <span className={`text-xs font-semibold ${FG_LABEL_COLOR(current.value_classification)}`}>
            {current.value_classification}
          </span>
          <span className="text-[10px] text-muted-foreground mt-1">Today</span>
        </div>
        {/* Chart */}
        <div className="flex-1 px-2 py-3">
          <ResponsiveContainer width="100%" height={100}>
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="ts" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} width={24} />
              <ReferenceLine y={50} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" strokeWidth={0.8} />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as typeof chartData[number];
                  return (
                    <div className="bg-popover border border-border rounded-lg px-2.5 py-1.5 text-[10px] shadow-lg space-y-0.5">
                      <p className="text-muted-foreground">{label}</p>
                      <p className="font-bold" style={{ color: FG_COLOR(d.value) }}>{d.value} — {d.cls}</p>
                    </div>
                  );
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#60a5fa"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {/* Scale legend */}
        <div className="hidden md:flex flex-col justify-center px-4 py-3 gap-1.5 text-[10px]">
          {[
            { label: "Extreme Greed", color: "#f97316" },
            { label: "Greed",         color: "#facc15" },
            { label: "Neutral",       color: "#a3a3a3" },
            { label: "Fear",          color: "#60a5fa" },
            { label: "Extreme Fear",  color: "#3b82f6" },
          ].map(item => (
            <div key={item.label} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full inline-block" style={{ background: item.color }} />
              <span className="text-muted-foreground">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── types ────────────────────────────────────────────────────────────── */
type UIPeriod = "7d" | "30d" | "3m" | "1y" | "all";
type ApiPeriod = "week" | "month" | "quarter" | "year" | "all";

const UI_TO_API: Record<UIPeriod, ApiPeriod> = {
  "7d": "week", "30d": "month", "3m": "quarter", "1y": "year", "all": "all",
};

interface HourlySlot {
  hour: number;
  tradeCount: number;
  avgPnl: number;
  totalPnl: number;
  winRate: number;
}

interface BehaviorData {
  period: string;
  overallScore: number;
  metrics: {
    winRate: number; profitFactor: number; expectancy: number;
    avgWinner: number; avgLoser: number;
    avgHoldingWinnerHours: number; avgHoldingLoserHours: number;
    tradesPerDay: number; postLossSizeIncrease: number;
    revengeTradeRate: number; overtradingScore: number;
  };
  tagStats: { tag: string; tradeCount: number; totalPnl: number; avgPnl: number; winRate: number; pnlImpact: string }[];
  patterns: { id: string; label: string; severity: "critical" | "warning" | "positive"; value: string; description?: string; recommendation?: string }[];
  hourlyBreakdown?: HourlySlot[];
  bestPerformingHour: number | null;
  worstPerformingHour: number | null;
}

/* ── helpers ──────────────────────────────────────────────────────────── */

function formatHour(h: number) {
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:00 ${ampm}`;
}

/* ── Hourly chart ─────────────────────────────────────────────────────── */
function HourlyChart({ breakdown }: { breakdown: HourlySlot[] }) {
  const { t } = useI18n();
  const chartData = Array.from({ length: 24 }, (_, h) => {
    const slot = breakdown.find(s => s.hour === h);
    return {
      label: `${h}`,
      avgPnl: slot?.avgPnl ?? 0,
      trades: slot?.tradeCount ?? 0,
      hasData: !!slot,
    };
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <BarChart2 className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.hourly")}</h2>
      </div>
      <div className="bg-card border border-border rounded-xl p-4 space-y-2">
        <p className="text-xs text-muted-foreground">{t("behavior.hourlyNote")}</p>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              interval={2}
              tickFormatter={v => `${v}h`}
            />
            <YAxis
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={v => `$${v.toFixed(0)}`}
              width={42}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as typeof chartData[number];
                if (!d.hasData) return null;
                return (
                  <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-lg space-y-1">
                    <p className="font-medium">{formatHour(Number(d.label))}</p>
                    <p className={d.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}>
                      {t("behavior.avgPnl")}: {d.avgPnl >= 0 ? "+" : ""}{d.avgPnl.toFixed(2)}
                    </p>
                    <p className="text-muted-foreground">{d.trades} {t("behavior.tradesLabel")}</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="avgPnl" radius={[3, 3, 0, 0]} maxBarSize={18}>
              {chartData.map((entry, i) => (
                <Cell
                  key={i}
                  fill={!entry.hasData ? "hsl(var(--border))" : entry.avgPnl >= 0 ? "hsl(180 60% 50%)" : "hsl(0 65% 55%)"}
                  opacity={!entry.hasData ? 0.3 : 1}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        {/* Peak / Danger chips */}
        <div className="flex flex-wrap gap-2 pt-1">
          {breakdown.length > 0 && (() => {
            const sorted = [...breakdown].sort((a, b) => b.avgPnl - a.avgPnl);
            const best = sorted[0];
            const worst = sorted[sorted.length - 1];
            return (
              <>
                {best && (
                  <span className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                    <Zap className="h-3 w-3" /> {t("behavior.peak")}: {formatHour(best.hour)}
                  </span>
                )}
                {worst && worst.hour !== best?.hour && (
                  <span className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400">
                    <Clock className="h-3 w-3" /> {t("behavior.danger")}: {formatHour(worst.hour)}
                  </span>
                )}
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

/* ── Avg hold time ────────────────────────────────────────────────────── */
function HoldTimeCards({ winner, loser }: { winner: number; loser: number }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Timer className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.holdTime")}</h2>
      </div>
      <p className="text-xs text-muted-foreground -mt-1">{t("behavior.holdNote")}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.winHold")}</p>
          <p className="text-2xl font-bold text-cyan-400">
            {winner > 0 ? winner.toFixed(1) : "—"}<span className="text-sm font-normal ms-1">{t("behavior.hours")}</span>
          </p>
          <p className="text-xs text-muted-foreground">{t("behavior.winners")}</p>
        </div>
        <div className="bg-rose-500/5 border border-rose-500/20 rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.lossHold")}</p>
          <p className="text-2xl font-bold text-rose-400">
            {loser > 0 ? loser.toFixed(1) : "—"}<span className="text-sm font-normal ms-1">{t("behavior.hours")}</span>
          </p>
          <p className="text-xs text-muted-foreground">{t("behavior.losers")}</p>
        </div>
      </div>
    </div>
  );
}

/* ── Signal bar ───────────────────────────────────────────────────────── */
function SignalBar({ label, value, suffix = "", prefix = "", bad = false, good = false, raw = false }: {
  label: string; value: number; suffix?: string; prefix?: string; bad?: boolean; good?: boolean; raw?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 space-y-1 ${bad ? "bg-rose-500/5 border-rose-500/20" : good ? "bg-cyan-500/5 border-cyan-500/20" : "bg-card border-border"}`}>
      <p className="text-xs text-muted-foreground font-medium">{label}</p>
      <p className={`text-2xl font-bold ${bad ? "text-rose-400" : good ? "text-cyan-400" : "text-foreground"}`}>
        {prefix}{raw ? value.toFixed(2) : value.toFixed(1)}{suffix}
      </p>
    </div>
  );
}

/* ── Tag label ────────────────────────────────────────────────────────── */
function tagBehaviorLabel(winRate: number, avgPnl: number, t: (k: string) => string) {
  if (winRate >= 55 && avgPnl > 0) return { label: t("behavior.edgeAmplifier"), cls: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20" };
  if (winRate < 45 || avgPnl < 0) return { label: t("behavior.costlyHabit"), cls: "text-rose-400 bg-rose-500/10 border-rose-500/20" };
  return { label: t("behavior.neutral"), cls: "text-muted-foreground bg-muted/20 border-border" };
}

/* ── Main page ────────────────────────────────────────────────────────── */
export default function Behavior() {
  const [period, setPeriod] = useState<UIPeriod>("30d");
  const { t } = useI18n();

  const apiPeriod = UI_TO_API[period];

  const { data, isLoading } = useQuery<BehaviorData>({
    queryKey: ["behavior", apiPeriod],
    queryFn: () => fetch(`/api/tba/behavior?period=${apiPeriod}`).then(r => r.json()),
  });

  const PERIODS: UIPeriod[] = ["7d", "30d", "3m", "1y", "all"];

  return (
    <div className="space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("behavior.title")}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t("behavior.subtitle")}</p>
        </div>
        {/* Period filter */}
        <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1 self-start md:self-auto">
          {PERIODS.map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                period === p
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t("behavior.periods." + p)}
            </button>
          ))}
        </div>
      </div>

      <FearGreedWidget />

      {isLoading ? (
        <div className="space-y-6">
          <Skeleton className="h-36 w-full" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
          <Skeleton className="h-48 w-full" />
        </div>
      ) : data ? (
        <>
          {/* Behavioral Report */}
          <div className="bg-card border border-primary/20 rounded-xl p-6 space-y-4 relative overflow-hidden">
            <div className="absolute top-0 end-0 w-48 h-48 rounded-full bg-primary/5 blur-3xl pointer-events-none" />
            <div className="flex items-start gap-3 relative z-10">
              <div className="mt-1 p-2 rounded-lg bg-primary/10 shrink-0">
                <BrainCircuit className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-base font-semibold">{t("behavior.report")}</h2>
                  <div className={`px-2 py-0.5 rounded text-xs font-bold border ${
                    data.overallScore >= 75 ? "text-cyan-400 bg-cyan-500/10 border-cyan-500/20"
                    : data.overallScore >= 50 ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
                    : "text-rose-400 bg-rose-500/10 border-rose-500/20"
                  }`}>
                    {data.overallScore}/100
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {buildNarrative(data)}
                </p>
              </div>
            </div>
            {(data.bestPerformingHour != null || data.worstPerformingHour != null) && (
              <div className="flex flex-wrap gap-3 pt-2 border-t border-border/50 relative z-10">
                {data.bestPerformingHour != null && (
                  <span className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                    <Zap className="h-3.5 w-3.5" /> {t("behavior.peak")}: {formatHour(data.bestPerformingHour)}
                  </span>
                )}
                {data.worstPerformingHour != null && (
                  <span className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400">
                    <Clock className="h-3.5 w-3.5" /> {t("behavior.danger")}: {formatHour(data.worstPerformingHour)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 24-Hour Activity */}
          {data.hourlyBreakdown && data.hourlyBreakdown.length > 0 && (
            <HourlyChart breakdown={data.hourlyBreakdown} />
          )}

          {/* Avg Hold Time */}
          <HoldTimeCards
            winner={data.metrics.avgHoldingWinnerHours}
            loser={data.metrics.avgHoldingLoserHours}
          />

          {/* Detected Patterns */}
          {data.patterns.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {t("behavior.patterns")}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.patterns.map(pattern => (
                  <div
                    key={pattern.id}
                    className={`rounded-xl border p-5 space-y-3 ${
                      pattern.severity === "critical" ? "bg-rose-500/5 border-rose-500/20"
                      : pattern.severity === "warning" ? "bg-amber-500/5 border-amber-500/20"
                      : "bg-cyan-500/5 border-cyan-500/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {pattern.severity === "critical" && <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />}
                        {pattern.severity === "warning" && <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />}
                        {pattern.severity === "positive" && <TrendingUp className="h-4 w-4 text-cyan-400 shrink-0" />}
                        <span className="font-semibold text-sm">{pattern.label}</span>
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-xs ${
                          pattern.severity === "critical" ? "border-rose-500/40 text-rose-400"
                          : pattern.severity === "warning" ? "border-amber-500/40 text-amber-400"
                          : "border-cyan-500/40 text-cyan-400"
                        }`}
                      >
                        {pattern.value}
                      </Badge>
                    </div>
                    {pattern.description && (
                      <p className="text-sm text-muted-foreground leading-relaxed">{pattern.description}</p>
                    )}
                    {pattern.recommendation && (
                      <p className="text-xs text-foreground/70 pt-2 border-t border-border/40">→ {pattern.recommendation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tag Attribution */}
          {data.tagStats.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {t("behavior.tagAttribution")}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.tagStats.map(stat => {
                  const { label, cls } = tagBehaviorLabel(stat.winRate, stat.avgPnl, t);
                  return (
                    <div key={stat.tag} className="bg-card border border-border rounded-xl p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary" className="font-medium">{stat.tag}</Badge>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${cls}`}>{label}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-center text-xs">
                        <div>
                          <p className="text-lg font-bold leading-none">{stat.tradeCount}</p>
                          <p className="text-muted-foreground mt-0.5">{t("behavior.tradesLabel")}</p>
                        </div>
                        <div>
                          <p className="text-lg font-bold leading-none">{(stat.winRate * 100).toFixed(0)}%</p>
                          <p className="text-muted-foreground mt-0.5">{t("behavior.winRateLabel")}</p>
                        </div>
                        <div>
                          <p className={`text-lg font-bold leading-none ${stat.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                            ${stat.avgPnl.toFixed(0)}
                          </p>
                          <p className="text-muted-foreground mt-0.5">{t("behavior.avgPnl")}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Discipline Signals */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {t("behavior.signals")}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SignalBar label={t("behavior.revenge")} value={data.metrics.revengeTradeRate * 100} suffix="%" bad={data.metrics.revengeTradeRate > 0.15} />
              <SignalBar label={t("behavior.overtrading")} value={data.metrics.overtradingScore} raw bad={data.metrics.overtradingScore > 60} />
              <SignalBar label={t("behavior.profitFactor")} value={data.metrics.profitFactor} raw good={data.metrics.profitFactor >= 1.5} />
              <SignalBar label={t("behavior.expectancy")} value={data.metrics.expectancy} prefix="$" raw good={data.metrics.expectancy > 0} />
            </div>
          </div>
        </>
      ) : (
        <div className="text-center py-20 text-muted-foreground text-sm">{t("behavior.noData")}</div>
      )}
    </div>
  );
}

/* ── narrative builder ────────────────────────────────────────────────── */
function buildNarrative(data: BehaviorData): string {
  const { metrics, overallScore } = data;
  const parts: string[] = [];

  if (overallScore >= 75) {
    parts.push(`Your behavior this period shows strong discipline — a ${overallScore}/100 score driven by consistent execution.`);
  } else if (overallScore >= 50) {
    parts.push(`Your behavior this period is mixed at ${overallScore}/100, showing promise but with identifiable patterns holding you back.`);
  } else {
    parts.push(`Your behavior this period scored ${overallScore}/100, flagging several psychological patterns that are reducing your edge.`);
  }

  if (metrics.revengeTradeRate > 0.15) {
    parts.push(`Revenge trading appears in ${(metrics.revengeTradeRate * 100).toFixed(0)}% of your sessions — a significant edge leak.`);
  }
  if (metrics.overtradingScore > 60) {
    parts.push(`Your overtrading score is ${metrics.overtradingScore.toFixed(0)}/100, suggesting volume is masking selectivity.`);
  }
  if (metrics.profitFactor >= 1.5) {
    parts.push(`Your profit factor of ${metrics.profitFactor.toFixed(2)}x shows a real statistical edge when you execute with discipline.`);
  }

  return parts.join(" ");
}
