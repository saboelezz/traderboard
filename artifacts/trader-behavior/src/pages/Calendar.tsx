import { useState, useEffect } from "react";
import { Link } from "wouter";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  eachDayOfInterval, isToday, addYears, subYears,
} from "date-fns";
import {
  ChevronLeft, ChevronRight, BrainCircuit, Flame,
  CalendarDays,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

type CalView = "score" | "pnl";
type DashView = "year" | "month";

interface DayEntry {
  date: string;
  netPnl: number;
  fees?: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  behaviorScore: number | null;
  topTags: string[];
}

function fmt$(n: number): string {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  return (n < 0 ? "-$" : "$") + s;
}
function scoreLabel(score: number | null | undefined): string {
  if (score == null) return "";
  if (score >= 75) return "disciplined";
  if (score >= 55) return "mixed";
  return "reactive";
}
function scoreColor(score: number | null | undefined): string {
  if (score == null) return "text-muted-foreground";
  if (score >= 75) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 55) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}
function scoreBg(score: number | null | undefined): string {
  if (score == null) return "bg-muted/10 border-border/50";
  if (score >= 75) return "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800";
  if (score >= 55) return "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800";
  return "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800";
}
function pnlColor(pnl: number): string {
  return pnl > 0 ? "text-emerald-600 dark:text-emerald-400"
    : pnl < 0 ? "text-red-600 dark:text-red-400"
    : "text-muted-foreground";
}
function pnlBg(pnl: number): string {
  return pnl > 0 ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800"
    : pnl < 0 ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800"
    : "bg-muted/10 border-border/50";
}
function heatColor(score: number | null, pnl: number | null, view: CalView): string {
  if (view === "pnl") {
    if (pnl == null) return "bg-slate-100 dark:bg-slate-800";
    if (pnl > 0) return "bg-emerald-400/80";
    if (pnl < 0) return "bg-red-400/80";
    return "bg-slate-200";
  }
  if (score == null) return "bg-slate-100 dark:bg-slate-800";
  if (score >= 75) return "bg-emerald-400/80";
  if (score >= 55) return "bg-amber-400/80";
  return "bg-red-400/80";
}

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DAY_LABELS  = ["","M","","W","","F",""];

function YearView({ year, calView, onDrillMonth }: {
  year: number;
  calView: CalView;
  onDrillMonth: (d: Date) => void;
}) {
  const [tooltip, setTooltip] = useState<{ day: DayEntry; x: number; y: number } | null>(null);

  const { data, isLoading } = useQuery<{
    year: string; days: DayEntry[];
    yearSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number };
  }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-5 w-48" /><Skeleton className="h-28 w-full" /></div>;

  const dayMap = new Map<string, DayEntry>((data?.days ?? []).map(d => [d.date, d] as [string, DayEntry]));
  const jan1 = new Date(year, 0, 1);
  const startOffset = jan1.getDay();
  const cells: (string | null)[] = Array(startOffset).fill(null);
  const dec31 = new Date(year, 11, 31);
  let cur = new Date(jan1);
  while (cur <= dec31) { cells.push(format(cur, "yyyy-MM-dd")); cur = new Date(cur.getTime() + 86400000); }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const monthCols: { label: string; col: number }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const first = week.find(d => d !== null);
    if (!first) return;
    const m = new Date(first).getMonth();
    if (m !== lastMonth) { monthCols.push({ label: MONTH_NAMES[m], col: wi }); lastMonth = m; }
  });
  const summary = data?.yearSummary;

  return (
    <div className="space-y-3">
      {summary && summary.tradingDays > 0 && (
        <div className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground">
          <span className={cn("font-semibold text-sm", pnlColor(summary.totalNetPnl))}>
            {summary.totalNetPnl >= 0 ? "+" : ""}{fmt$(summary.totalNetPnl)} net
          </span>
          <span>{summary.tradingDays} trading days · {summary.totalTrades} trades · {Math.round(summary.winRate * 100)}% win</span>
        </div>
      )}
      <div className="overflow-x-auto">
        <div className="inline-block min-w-0">
          <div className="flex mb-1" style={{ paddingLeft: 20 }}>
            {weeks.map((_, wi) => {
              const lbl = monthCols.find(m => m.col === wi);
              return <div key={wi} className="text-[9px] text-muted-foreground uppercase tracking-wider shrink-0" style={{ width: 15, marginRight: 2 }}>{lbl?.label ?? ""}</div>;
            })}
          </div>
          <div className="flex gap-0.5">
            <div className="flex flex-col gap-0.5 mr-1 shrink-0">
              {DAY_LABELS.map((d, i) => (
                <div key={i} className="text-[9px] text-muted-foreground/50 flex items-center justify-end pr-0.5" style={{ width: 14, height: 15 }}>{d}</div>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-0.5 shrink-0">
                {week.map((dateStr, di) => {
                  if (!dateStr) return <div key={di} style={{ width: 13, height: 13 }} />;
                  const d = dayMap.get(dateStr);
                  const hasTrades = !!d && d.tradeCount > 0;
                  const cellCls = hasTrades ? heatColor(d.behaviorScore, d.netPnl, calView) : "bg-slate-100 dark:bg-slate-800";
                  return (
                    <button key={di} className={cn("rounded-sm transition-all hover:scale-125 hover:z-10", cellCls)} style={{ width: 13, height: 13 }}
                      onClick={() => onDrillMonth(new Date(dateStr + "T12:00:00"))}
                      onMouseEnter={e => hasTrades && d && setTooltip({ day: d, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setTooltip(null)} />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 mt-3 text-[10px] text-muted-foreground flex-wrap" style={{ paddingLeft: 20 }}>
            {calView === "score" ? (
              <>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400/80 inline-block" />75+</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400/80 inline-block" />55–74</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400/80 inline-block" />{"<55"}</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block border border-slate-200 dark:border-slate-700" />None</span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400/80 inline-block" />Profit</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400/80 inline-block" />Loss</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block border border-slate-200 dark:border-slate-700" />None</span>
              </>
            )}
          </div>
        </div>
      </div>
      {tooltip && (
        <div className="fixed z-50 pointer-events-none bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5" style={{ left: tooltip.x + 14, top: tooltip.y - 72 }}>
          <div className="font-semibold text-foreground">{tooltip.day.date}</div>
          {tooltip.day.behaviorScore != null && <div className={scoreColor(tooltip.day.behaviorScore)}>Score {tooltip.day.behaviorScore} · {scoreLabel(tooltip.day.behaviorScore)}</div>}
          <div className="text-muted-foreground">{tooltip.day.tradeCount} trades</div>
          <div className={pnlColor(tooltip.day.netPnl)}>{fmt$(tooltip.day.netPnl)} net</div>
          {(tooltip.day.fees ?? 0) > 0 && <div className="text-amber-500">-{fmt$(tooltip.day.fees!)} fees</div>}
        </div>
      )}
    </div>
  );
}

function MonthView({ currentDate, calView, calendarData, isLoadingCalendar, rangeFrom, rangeTo }: {
  currentDate: Date;
  calView: CalView;
  calendarData: { days: DayEntry[]; monthSummary: { totalNetPnl: number; totalFees?: number; totalTrades: number; winRate: number; tradingDays: number } } | undefined;
  isLoadingCalendar: boolean;
  rangeFrom?: string;
  rangeTo?: string;
}) {
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPad = monthStart.getDay();

  if (isLoadingCalendar) return (
    <div className="grid grid-cols-7 gap-1.5">
      {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1.5">{d}</div>)}
      {Array.from({ length: 28 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
    </div>
  );

  const filteredDays = (calendarData?.days ?? []).filter(d => {
    if (rangeFrom && d.date < rangeFrom) return false;
    if (rangeTo && d.date > rangeTo) return false;
    return true;
  });
  const dayMap = new Map<string, DayEntry>(filteredDays.map(d => [d.date, d] as [string, DayEntry]));

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1.5">{d}</div>
        ))}
        {Array.from({ length: startPad }).map((_, i) => <div key={`pad-${i}`} className="h-20 rounded-xl" />)}
        {daysInMonth.map(day => {
          const dateStr = format(day, "yyyy-MM-dd");
          const data = dayMap.get(dateStr);
          const hasTrades = !!data && data.tradeCount > 0;
          const score = hasTrades ? data.behaviorScore : null;
          const pnl = hasTrades ? data.netPnl : null;
          const cellBg = hasTrades
            ? (calView === "score" ? scoreBg(score) : pnlBg(pnl ?? 0))
            : "bg-muted/5 border-border/30 hover:bg-muted/20";
          const primaryVal = calView === "score"
            ? (score != null ? String(score) : hasTrades ? `${data!.tradeCount}t` : null)
            : (pnl != null ? fmt$(pnl) : null);
          const primaryColor = calView === "score" ? scoreColor(score) : pnlColor(pnl ?? 0);

          return (
            <Link key={dateStr} href={`/day/${dateStr}`}>
              <div className={cn(
                "h-20 rounded-xl border p-2 cursor-pointer transition-all hover:shadow-sm hover:scale-[1.02] flex flex-col",
                cellBg, isToday(day) ? "ring-2 ring-primary/50" : ""
              )}>
                <div className="flex justify-between items-start">
                  <span className={cn("text-xs font-medium", isToday(day) ? "text-primary font-bold" : "text-muted-foreground")}>{format(day, "d")}</span>
                  {hasTrades && calView === "pnl" && <span className="text-[10px] text-muted-foreground">{data!.tradeCount}t</span>}
                </div>
                {primaryVal && (
                  <div className="flex flex-col flex-1 justify-between mt-1">
                    <span className={cn("text-lg font-bold leading-none", primaryColor)}>{primaryVal}</span>
                    {calView === "score" && data?.topTags?.slice(0, 1).map((tag: string) => (
                      <span key={tag} className="text-[8px] px-1 py-0.5 rounded bg-background/40 text-muted-foreground truncate">{tag}</span>
                    ))}
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
        {calView === "score" ? (
          <>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />Disciplined 75+</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300 inline-block" />Mixed 55–74</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" />Reactive {"<55"}</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />Profit</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" />Loss</span>
          </>
        )}
      </div>
    </div>
  );
}

export default function Calendar() {
  const [dashView, setDashView] = useState<DashView>("month");
  const [calView, setCalView] = useState<CalView>("pnl");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const { t } = useI18n();

  useEffect(() => {
    const targetDate = new Date(timeRange.from + "T12:00:00");
    setCurrentDate(targetDate);
    const daySpan = (new Date(timeRange.to).getTime() - new Date(timeRange.from).getTime()) / 86400000;
    setDashView(daySpan > 180 ? "year" : "month");
  }, [timeRange.from, timeRange.to]);

  const year = currentDate.getFullYear();
  const monthStr = format(currentDate, "yyyy-MM");

  const { data: calendarData, isLoading: isLoadingCalendar } = useGetTbaCalendar({ month: monthStr });
  const { data: insightsData, isLoading: isLoadingInsights } = useGetTbaBehaviorInsights({ period: "month" });

  const days = (calendarData?.days ?? []) as unknown as DayEntry[];
  const tradingDays = days.filter((d: DayEntry) => d.tradeCount > 0);
  const avgScore = tradingDays.length
    ? Math.round(tradingDays.reduce((s: number, d: DayEntry) => s + (d.behaviorScore ?? 50), 0) / tradingDays.length)
    : null;
  const summary = calendarData?.monthSummary;

  const allInsights = insightsData?.insights ?? [];
  const coachInsights = [
    ...allInsights.filter((i) => i.severity === "critical" || i.severity === "warning"),
    ...allInsights.filter((i) => i.severity === "positive"),
  ].slice(0, 5);

  const handleDrillMonth = (date: Date) => {
    setCurrentDate(date);
    setDashView("month");
  };

  return (
    <div className="pb-10 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-bold text-foreground">{t("nav.calendar")}</h1>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["30d", "3m", "6m", "1y", "ytd", "all"]}
          compact
        />
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
            <button
              onClick={() => setDashView("year")}
              className={cn("px-3 py-1.5 font-medium transition-colors", dashView === "year" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
            >Year</button>
            <button
              onClick={() => setDashView("month")}
              className={cn("px-3 py-1.5 font-medium transition-colors", dashView === "month" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
            >Month</button>
          </div>
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
            <Button variant="ghost" size="icon" onClick={() => dashView === "year" ? setCurrentDate(d => subYears(d, 1)) : setCurrentDate(d => subMonths(d, 1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center font-semibold tracking-tight text-sm">
              {dashView === "year" ? String(year) : format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="ghost" size="icon" onClick={() => dashView === "year" ? setCurrentDate(d => addYears(d, 1)) : setCurrentDate(d => addMonths(d, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {dashView === "month" && avgScore != null && (
            <div className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium", scoreBg(avgScore))}>
              <Flame className={cn("h-3 w-3", scoreColor(avgScore))} />
              <span className={scoreColor(avgScore)}>avg {avgScore} · {scoreLabel(avgScore)}</span>
            </div>
          )}
        </div>
        <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
          <button
            onClick={() => setCalView("score")}
            className={cn("px-3 py-1.5 font-medium transition-colors", calView === "score" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
          >Behavior</button>
          <button
            onClick={() => setCalView("pnl")}
            className={cn("px-3 py-1.5 font-medium transition-colors", calView === "pnl" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
          >P&L</button>
        </div>
      </div>

      {dashView === "year" ? (
        <div className="bg-card border border-border rounded-xl p-5">
          <YearView year={year} calView={calView} onDrillMonth={handleDrillMonth} />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
          <div className="xl:col-span-3 bg-card border border-border rounded-xl p-5">
            <MonthView
              currentDate={currentDate}
              calView={calView}
              calendarData={calendarData as { days: DayEntry[]; monthSummary: { totalNetPnl: number; totalFees?: number; totalTrades: number; winRate: number; tradingDays: number } } | undefined}
              isLoadingCalendar={isLoadingCalendar}
              rangeFrom={timeRange.from}
              rangeTo={timeRange.to}
            />
          </div>
          <div className="xl:col-span-1 space-y-3">
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">AI Coach</h2>
            </div>
            {isLoadingInsights ? (
              <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>
            ) : coachInsights.length > 0 ? (
              <div className="space-y-2.5">
                {coachInsights.map((insight) => (
                  <div key={insight.id} className={cn("p-3 rounded-xl border space-y-1",
                    insight.severity === "critical" ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800"
                    : insight.severity === "warning" ? "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800"
                    : "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800"
                  )}>
                    <p className={cn("font-semibold text-[10px] uppercase tracking-wide",
                      insight.severity === "critical" ? "text-red-700 dark:text-red-400"
                      : insight.severity === "warning" ? "text-amber-700 dark:text-amber-400"
                      : "text-emerald-700 dark:text-emerald-400"
                    )}>{insight.title}</p>
                    <p className="text-muted-foreground leading-relaxed text-xs">{insight.description}</p>
                    {insight.dataPoint && <p className="text-[10px] font-mono text-foreground/60">{insight.dataPoint}</p>}
                    {insight.action && <p className="text-[10px] text-foreground/70 pt-1 border-t border-border/40">→ {insight.action}</p>}
                  </div>
                ))}
              </div>
            ) : tradingDays.length === 0 ? (
              <p className="text-xs text-muted-foreground leading-relaxed">No trades this month yet. Import trades and tag them to unlock coaching.</p>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">Tag your trades to unlock behavioral coaching.</p>
            )}
            {summary && tradingDays.length > 0 && (
              <div className="pt-3 border-t border-border space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Month stats</p>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-center">
                  <div className="p-2 rounded-lg bg-muted/30">
                    <p className="text-base font-bold">{summary.tradingDays}</p>
                    <p className="text-muted-foreground text-[10px]">days</p>
                  </div>
                  <div className="p-2 rounded-lg bg-muted/30">
                    <p className="text-base font-bold">{summary.totalTrades}</p>
                    <p className="text-muted-foreground text-[10px]">trades</p>
                  </div>
                  <div className="p-2 rounded-lg bg-muted/30 col-span-2">
                    <p className={cn("text-base font-bold", pnlColor(summary.totalNetPnl))}>{fmt$(summary.totalNetPnl)}</p>
                    <p className="text-muted-foreground text-[10px]">net P&L</p>
                  </div>
                  {(summary.totalFees ?? 0) > 0 && (
                    <div className="p-2 rounded-lg bg-amber-500/5 border border-amber-500/20 col-span-2">
                      <p className="text-base font-bold text-amber-600 dark:text-amber-400">-{fmt$(summary.totalFees!)}</p>
                      <p className="text-muted-foreground text-[10px]">total expenses</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
