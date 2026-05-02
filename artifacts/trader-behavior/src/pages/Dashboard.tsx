import { useState } from "react";
import { Link } from "wouter";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  eachDayOfInterval, isToday, parseISO,
} from "date-fns";
import { ChevronLeft, ChevronRight, BrainCircuit, Flame } from "lucide-react";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

function behaviorColor(score: number | null | undefined): string {
  if (score == null) return "bg-muted/20 border-border";
  if (score >= 75) return "bg-cyan-500/10 border-cyan-500/40";
  if (score >= 55) return "bg-amber-500/10 border-amber-500/30";
  return "bg-rose-500/10 border-rose-500/30";
}

function behaviorTextColor(score: number | null | undefined): string {
  if (score == null) return "text-muted-foreground";
  if (score >= 75) return "text-cyan-400";
  if (score >= 55) return "text-amber-400";
  return "text-rose-400";
}

function behaviorLabel(score: number | null | undefined): string {
  if (score == null) return "";
  if (score >= 75) return "disciplined";
  if (score >= 55) return "mixed";
  return "reactive";
}

export default function Dashboard() {
  const [currentDate, setCurrentDate] = useState(new Date());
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

  const criticalInsights = insightsData?.insights?.filter(i => i.severity === "critical" || i.severity === "warning") ?? [];
  const positiveInsights = insightsData?.insights?.filter(i => i.severity === "positive") ?? [];
  const allCoachInsights = [...criticalInsights, ...positiveInsights].slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-card border border-border rounded-lg p-1">
            <Button variant="ghost" size="icon" onClick={prevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center font-semibold tracking-tight">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="ghost" size="icon" onClick={nextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {avgScore != null && (
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium ${behaviorColor(avgScore)}`}>
              <Flame className={`h-3.5 w-3.5 ${behaviorTextColor(avgScore)}`} />
              <span className={behaviorTextColor(avgScore)}>
                avg {avgScore} · {behaviorLabel(avgScore)}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <div className="xl:col-span-3">
          <div className="grid grid-cols-7 gap-1.5">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
              <div key={day} className="text-center text-xs font-medium text-muted-foreground py-2">
                {day}
              </div>
            ))}

            {Array.from({ length: startPad }).map((_, i) => (
              <div key={`pad-${i}`} className="h-24 lg:h-28 rounded-lg" />
            ))}

            {daysInMonth.map(day => {
              const dateStr = format(day, "yyyy-MM-dd");
              const dayData = calendarData?.days.find(d => d.date === dateStr);
              const hasTrades = dayData && dayData.tradeCount > 0;
              const score = hasTrades ? dayData.behaviorScore : null;

              return (
                <Link key={dateStr} href={`/day/${dateStr}`}>
                  <div
                    className={`h-24 lg:h-28 rounded-lg border p-2 cursor-pointer transition-all hover:brightness-110 flex flex-col relative ${
                      hasTrades
                        ? `${behaviorColor(score)} hover:shadow-md`
                        : "bg-muted/10 border-border/50 hover:bg-muted/20"
                    } ${isToday(day) ? "ring-1 ring-primary/60" : ""}`}
                  >
                    <div className="flex justify-between items-start">
                      <span className={`text-xs font-medium ${isToday(day) ? "text-primary" : "text-muted-foreground"}`}>
                        {format(day, "d")}
                      </span>
                      {hasTrades && dayData && (
                        <span className="text-[10px] text-muted-foreground">{dayData.tradeCount}t</span>
                      )}
                    </div>

                    {hasTrades && score != null && (
                      <div className="flex flex-col flex-1 justify-between mt-1">
                        <span className={`text-2xl font-bold leading-none ${behaviorTextColor(score)}`}>
                          {score}
                        </span>
                        <div className="flex flex-wrap gap-1 mt-auto">
                          {dayData?.topTags?.slice(0, 2).map(tag => (
                            <span
                              key={tag}
                              className="text-[8px] px-1 py-0.5 rounded bg-background/40 text-muted-foreground truncate max-w-[56px]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {hasTrades && score == null && (
                      <div className="flex-1 flex items-center justify-center">
                        <span className="text-xs text-muted-foreground">{dayData?.tradeCount} trades</span>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-cyan-500/30 border border-cyan-500/40 inline-block" />
              Disciplined (75+)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500/30 inline-block" />
              Mixed (55–74)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-500/10 border border-rose-500/30 inline-block" />
              Reactive (&lt;55)
            </span>
          </div>
        </div>

        <div className="xl:col-span-1 space-y-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">AI Coach</h2>
          </div>

          {isLoadingInsights ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : allCoachInsights.length > 0 ? (
            <div className="space-y-3">
              {allCoachInsights.map(insight => (
                <div
                  key={insight.id}
                  className={`p-3 rounded-lg border text-sm space-y-1.5 ${
                    insight.severity === "critical"
                      ? "bg-rose-500/5 border-rose-500/20"
                      : insight.severity === "warning"
                      ? "bg-amber-500/5 border-amber-500/20"
                      : "bg-cyan-500/5 border-cyan-500/20"
                  }`}
                >
                  <p className={`font-semibold text-xs uppercase tracking-wide ${
                    insight.severity === "critical" ? "text-rose-400"
                    : insight.severity === "warning" ? "text-amber-400"
                    : "text-cyan-400"
                  }`}>
                    {insight.title}
                  </p>
                  <p className="text-muted-foreground leading-relaxed text-xs">{insight.description}</p>
                  {insight.action && (
                    <p className="text-xs text-foreground/80 pt-1 border-t border-border/50">
                      → {insight.action}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : !isLoadingCalendar && tradingDays.length === 0 ? (
            <p className="text-xs text-muted-foreground leading-relaxed">
              No trading data for this month. Add trades and tag them to start getting behavioral coaching.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground leading-relaxed">
              Tag your trades to unlock behavioral coaching insights.
            </p>
          )}

          {calendarData?.monthSummary && tradingDays.length > 0 && (
            <div className="mt-4 pt-4 border-t border-border space-y-2">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Month Activity</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="text-center p-2 rounded bg-muted/20">
                  <p className="text-lg font-bold">{calendarData.monthSummary.tradingDays}</p>
                  <p className="text-muted-foreground">days traded</p>
                </div>
                <div className="text-center p-2 rounded bg-muted/20">
                  <p className="text-lg font-bold">{calendarData.monthSummary.totalTrades}</p>
                  <p className="text-muted-foreground">trades</p>
                </div>
                <div className="text-center p-2 rounded bg-muted/20 col-span-2">
                  <p className="text-lg font-bold">{calendarData.monthSummary.winRate.toFixed(0)}%</p>
                  <p className="text-muted-foreground">win rate</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
