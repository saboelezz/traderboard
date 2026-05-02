import { useState } from "react";
import { Link } from "wouter";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  eachDayOfInterval, isToday,
} from "date-fns";
import { ChevronLeft, ChevronRight, BrainCircuit, Flame, AlertCircle, TrendingUp } from "lucide-react";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type CalView = "score" | "pnl";

function behaviorColor(score: number | null | undefined) {
  if (score == null) return "bg-muted/20 border-border";
  if (score >= 75) return "bg-cyan-500/10 border-cyan-500/40";
  if (score >= 55) return "bg-amber-500/10 border-amber-500/30";
  return "bg-rose-500/10 border-rose-500/30";
}
function behaviorText(score: number | null | undefined) {
  if (score == null) return "text-muted-foreground";
  if (score >= 75) return "text-cyan-400";
  if (score >= 55) return "text-amber-400";
  return "text-rose-400";
}
function behaviorLabel(score: number | null | undefined) {
  if (score == null) return "";
  if (score >= 75) return "disciplined";
  if (score >= 55) return "mixed";
  return "reactive";
}
function pnlColor(pnl: number) {
  return pnl > 0 ? "bg-emerald-500/10 border-emerald-500/40" : pnl < 0 ? "bg-rose-500/10 border-rose-500/30" : "bg-muted/20 border-border";
}
function pnlText(pnl: number) {
  return pnl > 0 ? "text-emerald-400" : pnl < 0 ? "text-rose-400" : "text-muted-foreground";
}
function fmt$(n: number) {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  return (n < 0 ? "-$" : "$") + s;
}

export default function Dashboard() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calView, setCalView] = useState<CalView>("score");
  const monthStr = format(currentDate, "yyyy-MM");

  const { data: calendarData, isLoading: isLoadingCalendar } = useGetTbaCalendar({ month: monthStr });
  const { data: insightsData, isLoading: isLoadingInsights } = useGetTbaBehaviorInsights({ period: "month" });

  const nextMonth = () => setCurrentDate(d => addMonths(d, 1));
  const prevMonth = () => setCurrentDate(d => subMonths(d, 1));

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPad = monthStart.getDay();

  const tradingDays = calendarData?.days.filter(d => d.tradeCount > 0) ?? [];
  const avgScore = tradingDays.length
    ? Math.round(tradingDays.reduce((s, d) => s + (d.behaviorScore ?? 50), 0) / tradingDays.length)
    : null;
  const summary = calendarData?.monthSummary;

  const allInsights = insightsData?.insights ?? [];
  const criticalInsights = allInsights.filter(i => i.severity === "critical" || i.severity === "warning");
  const positiveInsights = allInsights.filter(i => i.severity === "positive");
  const coachInsights = [...criticalInsights, ...positiveInsights].slice(0, 4);

  const topMistakes = allInsights.filter(i => i.severity === "critical" || i.severity === "warning").slice(0, 3);
  const bestPatterns = allInsights.filter(i => i.severity === "positive").slice(0, 3);

  return (
    <div className="space-y-5 pb-10">

      {/* ── TOP SUMMARY STRIP ─────────────────────────────────────────── */}
      {isLoadingCalendar ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      ) : summary && tradingDays.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <SummaryCard
            label="Net PnL"
            value={fmt$(summary.totalNetPnl)}
            sub={`${summary.tradingDays} days traded`}
            valueClass={summary.totalNetPnl >= 0 ? "text-emerald-400" : "text-rose-400"}
          />
          <SummaryCard
            label="Win Rate"
            value={`${summary.winRate.toFixed(1)}%`}
            sub={`${summary.totalTrades} trades`}
            valueClass={summary.winRate >= 50 ? "text-cyan-400" : "text-amber-400"}
          />
          <SummaryCard
            label="Behavior Score"
            value={avgScore != null ? String(avgScore) : "—"}
            sub={avgScore != null ? behaviorLabel(avgScore) : "no data"}
            valueClass={behaviorText(avgScore)}
          />
          <SummaryCard
            label="Discipline Signal"
            value={avgScore != null ? (avgScore >= 65 ? "On-plan" : avgScore >= 45 ? "Slipping" : "Off-plan") : "—"}
            sub={avgScore != null ? `score ${avgScore}/100` : "tag trades to unlock"}
            valueClass={avgScore != null ? (avgScore >= 65 ? "text-cyan-400" : avgScore >= 45 ? "text-amber-400" : "text-rose-400") : "text-muted-foreground"}
          />
        </div>
      ) : null}

      {/* ── CALENDAR + COACH ──────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
            <Button variant="ghost" size="icon" onClick={prevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center font-semibold tracking-tight text-sm">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="ghost" size="icon" onClick={nextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {avgScore != null && (
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${behaviorColor(avgScore)}`}>
              <Flame className={`h-3 w-3 ${behaviorText(avgScore)}`} />
              <span className={behaviorText(avgScore)}>avg {avgScore} · {behaviorLabel(avgScore)}</span>
            </div>
          )}
        </div>

        {/* View toggle: Score | P&L */}
        <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
          <button
            onClick={() => setCalView("score")}
            className={`px-3 py-1.5 font-medium transition-colors ${calView === "score" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
          >
            Behavior
          </button>
          <button
            onClick={() => setCalView("pnl")}
            className={`px-3 py-1.5 font-medium transition-colors ${calView === "pnl" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
          >
            P&L
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        {/* Calendar */}
        <div className="xl:col-span-3">
          <div className="grid grid-cols-7 gap-1.5">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
              <div key={day} className="text-center text-xs font-medium text-muted-foreground py-1.5">{day}</div>
            ))}
            {Array.from({ length: startPad }).map((_, i) => (
              <div key={`pad-${i}`} className="h-20 lg:h-24 rounded-lg" />
            ))}
            {daysInMonth.map(day => {
              const dateStr = format(day, "yyyy-MM-dd");
              const dayData = calendarData?.days.find(d => d.date === dateStr);
              const hasTrades = !!dayData && dayData.tradeCount > 0;
              const score = hasTrades ? dayData.behaviorScore : null;
              const pnl = hasTrades ? dayData.netPnl : null;

              const cellColor = hasTrades
                ? calView === "score" ? behaviorColor(score) : pnlColor(pnl ?? 0)
                : "bg-muted/10 border-border/50 hover:bg-muted/20";

              const primaryVal = calView === "score"
                ? (score != null ? String(score) : hasTrades ? `${dayData!.tradeCount}t` : null)
                : (pnl != null ? fmt$(pnl) : null);

              const primaryColor = calView === "score" ? behaviorText(score) : pnlText(pnl ?? 0);

              return (
                <Link key={dateStr} href={`/day/${dateStr}`}>
                  <div className={`h-20 lg:h-24 rounded-lg border p-2 cursor-pointer transition-all hover:brightness-110 flex flex-col ${cellColor} ${isToday(day) ? "ring-1 ring-primary/60" : ""}`}>
                    <div className="flex justify-between items-start">
                      <span className={`text-xs font-medium ${isToday(day) ? "text-primary" : "text-muted-foreground"}`}>
                        {format(day, "d")}
                      </span>
                      {hasTrades && calView === "pnl" && (
                        <span className="text-[10px] text-muted-foreground">{dayData!.tradeCount}t</span>
                      )}
                    </div>
                    {primaryVal && (
                      <div className="flex flex-col flex-1 justify-between mt-1">
                        <span className={`text-xl font-bold leading-none ${primaryColor}`}>{primaryVal}</span>
                        <div className="flex flex-wrap gap-0.5 mt-auto">
                          {calView === "score" && dayData?.topTags?.slice(0, 2).map(tag => (
                            <span key={tag} className="text-[8px] px-1 py-0.5 rounded bg-background/40 text-muted-foreground truncate max-w-[52px]">{tag}</span>
                          ))}
                          {calView === "pnl" && score != null && (
                            <span className={`text-[9px] font-medium ${behaviorText(score)}`}>score {score}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
            {calView === "score" ? (
              <>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-cyan-500/30 border border-cyan-500/40 inline-block" />Disciplined 75+</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500/30 inline-block" />Mixed 55–74</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-500/10 border border-rose-500/30 inline-block" />Reactive &lt;55</span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-500/40 inline-block" />Profitable day</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-500/10 border border-rose-500/30 inline-block" />Loss day</span>
              </>
            )}
          </div>
        </div>

        {/* AI Coach side panel */}
        <div className="xl:col-span-1 space-y-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-primary" />
            <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">AI Coach</h2>
          </div>
          {isLoadingInsights ? (
            <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>
          ) : coachInsights.length > 0 ? (
            <div className="space-y-2.5">
              {coachInsights.map(insight => (
                <div key={insight.id} className={`p-3 rounded-lg border space-y-1 ${
                  insight.severity === "critical" ? "bg-rose-500/5 border-rose-500/20"
                  : insight.severity === "warning" ? "bg-amber-500/5 border-amber-500/20"
                  : "bg-cyan-500/5 border-cyan-500/20"
                }`}>
                  <p className={`font-semibold text-[10px] uppercase tracking-wide ${
                    insight.severity === "critical" ? "text-rose-400"
                    : insight.severity === "warning" ? "text-amber-400"
                    : "text-cyan-400"
                  }`}>{insight.title}</p>
                  <p className="text-muted-foreground leading-relaxed text-xs">{insight.description}</p>
                  {insight.dataPoint && (
                    <p className="text-[10px] font-mono text-foreground/60">{insight.dataPoint}</p>
                  )}
                  {insight.action && (
                    <p className="text-[10px] text-foreground/70 pt-1 border-t border-border/40">→ {insight.action}</p>
                  )}
                </div>
              ))}
            </div>
          ) : tradingDays.length === 0 ? (
            <p className="text-xs text-muted-foreground leading-relaxed">No trades this month yet. Add trades and tag them to unlock coaching.</p>
          ) : (
            <p className="text-xs text-muted-foreground leading-relaxed">Tag your trades to unlock behavioral coaching.</p>
          )}

          {summary && tradingDays.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Month</p>
              <div className="grid grid-cols-2 gap-1.5 text-xs text-center">
                <div className="p-2 rounded bg-muted/20">
                  <p className="text-base font-bold">{summary.tradingDays}</p>
                  <p className="text-muted-foreground text-[10px]">days</p>
                </div>
                <div className="p-2 rounded bg-muted/20">
                  <p className="text-base font-bold">{summary.totalTrades}</p>
                  <p className="text-muted-foreground text-[10px]">trades</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── BOTTOM: TOP MISTAKES + BEST PATTERNS ──────────────────────── */}
      {(topMistakes.length > 0 || bestPatterns.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-border">
          {topMistakes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Top Mistakes</h3>
              </div>
              <div className="space-y-2">
                {topMistakes.map((insight, i) => (
                  <div key={insight.id} className="flex items-start gap-3">
                    <span className="mt-0.5 text-[10px] font-bold text-muted-foreground/50 w-4 shrink-0">{i + 1}</span>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-medium truncate">{insight.title}</p>
                      {insight.dataPoint && (
                        <p className="text-xs font-mono text-rose-400/80">{insight.dataPoint}</p>
                      )}
                      <p className="text-xs text-muted-foreground line-clamp-2">{insight.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {bestPatterns.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-3.5 w-3.5 text-cyan-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Best Patterns</h3>
              </div>
              <div className="space-y-2">
                {bestPatterns.map((insight, i) => (
                  <div key={insight.id} className="flex items-start gap-3">
                    <span className="mt-0.5 text-[10px] font-bold text-muted-foreground/50 w-4 shrink-0">{i + 1}</span>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-medium truncate">{insight.title}</p>
                      {insight.dataPoint && (
                        <p className="text-xs font-mono text-cyan-400/80">{insight.dataPoint}</p>
                      )}
                      <p className="text-xs text-muted-foreground line-clamp-2">{insight.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, sub, valueClass = "" }: { label: string; value: string; sub?: string; valueClass?: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 space-y-1">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
      <p className={`text-2xl font-bold leading-none ${valueClass}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
