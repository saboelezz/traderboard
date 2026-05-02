import { useState } from "react";
import { useGetTbaBehavior, GetTbaBehaviorPeriod } from "@workspace/api-client-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, TrendingUp, Clock, BrainCircuit, Zap } from "lucide-react";

function buildNarrative(data: NonNullable<ReturnType<typeof useGetTbaBehavior>["data"]>): string {
  const { metrics, patterns, overallScore, bestPerformingHour, worstPerformingHour } = data;
  const parts: string[] = [];

  if (overallScore >= 75) {
    parts.push(`Your behavior this period shows strong discipline — a ${overallScore}/100 score driven by consistent execution.`);
  } else if (overallScore >= 50) {
    parts.push(`Your behavior this period is mixed at ${overallScore}/100, showing promise but with identifiable patterns holding you back.`);
  } else {
    parts.push(`Your behavior this period scored ${overallScore}/100, flagging several psychological patterns that are reducing your edge.`);
  }

  if (metrics.revengeTradeRate > 15) {
    parts.push(`Revenge trading appears in ${metrics.revengeTradeRate.toFixed(0)}% of your sessions — a significant edge leak that compounds losses emotionally.`);
  }

  if (metrics.overtradingScore > 60) {
    parts.push(`Your overtrading score is ${metrics.overtradingScore.toFixed(0)}/100, suggesting volume is masking selectivity.`);
  }

  if (metrics.profitFactor >= 1.5) {
    parts.push(`When you do trade with discipline, your profit factor of ${metrics.profitFactor.toFixed(2)} shows a real statistical edge.`);
  }

  if (bestPerformingHour != null && worstPerformingHour != null) {
    const best = formatHour(bestPerformingHour);
    const worst = formatHour(worstPerformingHour);
    parts.push(`Your sharpest execution happens around ${best}. The ${worst} window is when discipline breaks down most frequently.`);
  }

  return parts.join(" ");
}

function formatHour(hour: number) {
  const ampm = hour >= 12 ? "PM" : "AM";
  const h = hour % 12 || 12;
  return `${h}:00 ${ampm}`;
}

function tagBehaviorLabel(winRate: number, avgPnl: number): { label: string; cls: string } {
  if (winRate >= 55 && avgPnl > 0) return { label: "Edge amplifier", cls: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20" };
  if (winRate < 45 || avgPnl < 0) return { label: "Costly habit", cls: "text-rose-400 bg-rose-500/10 border-rose-500/20" };
  return { label: "Neutral", cls: "text-muted-foreground bg-muted/20 border-border" };
}

export default function Behavior() {
  const [period, setPeriod] = useState<GetTbaBehaviorPeriod>("month");
  const { data, isLoading } = useGetTbaBehavior({ period });

  return (
    <div className="space-y-8 pb-20">
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Behavior Engine</h1>
          <p className="text-muted-foreground text-sm mt-1">Your psychological edge — identified, measured, and actionable.</p>
        </div>
        <Tabs value={period} onValueChange={v => setPeriod(v as GetTbaBehaviorPeriod)}>
          <TabsList>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="quarter">Quarter</TabsTrigger>
            <TabsTrigger value="all">All Time</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <Skeleton className="h-32 w-full" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        </div>
      ) : data ? (
        <>
          {/* Behavioral Narrative */}
          <div className="bg-card border border-primary/20 rounded-xl p-6 space-y-4 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 rounded-full bg-primary/5 blur-3xl pointer-events-none" />
            <div className="flex items-start gap-3 relative z-10">
              <div className="mt-1 p-2 rounded-lg bg-primary/10">
                <BrainCircuit className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold">Behavioral Report</h2>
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
                  <div className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                    <Zap className="h-3.5 w-3.5" />
                    Peak: {formatHour(data.bestPerformingHour)}
                  </div>
                )}
                {data.worstPerformingHour != null && (
                  <div className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400">
                    <Clock className="h-3.5 w-3.5" />
                    Danger: {formatHour(data.worstPerformingHour)}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Detected Patterns */}
          {data.patterns.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Detected Patterns
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.patterns.map(pattern => (
                  <div
                    key={pattern.id}
                    className={`rounded-xl border p-5 space-y-3 ${
                      pattern.severity === "critical"
                        ? "bg-rose-500/5 border-rose-500/20"
                        : pattern.severity === "warning"
                        ? "bg-amber-500/5 border-amber-500/20"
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
                      <p className="text-xs text-foreground/70 pt-2 border-t border-border/40">
                        → {pattern.recommendation}
                      </p>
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
                Tag Attribution
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.tagStats.map(stat => {
                  const { label, cls } = tagBehaviorLabel(stat.winRate, stat.avgPnl);
                  return (
                    <div key={stat.tag} className="bg-card border border-border rounded-xl p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary" className="font-medium">{stat.tag}</Badge>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${cls}`}>{label}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-center text-xs">
                        <div>
                          <p className="text-lg font-bold leading-none">{stat.tradeCount}</p>
                          <p className="text-muted-foreground mt-0.5">trades</p>
                        </div>
                        <div>
                          <p className="text-lg font-bold leading-none">{stat.winRate.toFixed(0)}%</p>
                          <p className="text-muted-foreground mt-0.5">win rate</p>
                        </div>
                        <div>
                          <p className={`text-lg font-bold leading-none ${stat.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                            ${stat.avgPnl.toFixed(0)}
                          </p>
                          <p className="text-muted-foreground mt-0.5">avg P&L</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Discipline Metrics — secondary, not the lead */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Discipline Signals
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SignalBar label="Revenge Rate" value={data.metrics.revengeTradeRate} suffix="%" bad={data.metrics.revengeTradeRate > 15} />
              <SignalBar label="Overtrading" value={data.metrics.overtradingScore} suffix="" bad={data.metrics.overtradingScore > 60} raw />
              <SignalBar label="Profit Factor" value={data.metrics.profitFactor} suffix="" good={data.metrics.profitFactor >= 1.5} raw />
              <SignalBar label="Expectancy" value={data.metrics.expectancy} suffix="" prefix="$" good={data.metrics.expectancy > 0} raw />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function SignalBar({
  label,
  value,
  suffix = "",
  prefix = "",
  bad = false,
  good = false,
  raw = false,
}: {
  label: string;
  value: number;
  suffix?: string;
  prefix?: string;
  bad?: boolean;
  good?: boolean;
  raw?: boolean;
}) {
  const display = raw ? value.toFixed(2) : value.toFixed(1);
  return (
    <div className={`rounded-xl border p-4 space-y-1 ${
      bad ? "bg-rose-500/5 border-rose-500/20"
      : good ? "bg-cyan-500/5 border-cyan-500/20"
      : "bg-card border-border"
    }`}>
      <p className="text-xs text-muted-foreground font-medium">{label}</p>
      <p className={`text-2xl font-bold ${bad ? "text-rose-400" : good ? "text-cyan-400" : "text-foreground"}`}>
        {prefix}{display}{suffix}
      </p>
    </div>
  );
}
