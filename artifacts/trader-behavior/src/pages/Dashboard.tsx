import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  eachDayOfInterval, isToday, addYears, subYears,
} from "date-fns";
import { ChevronLeft, ChevronRight, BrainCircuit, Flame, AlertCircle, TrendingUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";

// ── Types ─────────────────────────────────────────────────────────────────────

type DashView = "year" | "month";
type CalView  = "score" | "pnl";

interface DayEntry {
  date: string;
  netPnl: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  behaviorScore: number | null;
  topTags: string[];
}

// ── Color helpers ─────────────────────────────────────────────────────────────

function scoreColor(score: number | null | undefined): string {
  if (score == null) return "text-muted-foreground";
  if (score >= 75) return "text-cyan-400";
  if (score >= 55) return "text-amber-400";
  return "text-rose-400";
}
function scoreBg(score: number | null | undefined): string {
  if (score == null) return "bg-muted/10 border-border/50";
  if (score >= 75) return "bg-cyan-500/10 border-cyan-500/40";
  if (score >= 55) return "bg-amber-500/10 border-amber-500/30";
  return "bg-rose-500/10 border-rose-500/30";
}
function scoreLabel(score: number | null | undefined): string {
  if (score == null) return "";
  if (score >= 75) return "disciplined";
  if (score >= 55) return "mixed";
  return "reactive";
}
function pnlBg(pnl: number): string {
  return pnl > 0 ? "bg-emerald-500/10 border-emerald-500/40"
       : pnl < 0 ? "bg-rose-500/10 border-rose-500/30"
       :           "bg-muted/10 border-border/50";
}
function pnlText(pnl: number): string {
  return pnl > 0 ? "text-emerald-400" : pnl < 0 ? "text-rose-400" : "text-muted-foreground";
}
function fmt$(n: number): string {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  return (n < 0 ? "-$" : "$") + s;
}

// Heatmap cell colour (semi-transparent tints matching the theme)
function heatColor(score: number | null, pnl: number | null, view: CalView): string {
  if (view === "pnl") {
    if (pnl == null) return "bg-muted/15";
    if (pnl > 0)  return "bg-emerald-500/70";
    if (pnl < 0)  return "bg-rose-500/60";
    return "bg-muted/20";
  }
  if (score == null) return "bg-muted/15";
  if (score >= 75)   return "bg-cyan-500/75";
  if (score >= 55)   return "bg-amber-400/70";
  return "bg-rose-500/65";
}

// ── SVG Cell Texture (style B — expressive cells) ────────────────────────────

function CellTexture({ score }: { score: number }) {
  if (score >= 75) {
    return (
      <svg className="absolute inset-0 w-full h-full" aria-hidden style={{ opacity: 0.22 }}>
        <circle cx="50%" cy="50%" r="32%" stroke="#22d3ee" strokeWidth="1.2" fill="none" />
        <circle cx="50%" cy="50%" r="20%" stroke="#22d3ee" strokeWidth="0.8" fill="none" />
        <circle cx="50%" cy="50%" r="9%"  stroke="#22d3ee" strokeWidth="0.6" fill="none" />
        <line x1="50%" y1="18%" x2="50%" y2="82%" stroke="#22d3ee" strokeWidth="0.5" opacity="0.5" />
        <line x1="18%" y1="50%" x2="82%" y2="50%" stroke="#22d3ee" strokeWidth="0.5" opacity="0.5" />
      </svg>
    );
  }
  if (score >= 55) {
    const dots: [number, number, number][] = [
      [28,28,2.5],[68,22,1.8],[52,58,2.8],[18,62,1.6],[78,72,2.2],[42,38,2],[66,50,1.5],[32,75,2],[55,18,1.5],
    ];
    return (
      <svg className="absolute inset-0 w-full h-full" aria-hidden style={{ opacity: 0.22 }}>
        {dots.map(([cx, cy, r], i) => (
          <circle key={i} cx={`${cx}%`} cy={`${cy}%`} r={`${r}%`} fill="#fbbf24" />
        ))}
      </svg>
    );
  }
  // reactive — jagged marks
  const segs: [number,number,number,number][] = [
    [12,18,32,44],[52,12,38,48],[68,22,84,58],[18,68,48,78],[58,54,80,84],[28,38,8,68],[70,30,88,20],
  ];
  return (
    <svg className="absolute inset-0 w-full h-full" aria-hidden style={{ opacity: 0.26 }}>
      {segs.map(([x1,y1,x2,y2], i) => (
        <line key={i} x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}
          stroke="#f43f5e" strokeWidth={i % 3 === 0 ? "1.4" : "0.7"} />
      ))}
    </svg>
  );
}

// ── Year heatmap view ─────────────────────────────────────────────────────────

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DAY_LABELS  = ["","M","","W","","F",""];

function YearView({
  year, calView, onDrillMonth,
}: {
  year: number;
  calView: CalView;
  onDrillMonth: (date: Date) => void;
}) {
  const [tooltip, setTooltip] = useState<{ day: DayEntry; x: number; y: number } | null>(null);

  const { data, isLoading } = useQuery<{ year: string; days: DayEntry[]; yearSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number } }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  const dayMap = new Map<string, DayEntry>((data?.days ?? []).map(d => [d.date, d]));

  // Build 52-week grid starting Jan 1
  const jan1 = new Date(year, 0, 1);
  const startOffset = jan1.getDay(); // Sun=0
  const totalCells = startOffset + 365 + (isLeapYear(year) ? 1 : 0);
  const weekCount  = Math.ceil(totalCells / 7);

  // Build flat array of date strings (null = padding)
  const cells: (string | null)[] = Array(startOffset).fill(null);
  const dec31 = new Date(year, 11, 31);
  let cur = new Date(jan1);
  while (cur <= dec31) {
    cells.push(format(cur, "yyyy-MM-dd"));
    cur = new Date(cur.getTime() + 86400000);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  // Build columns (weeks)
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  // Month label positions: which column does each month first appear?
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
    <div className="space-y-4">
      {/* Year stats */}
      {summary && summary.tradingDays > 0 && (
        <div className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground">
          <span className={`font-semibold text-sm ${summary.totalNetPnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {summary.totalNetPnl >= 0 ? "+" : ""}{fmt$(summary.totalNetPnl)} net
          </span>
          <span>{summary.tradingDays} trading days</span>
          <span>{summary.totalTrades} trades</span>
          <span>{Math.round(summary.winRate * 100)}% win rate</span>
        </div>
      )}

      {/* Heatmap grid */}
      <div className="overflow-x-auto">
        <div className="inline-block min-w-0">
          {/* Month labels row */}
          <div className="flex mb-1" style={{ paddingLeft: 20 }}>
            {weeks.map((_, wi) => {
              const lbl = monthCols.find(m => m.col === wi);
              return (
                <div key={wi} className="text-[9px] text-muted-foreground uppercase tracking-wider shrink-0"
                  style={{ width: 15, marginRight: 2 }}>
                  {lbl?.label ?? ""}
                </div>
              );
            })}
          </div>

          <div className="flex gap-0.5">
            {/* Day-of-week labels */}
            <div className="flex flex-col gap-0.5 mr-1 shrink-0">
              {DAY_LABELS.map((d, i) => (
                <div key={i} className="text-[9px] text-muted-foreground/50 flex items-center justify-end pr-0.5"
                  style={{ width: 14, height: 15 }}>
                  {d}
                </div>
              ))}
            </div>

            {/* Weeks */}
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-0.5 shrink-0">
                {week.map((dateStr, di) => {
                  if (!dateStr) return <div key={di} style={{ width: 13, height: 13 }} />;
                  const d = dayMap.get(dateStr);
                  const hasTrades = !!d && d.tradeCount > 0;
                  const cellCls = hasTrades
                    ? heatColor(d.behaviorScore, d.netPnl, calView)
                    : "bg-muted/15";
                  return (
                    <button
                      key={di}
                      className={`rounded-sm transition-all hover:scale-125 hover:z-10 relative ${cellCls}`}
                      style={{ width: 13, height: 13 }}
                      onClick={() => onDrillMonth(new Date(dateStr + "T12:00:00"))}
                      onMouseEnter={e => hasTrades && d && setTooltip({ day: d, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-3 mt-3 text-[10px] text-muted-foreground flex-wrap" style={{ paddingLeft: 20 }}>
            {calView === "score" ? (
              <>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-cyan-500/75 inline-block" />Disciplined 75+</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400/70 inline-block" />Mixed 55–74</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-rose-500/65 inline-block" />Reactive &lt;55</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-muted/15 inline-block" />No trades</span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-500/70 inline-block" />Profitable</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-rose-500/60 inline-block" />Loss</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-muted/15 inline-block" />No trades</span>
              </>
            )}
            <span className="text-muted-foreground/60 ml-2">Click any day to open that month</span>
          </div>
        </div>
      </div>

      {/* Floating tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5"
          style={{ left: tooltip.x + 14, top: tooltip.y - 72 }}
        >
          <div className="font-semibold text-foreground">{tooltip.day.date}</div>
          {tooltip.day.behaviorScore != null && (
            <div className={scoreColor(tooltip.day.behaviorScore)}>
              Score {tooltip.day.behaviorScore} · {scoreLabel(tooltip.day.behaviorScore)}
            </div>
          )}
          <div className="text-muted-foreground">{tooltip.day.tradeCount} trades</div>
          <div className={pnlText(tooltip.day.netPnl)}>{fmt$(tooltip.day.netPnl)} net</div>
        </div>
      )}
    </div>
  );
}

function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

// ── Month expressive-cell view ────────────────────────────────────────────────

function MonthView({
  currentDate,
  calView,
  calendarData,
  isLoadingCalendar,
}: {
  currentDate: Date;
  calView: CalView;
  calendarData: { days: DayEntry[]; monthSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number } } | undefined;
  isLoadingCalendar: boolean;
}) {
  const monthStart = startOfMonth(currentDate);
  const monthEnd   = endOfMonth(currentDate);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPad    = monthStart.getDay();

  if (isLoadingCalendar) {
    return (
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="text-center text-xs font-medium text-muted-foreground py-1.5">
            {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][i]}
          </div>
        ))}
        {Array.from({ length: 28 }).map((_, i) => <Skeleton key={i} className="h-20 lg:h-24 w-full rounded-xl" />)}
      </div>
    );
  }

  const dayMap = new Map<string, DayEntry>((calendarData?.days ?? []).map(d => [d.date, d]));

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1.5">{d}</div>
        ))}
        {Array.from({ length: startPad }).map((_, i) => (
          <div key={`pad-${i}`} className="h-20 lg:h-24 rounded-xl" />
        ))}

        {daysInMonth.map(day => {
          const dateStr = format(day, "yyyy-MM-dd");
          const data    = dayMap.get(dateStr);
          const hasTrades = !!data && data.tradeCount > 0;
          const score  = hasTrades ? data.behaviorScore : null;
          const pnl    = hasTrades ? data.netPnl : null;

          const cellBg = hasTrades
            ? calView === "score" ? scoreBg(score) : pnlBg(pnl ?? 0)
            : "bg-muted/10 border-border/50 hover:bg-muted/20";

          const primaryVal = calView === "score"
            ? (score != null ? String(score) : hasTrades ? `${data!.tradeCount}t` : null)
            : (pnl != null ? fmt$(pnl) : null);

          const primaryColor = calView === "score" ? scoreColor(score) : pnlText(pnl ?? 0);

          return (
            <Link key={dateStr} href={`/day/${dateStr}`}>
              <div className={`h-20 lg:h-24 rounded-xl border p-2 cursor-pointer transition-all hover:brightness-110 hover:scale-[1.02] flex flex-col relative overflow-hidden ${cellBg} ${isToday(day) ? "ring-1 ring-primary/60" : ""}`}>
                {/* Expressive texture layer (style B) */}
                {hasTrades && calView === "score" && score != null && (
                  <CellTexture score={score} />
                )}

                {/* Content */}
                <div className="relative z-10 flex flex-col h-full">
                  <div className="flex justify-between items-start">
                    <span className={`text-xs font-medium ${isToday(day) ? "text-primary" : "text-muted-foreground"}`}>
                      {format(day, "d")}
                    </span>
                    {hasTrades && calView === "pnl" && (
                      <span className="text-[10px] text-muted-foreground">{data!.tradeCount}t</span>
                    )}
                  </div>

                  {primaryVal && (
                    <div className="flex flex-col flex-1 justify-between mt-1">
                      <span className={`text-xl font-bold leading-none ${primaryColor}`}>{primaryVal}</span>
                      <div className="flex flex-wrap gap-0.5 mt-auto">
                        {calView === "score" && data?.topTags?.slice(0, 2).map(tag => (
                          <span key={tag} className="text-[8px] px-1 py-0.5 rounded bg-background/40 text-muted-foreground truncate max-w-[52px]">{tag}</span>
                        ))}
                        {calView === "pnl" && score != null && (
                          <span className={`text-[9px] font-medium ${scoreColor(score)}`}>score {score}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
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
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-500/40 inline-block" />Profitable</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-500/10 border border-rose-500/30 inline-block" />Loss</span>
          </>
        )}
      </div>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [dashView, setDashView]     = useState<DashView>("month");
  const [calView, setCalView]       = useState<CalView>("score");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [, navigate] = useLocation();
  const { t } = useI18n();

  const year     = currentDate.getFullYear();
  const monthStr = format(currentDate, "yyyy-MM");

  const { data: calendarData, isLoading: isLoadingCalendar } = useGetTbaCalendar({ month: monthStr });
  const { data: insightsData, isLoading: isLoadingInsights }  = useGetTbaBehaviorInsights({ period: "month" });

  const tradingDays = calendarData?.days.filter(d => d.tradeCount > 0) ?? [];
  const avgScore    = tradingDays.length
    ? Math.round(tradingDays.reduce((s, d) => s + (d.behaviorScore ?? 50), 0) / tradingDays.length)
    : null;
  const summary = calendarData?.monthSummary;

  const allInsights     = insightsData?.insights ?? [];
  const coachInsights   = [...allInsights.filter(i => i.severity === "critical" || i.severity === "warning"), ...allInsights.filter(i => i.severity === "positive")].slice(0, 4);
  const topMistakes     = allInsights.filter(i => i.severity === "critical" || i.severity === "warning").slice(0, 3);
  const bestPatterns    = allInsights.filter(i => i.severity === "positive").slice(0, 3);

  const handleDrillMonth = (date: Date) => {
    setCurrentDate(date);
    setDashView("month");
  };

  return (
    <div className="space-y-5 pb-10">

      {/* ── TOP SUMMARY STRIP ─────────────────────────────────────────────── */}
      {isLoadingCalendar ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      ) : summary && tradingDays.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <SummaryCard
            label={t("dashboard.netPnl")}
            value={fmt$(summary.totalNetPnl)}
            sub={`${summary.tradingDays} ${t("dashboard.daysTraded")}`}
            valueClass={summary.totalNetPnl >= 0 ? "text-emerald-400" : "text-rose-400"}
          />
          <SummaryCard
            label={t("dashboard.winRate")}
            value={`${summary.winRate.toFixed(1)}%`}
            sub={`${summary.totalTrades} trades`}
            valueClass={summary.winRate >= 50 ? "text-cyan-400" : "text-amber-400"}
          />
          <SummaryCard
            label={t("dashboard.behaviorScore")}
            value={avgScore != null ? String(avgScore) : "—"}
            sub={avgScore != null ? scoreLabel(avgScore) : "no data"}
            valueClass={scoreColor(avgScore)}
          />
          <SummaryCard
            label={t("dashboard.disciplineSignal")}
            value={avgScore != null ? (avgScore >= 65 ? t("dashboard.onPlan") : avgScore >= 45 ? t("dashboard.slipping") : t("dashboard.offPlan")) : "—"}
            sub={avgScore != null ? `score ${avgScore}/100` : "tag trades to unlock"}
            valueClass={avgScore != null ? (avgScore >= 65 ? "text-cyan-400" : avgScore >= 45 ? "text-amber-400" : "text-rose-400") : "text-muted-foreground"}
          />
        </div>
      ) : null}

      {/* ── CONTROLS ROW ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          {/* Year / Month toggle */}
          <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
            <button
              onClick={() => setDashView("year")}
              className={`px-3 py-1.5 font-medium transition-colors ${dashView === "year" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
            >
              {t("dashboard.yearView")}
            </button>
            <button
              onClick={() => setDashView("month")}
              className={`px-3 py-1.5 font-medium transition-colors ${dashView === "month" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
            >
              {t("dashboard.monthView")}
            </button>
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
            <Button variant="ghost" size="icon"
              onClick={() => dashView === "year" ? setCurrentDate(d => subYears(d, 1)) : setCurrentDate(d => subMonths(d, 1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center font-semibold tracking-tight text-sm">
              {dashView === "year" ? String(year) : format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="ghost" size="icon"
              onClick={() => dashView === "year" ? setCurrentDate(d => addYears(d, 1)) : setCurrentDate(d => addMonths(d, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Score badge (month view only) */}
          {dashView === "month" && avgScore != null && (
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${scoreBg(avgScore)}`}>
              <Flame className={`h-3 w-3 ${scoreColor(avgScore)}`} />
              <span className={scoreColor(avgScore)}>avg {avgScore} · {scoreLabel(avgScore)}</span>
            </div>
          )}
        </div>

        {/* Behavior / P&L sub-toggle */}
        <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
          <button
            onClick={() => setCalView("score")}
            className={`px-3 py-1.5 font-medium transition-colors ${calView === "score" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
          >
            {t("dashboard.behaviorToggle")}
          </button>
          <button
            onClick={() => setCalView("pnl")}
            className={`px-3 py-1.5 font-medium transition-colors ${calView === "pnl" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
          >
            {t("dashboard.pnlToggle")}
          </button>
        </div>
      </div>

      {/* ── CALENDAR AREA + COACH PANEL ───────────────────────────────────── */}
      <div className={dashView === "year" ? "space-y-4" : "grid grid-cols-1 xl:grid-cols-4 gap-6"}>

        {dashView === "year" ? (
          <YearView year={year} calView={calView} onDrillMonth={handleDrillMonth} />
        ) : (
          <>
            <div className="xl:col-span-3">
              <MonthView
                currentDate={currentDate}
                calView={calView}
                calendarData={calendarData as any}
                isLoadingCalendar={isLoadingCalendar}
              />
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
          </>
        )}
      </div>

      {/* ── BOTTOM: TOP MISTAKES + BEST PATTERNS ──────────────────────────── */}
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
