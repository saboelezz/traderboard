import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  eachDayOfInterval, isToday, addYears, subYears, subDays,
  startOfYear, endOfYear,
  startOfWeek, endOfWeek, subWeeks,
  startOfQuarter, endOfQuarter, subQuarters, getQuarter,
} from "date-fns";
import {
  ChevronLeft, ChevronRight, BrainCircuit, Flame, AlertCircle,
  TrendingUp, TrendingDown, Minus, BarChart2, Brain, Map as MapIcon, ArrowUpRight,
  CalendarDays, Activity, Target, Layers, X, Columns,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// ── Types ────────────────────────────────────────────────────────────────────

type DashTab = "overview" | "calendar" | "pnl" | "behavior" | "strategy" | "trends" | "heatmaps";
type DashView = "year" | "month";
type CalView = "score" | "pnl";
type TimelinePreset = "today" | "yesterday" | "7d" | "mtd" | "last_month" | "3m" | "ytd";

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

interface PeriodSummary {
  netPnl: number;
  grossPnl: number;
  totalFees: number;
  winRate: number;
  tradeCount: number;
  tradingDays: number;
  avgBehaviorScore: number | null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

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
function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function aggregateDays(days: DayEntry[], from: string, to: string): PeriodSummary {
  const filtered = days.filter(d => d.date >= from && d.date <= to && d.tradeCount > 0);
  const totalTrades = filtered.reduce((s, d) => s + d.tradeCount, 0);
  const winCount = filtered.reduce((s, d) => s + d.winCount, 0);
  const netPnl = filtered.reduce((s, d) => s + d.netPnl, 0);
  const totalFees = filtered.reduce((s, d) => s + (d.fees ?? 0), 0);
  const grossPnl = netPnl + totalFees;
  const scoredDays = filtered.filter(d => d.behaviorScore != null);
  const avgScore = scoredDays.length > 0
    ? Math.round(scoredDays.reduce((s, d) => s + d.behaviorScore!, 0) / scoredDays.length)
    : null;
  return {
    netPnl, grossPnl, totalFees,
    tradingDays: filtered.length, tradeCount: totalTrades,
    winRate: totalTrades > 0 ? (winCount / totalTrades) * 100 : 0,
    avgBehaviorScore: avgScore,
  };
}

function emptyPeriod(): PeriodSummary {
  return { netPnl: 0, grossPnl: 0, totalFees: 0, winRate: 0, tradeCount: 0, tradingDays: 0, avgBehaviorScore: null };
}

// ── KPI Tile ─────────────────────────────────────────────────────────────────

const PERIOD_CARD_COLORS = ["#1E3A8A", "#1D4ED8", "#2563EB", "#3B82F6"];

interface KpiTileProps {
  title: string;
  sublabel?: string;
  tileKey: string;
  color: string;
  current: PeriodSummary;
  previous: PeriodSummary | null;
  isLoading?: boolean;
  onClick?: () => void;
  active?: boolean;
}

function DeltaBadge({ current, previous, format: fmt }: { current: number; previous: number; format: (n: number) => string }) {
  if (previous === 0 && current === 0) return null;
  const delta = current - previous;
  const pct = previous !== 0 ? Math.round(Math.abs(delta / previous) * 100) : null;
  const up = delta > 0;
  const flat = delta === 0;
  if (flat) return <span className="flex items-center gap-0.5 text-muted-foreground text-[11px]"><Minus className="h-3 w-3" />—</span>;
  return (
    <span className={cn(
      "flex items-center gap-0.5 text-[11px] font-medium",
      up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
    )}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? "+" : ""}{fmt(delta)}{pct != null ? ` (${pct}%)` : ""}
    </span>
  );
}

function KpiTile({ title, sublabel, tileKey, color, current, previous, isLoading, onClick, active }: KpiTileProps) {
  if (isLoading) {
    return (
      <div className="rounded-lg overflow-hidden border border-border min-w-[200px] shrink-0">
        <div className="h-10 w-full" style={{ backgroundColor: color }} />
        <div className="bg-card p-4 space-y-2">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    );
  }

  const hasTrades = current.tradeCount > 0;
  return (
    <div
      onClick={onClick}
      className="rounded-lg overflow-hidden shrink-0 min-w-[200px] cursor-pointer transition-all hover:shadow-lg border border-border"
      style={active ? { boxShadow: `0 0 0 2px ${color}, 0 4px 16px ${color}30` } : undefined}
    >
      <div className="px-4 py-2.5 flex items-center justify-between" style={{ backgroundColor: color }}>
        <div>
          <p className="text-[11px] uppercase tracking-wider font-bold text-white/95">{title}</p>
          {sublabel && <p className="text-[9px] text-white/60 mt-0.5">{sublabel}</p>}
        </div>
        {active && <span className="text-[9px] text-white/70 font-medium">● selected</span>}
      </div>

      <div className="bg-card p-4">
        {!hasTrades ? (
          <p className="text-sm text-muted-foreground italic">No trades</p>
        ) : (
          <>
            <p className={cn("text-2xl font-bold leading-none mb-1", pnlColor(current.netPnl))}>
              {fmt$(current.netPnl)}
            </p>
            <div className="flex items-center gap-2 mb-2.5">
              {previous && <DeltaBadge current={current.netPnl} previous={previous.netPnl} format={fmt$} />}
              {!previous && current.tradingDays > 0 && (
                <span className="text-[11px] text-muted-foreground">{current.tradingDays}d · {current.tradeCount}t</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
              <span className="text-muted-foreground">Gross P&L</span>
              <span className={cn("font-medium tabular-nums", pnlColor(current.grossPnl))}>{fmt$(current.grossPnl)}</span>
              <span className="text-muted-foreground">Expenses</span>
              <span className="font-medium tabular-nums text-amber-600 dark:text-amber-400">
                {current.totalFees > 0 ? `-${fmt$(current.totalFees)}` : "$0"}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}


// ── Year Heatmap ──────────────────────────────────────────────────────────────

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DAY_LABELS  = ["","M","","W","","F",""];

function YearView({ year, calView, onDrillMonth }: { year: number; calView: CalView; onDrillMonth: (d: Date) => void }) {
  const [tooltip, setTooltip] = useState<{ day: DayEntry; x: number; y: number } | null>(null);

  const { data, isLoading } = useQuery<{ year: string; days: DayEntry[]; yearSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number } }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-5 w-48" /><Skeleton className="h-28 w-full" /></div>;

  const dayMap: Map<string, DayEntry> = new Map((data?.days ?? []).map(d => [d.date, d] as [string, DayEntry]));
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
              <><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400/80 inline-block" />75+</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400/80 inline-block" />55–74</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400/80 inline-block" />{"<55"}</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block border border-slate-200 dark:border-slate-700" />None</span></>
            ) : (
              <><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400/80 inline-block" />Profit</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400/80 inline-block" />Loss</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block border border-slate-200 dark:border-slate-700" />None</span></>
            )}
            <span className="text-muted-foreground/60 ml-2">Click any day to drill in</span>
          </div>
        </div>
      </div>
      {tooltip && (
        <div className="fixed z-50 pointer-events-none bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5" style={{ left: tooltip.x + 14, top: tooltip.y - 72 }}>
          <div className="font-semibold text-foreground">{tooltip.day.date}</div>
          {tooltip.day.behaviorScore != null && <div className={scoreColor(tooltip.day.behaviorScore)}>Score {tooltip.day.behaviorScore} · {scoreLabel(tooltip.day.behaviorScore)}</div>}
          <div className="text-muted-foreground">{tooltip.day.tradeCount} trades</div>
          <div className={pnlColor(tooltip.day.netPnl)}>{fmt$(tooltip.day.netPnl)} net</div>
        </div>
      )}
    </div>
  );
}

// ── Month Calendar ────────────────────────────────────────────────────────────

function MonthView({ currentDate, calView, calendarData, isLoadingCalendar }: {
  currentDate: Date;
  calView: CalView;
  calendarData: { days: DayEntry[]; monthSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number } } | undefined;
  isLoadingCalendar: boolean;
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

  const dayMap: Map<string, DayEntry> = new Map((calendarData?.days ?? []).map(d => [d.date, d] as [string, DayEntry]));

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
          <><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />Disciplined 75+</span><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300 inline-block" />Mixed 55–74</span><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" />Reactive {"<55"}</span></>
        ) : (
          <><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />Profit</span><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" />Loss</span></>
        )}
      </div>
    </div>
  );
}

// ── Dashboard tabs ────────────────────────────────────────────────────────────

const TABS: { key: DashTab; label: string; icon: React.ElementType }[] = [
  { key: "overview",  label: "Overview",          icon: LayoutDashboardIcon },
  { key: "calendar",  label: "Calendar",           icon: CalendarDays },
  { key: "pnl",       label: "P&L Breakdown",     icon: BarChart2 },
  { key: "behavior",  label: "Behavior",           icon: Brain },
  { key: "strategy",  label: "Strategy & Assets",  icon: Target },
  { key: "trends",    label: "Trends",             icon: TrendingUp },
  { key: "heatmaps",  label: "Heatmaps",           icon: MapIcon },
];

function LayoutDashboardIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" />
    </svg>
  );
}

// ── Recent Trades by Pair ─────────────────────────────────────────────────────

interface PairStats {
  symbol: string;
  market: string;
  exchange: string;
  tradeCount: number;
  winCount: number;
  netPnl: number;
  totalFees: number;
  lastTraded: string;
}

function RecentTradesByPair() {
  const { data, isLoading } = useQuery<{ byPair: PairStats[]; totalTrades: number }>({
    queryKey: ["tba-trades-summary"],
    queryFn: () => fetch("/api/tba/trades/summary?days=90").then(r => r.json()),
    staleTime: 60_000,
  });

  const pairs = data?.byPair ?? [];

  const byMarket = useMemo(() => {
    const map = new Map<string, PairStats[]>();
    for (const p of pairs) {
      const market = p.market || "Spot";
      if (!map.has(market)) map.set(market, []);
      map.get(market)!.push(p);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [pairs]);

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-3/4" />
      </div>
    );
  }

  if (pairs.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center">
        <Layers className="h-8 w-8 text-muted-foreground/30" />
        <div>
          <p className="font-semibold text-foreground">No trades in the last 90 days</p>
          <p className="text-sm text-muted-foreground mt-1">Import trades to see your pair-level breakdown here.</p>
        </div>
        <Link href="/import">
          <span className="flex items-center gap-1 text-sm text-primary hover:underline font-medium">
            Import trades <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {byMarket.map(([market, marketPairs]) => (
        <div key={market} className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-muted/30">
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{market}</p>
            <span className="ms-auto text-xs text-muted-foreground">{marketPairs.length} pair{marketPairs.length !== 1 ? "s" : ""}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[480px]">
              <thead>
                <tr className="border-b border-border/60">
                  <th className="text-start px-4 py-2 text-xs text-muted-foreground font-medium">Pair</th>
                  <th className="text-center px-3 py-2 text-xs text-muted-foreground font-medium">Trades</th>
                  <th className="text-center px-3 py-2 text-xs text-muted-foreground font-medium">Win %</th>
                  <th className="text-end px-4 py-2 text-xs text-muted-foreground font-medium">Net PnL</th>
                  <th className="text-end px-3 py-2 text-xs text-muted-foreground font-medium hidden md:table-cell">Fees</th>
                  <th className="text-end px-4 py-2 text-xs text-muted-foreground font-medium hidden md:table-cell">Last Trade</th>
                </tr>
              </thead>
              <tbody>
                {marketPairs.map((p, i) => {
                  const wr = p.tradeCount > 0 ? Math.round((p.winCount / p.tradeCount) * 100) : 0;
                  return (
                    <tr key={`${p.symbol}-${i}`} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-foreground">{p.symbol}</span>
                        {p.exchange && <span className="text-[10px] text-muted-foreground ms-2">{p.exchange}</span>}
                      </td>
                      <td className="text-center px-3 py-2.5 text-muted-foreground">{p.tradeCount}</td>
                      <td className="text-center px-3 py-2.5">
                        <span className={cn("font-medium", wr >= 50 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500")}>
                          {wr}%
                        </span>
                      </td>
                      <td className={cn("text-end px-4 py-2.5 font-semibold tabular-nums", pnlColor(p.netPnl))}>
                        {fmt$(p.netPnl)}
                      </td>
                      <td className="text-end px-3 py-2.5 text-muted-foreground text-xs hidden md:table-cell tabular-nums">
                        ${p.totalFees.toFixed(2)}
                      </td>
                      <td className="text-end px-4 py-2.5 text-muted-foreground text-xs hidden md:table-cell">
                        {p.lastTraded}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Stub Tab Content ──────────────────────────────────────────────────────────

function ComingSoonCard({ icon: Icon, title, desc, linkTo }: { icon: React.ElementType; title: string; desc: string; linkTo?: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-8 flex flex-col items-center justify-center gap-3 min-h-[240px] text-center">
      <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
        <Icon className="h-6 w-6 text-primary" />
      </div>
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">{desc}</p>
      </div>
      {linkTo && (
        <Link href={linkTo}>
          <span className="flex items-center gap-1 text-sm text-primary hover:underline font-medium">
            View full page <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      )}
    </div>
  );
}

function PnlTab() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {["Gross PnL", "Fees", "Funding", "Net PnL"].map(label => (
          <div key={label} className="bg-card border border-border rounded-xl p-4 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
            <p className="text-2xl font-bold text-muted-foreground/50">—</p>
            <p className="text-xs text-muted-foreground">Import trades to unlock</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {["By Exchange", "By Symbol", "By Strategy"].map(label => (
          <div key={label} className="bg-card border border-border rounded-xl p-5">
            <p className="text-sm font-semibold text-foreground mb-3">{label}</p>
            <div className="flex flex-col items-center justify-center h-24 gap-2">
              <Layers className="h-6 w-6 text-muted-foreground/30" />
              <p className="text-xs text-muted-foreground text-center">Import & tag trades to see breakdowns</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BehaviorTab({ data }: { data: any }) {
  if (!data) return <ComingSoonCard icon={Brain} title="Behavior Analysis" desc="Tag your trades with behavioral labels to unlock deep behavioral analytics." linkTo="/behavior" />;
  const score = data.overallScore as number;
  const metrics = data.metrics as any;
  const items = [
    { label: "Win Rate",         value: `${(metrics.winRate * 100).toFixed(1)}%`, good: metrics.winRate >= 0.5 },
    { label: "Profit Factor",    value: metrics.profitFactor.toFixed(2),         good: metrics.profitFactor >= 1 },
    { label: "Expectancy",       value: `$${metrics.expectancy.toFixed(2)}`,     good: metrics.expectancy >= 0 },
    { label: "Revenge Rate",     value: `${(metrics.revengeTradeRate * 100).toFixed(0)}%`, good: metrics.revengeTradeRate < 0.1 },
    { label: "Overtrading",      value: `${metrics.overtradingScore}`,           good: metrics.overtradingScore < 30 },
    { label: "Post-Loss Sizing", value: `${(metrics.postLossSizeIncrease * 100).toFixed(0)}%`, good: metrics.postLossSizeIncrease < 0.1 },
    { label: "Avg Hold (Win)",   value: `${metrics.avgHoldingWinnerHours.toFixed(1)}h`, good: null },
    { label: "Avg Hold (Loss)",  value: `${metrics.avgHoldingLoserHours.toFixed(1)}h`, good: null },
  ];
  return (
    <div className="space-y-5">
      <div className={cn("bg-card border rounded-xl p-5 flex items-center gap-4", scoreBg(score))}>
        <div className="text-center shrink-0">
          <p className={cn("text-4xl font-bold", scoreColor(score))}>{score}</p>
          <p className={cn("text-xs font-medium mt-0.5", scoreColor(score))}>{scoreLabel(score)}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">Behavior Score</p>
          <p className="text-xs text-muted-foreground mt-0.5">Based on your trading patterns this period. Score above 75 = disciplined, 55–74 = mixed, below 55 = reactive.</p>
          <Link href="/behavior"><span className="flex items-center gap-1 text-xs text-primary hover:underline mt-2 font-medium">Full analysis <ArrowUpRight className="h-3 w-3" /></span></Link>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {items.map(({ label, value, good }) => (
          <div key={label} className="bg-card border border-border rounded-xl p-3 space-y-0.5">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
            <p className={cn("text-lg font-bold", good == null ? "text-foreground" : good ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Period comparison system ──────────────────────────────────────────────────

type PeriodMode = "weeks" | "months" | "quarters" | "years";

interface PeriodCard {
  key: string;
  label: string;
  sublabel: string;
  from: string;
  to: string;
  color: string;
}

const PERIOD_MODES: { id: PeriodMode; label: string }[] = [
  { id: "weeks",    label: "Weeks" },
  { id: "months",   label: "Months" },
  { id: "quarters", label: "Quarters" },
  { id: "years",    label: "Years" },
];

function buildPeriodCards(mode: PeriodMode, today: Date): PeriodCard[] {
  const fmtD = (d: Date) => format(d, "yyyy-MM-dd");
  const colors = PERIOD_CARD_COLORS;

  if (mode === "weeks") {
    return [0, 1, 2, 3].map(i => {
      const ref = subWeeks(today, i);
      const start = startOfWeek(ref, { weekStartsOn: 1 });
      const end = i === 0 ? today : endOfWeek(ref, { weekStartsOn: 1 });
      return {
        key: `week_${i}`,
        label: i === 0 ? "This Week" : i === 1 ? "Last Week" : `${i}W Ago`,
        sublabel: format(start, "MMM d") + (i === 0 ? " – now" : " – " + format(end, "MMM d")),
        from: fmtD(start), to: fmtD(end), color: colors[i],
      };
    });
  }
  if (mode === "months") {
    return [0, 1, 2, 3].map(i => {
      const ref = subMonths(today, i);
      const start = startOfMonth(ref);
      const end = i === 0 ? today : endOfMonth(ref);
      return {
        key: `month_${i}`,
        label: i === 0 ? "This Month" : i === 1 ? "Last Month" : format(ref, "MMM yyyy"),
        sublabel: format(start, "MMM d") + (i === 0 ? " – now" : " – " + format(end, "MMM d")),
        from: fmtD(start), to: fmtD(end), color: colors[i],
      };
    });
  }
  if (mode === "quarters") {
    return [0, 1, 2, 3].map(i => {
      const ref = subQuarters(today, i);
      const start = startOfQuarter(ref);
      const end = i === 0 ? today : endOfQuarter(ref);
      const q = getQuarter(ref);
      return {
        key: `quarter_${i}`,
        label: i === 0 ? "This Quarter" : i === 1 ? "Last Quarter" : `Q${q} ${format(ref, "yyyy")}`,
        sublabel: format(start, "MMM d") + (i === 0 ? " – now" : " – " + format(end, "MMM d")),
        from: fmtD(start), to: fmtD(end), color: colors[i],
      };
    });
  }
  return [0, 1, 2, 3].map(i => {
    const ref = subYears(today, i);
    const start = startOfYear(ref);
    const end = i === 0 ? today : endOfYear(ref);
    return {
      key: `year_${i}`,
      label: i === 0 ? "This Year" : format(ref, "yyyy"),
      sublabel: i === 0 ? format(start, "MMM d") + " – now" : format(ref, "yyyy"),
      from: fmtD(start), to: fmtD(end), color: colors[i],
    };
  });
}

type PairRow = {
  symbol: string; market: string; exchange: string;
  tradeCount: number; winCount: number; netPnl: number;
  grossPnl: number; totalFees: number; lastTraded: string;
};

type ColKey = "trades" | "winPct" | "grossPnl" | "fees" | "netPnl";

const COL_DEFS: { key: ColKey; label: string; on: boolean }[] = [
  { key: "trades",   label: "Trades",    on: true },
  { key: "winPct",   label: "Win %",     on: true },
  { key: "grossPnl", label: "Gross P&L", on: false },
  { key: "fees",     label: "Fees",      on: true },
  { key: "netPnl",   label: "Net PnL",   on: true },
];

function TradesByPairPanel({ label, dateRange, onClose }: {
  label: string;
  dateRange: { from: string; to: string };
  onClose: () => void;
}) {
  const [collapsedMarkets, setCollapsedMarkets] = useState<Set<string>>(new Set());
  const [visibleCols, setVisibleCols] = useState<Set<ColKey>>(
    () => new Set(COL_DEFS.filter(c => c.on).map(c => c.key))
  );
  const [showColChooser, setShowColChooser] = useState(false);

  const { data, isLoading } = useQuery<{ byPair: PairRow[] }>({
    queryKey: ["trades-by-pair", dateRange.from, dateRange.to],
    queryFn: () => fetch(`/api/tba/trades/summary?from=${dateRange.from}&to=${dateRange.to}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const byPair = data?.byPair ?? [];
  const markets: Record<string, PairRow[]> = {};
  for (const p of byPair) {
    const m = p.market || "Spot";
    if (!markets[m]) markets[m] = [];
    markets[m].push(p);
  }

  const toggleMarket = (market: string) =>
    setCollapsedMarkets(prev => {
      const next = new Set(prev);
      next.has(market) ? next.delete(market) : next.add(market);
      return next;
    });

  const toggleCol = (col: ColKey) =>
    setVisibleCols(prev => {
      const next = new Set(prev);
      next.has(col) ? next.delete(col) : next.add(col);
      return next;
    });

  return (
    <div className="mt-4 border border-border rounded-xl overflow-hidden bg-card">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/30">
        <p className="text-xs font-semibold text-foreground">
          Trades by Pair — <span className="text-primary">{label}</span>
        </p>
        <div className="flex items-center gap-1">
          <div className="relative">
            <button
              onClick={() => setShowColChooser(v => !v)}
              className="h-6 px-2 flex items-center gap-1 rounded text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors border border-border/50"
            >
              <Columns className="h-3 w-3" />
              Columns
            </button>
            {showColChooser && (
              <div className="absolute end-0 top-8 z-50 bg-card border border-border rounded-lg shadow-xl p-2 min-w-[140px] space-y-0.5">
                {COL_DEFS.map(col => (
                  <label key={col.key} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted/50 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={visibleCols.has(col.key)}
                      onChange={() => toggleCol(col.key)}
                      className="rounded accent-primary"
                    />
                    {col.label}
                  </label>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {isLoading ? (
        <div className="p-4 space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-8 w-full" />)}</div>
      ) : byPair.length === 0 ? (
        <p className="text-sm text-muted-foreground italic p-4">No trades in this period.</p>
      ) : (
        <div className="divide-y divide-border/50">
          {Object.entries(markets).map(([market, pairs]) => {
            const isCollapsed = collapsedMarkets.has(market);
            const totTrades = pairs.reduce((s, p) => s + p.tradeCount, 0);
            const totWins   = pairs.reduce((s, p) => s + p.winCount,   0);
            const totGross  = pairs.reduce((s, p) => s + (p.grossPnl ?? 0), 0);
            const totFees   = pairs.reduce((s, p) => s + p.totalFees,  0);
            const totNet    = pairs.reduce((s, p) => s + p.netPnl,     0);
            const totWinPct = totTrades > 0 ? Math.round((totWins / totTrades) * 100) : 0;

            return (
              <div key={market}>
                <div
                  className="px-4 py-2 bg-muted/20 flex items-center justify-between cursor-pointer select-none hover:bg-muted/30 transition-colors"
                  onClick={() => toggleMarket(market)}
                >
                  <div className="flex items-center gap-2">
                    <ChevronRight className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-150", !isCollapsed && "rotate-90")} />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{market}</span>
                    <span className="text-[10px] text-muted-foreground/60">{pairs.length} pair{pairs.length !== 1 ? "s" : ""} · {totTrades} trades</span>
                  </div>
                  {isCollapsed && (
                    <div className="flex items-center gap-3 text-xs">
                      <span className={cn("font-semibold", totWinPct >= 50 ? "text-emerald-500" : "text-red-500")}>{totWinPct}% win</span>
                      <span className="text-muted-foreground">-{fmt$(totFees)} fees</span>
                      <span className={cn("font-bold", totNet >= 0 ? "text-emerald-500" : "text-red-500")}>
                        {totNet >= 0 ? "+" : ""}{fmt$(totNet)} net
                      </span>
                    </div>
                  )}
                </div>
                {!isCollapsed && (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/40 bg-muted/10">
                        <th className="text-start px-4 py-2 font-medium text-muted-foreground">Pair</th>
                        {visibleCols.has("trades")   && <th className="text-end px-3 py-2 font-medium text-muted-foreground">Trades</th>}
                        {visibleCols.has("winPct")   && <th className="text-end px-3 py-2 font-medium text-muted-foreground">Win %</th>}
                        {visibleCols.has("grossPnl") && <th className="text-end px-3 py-2 font-medium text-muted-foreground">Gross P&L</th>}
                        {visibleCols.has("fees")     && <th className="text-end px-3 py-2 font-medium text-muted-foreground hidden sm:table-cell">Fees</th>}
                        {visibleCols.has("netPnl")   && <th className="text-end px-4 py-2 font-medium text-muted-foreground">Net PnL</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {pairs.map((p, i) => {
                        const wr = p.tradeCount > 0 ? Math.round((p.winCount / p.tradeCount) * 100) : 0;
                        return (
                          <tr key={i} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors">
                            <td className="px-4 py-2.5 font-medium text-foreground">
                              {p.symbol}
                              {p.exchange && <span className="ms-1.5 text-[10px] text-muted-foreground font-normal">{p.exchange}</span>}
                            </td>
                            {visibleCols.has("trades") && <td className="text-end px-3 py-2.5">{p.tradeCount}</td>}
                            {visibleCols.has("winPct") && (
                              <td className={cn("text-end px-3 py-2.5 font-medium", wr >= 50 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                                {p.tradeCount > 0 ? `${wr}%` : "—"}
                              </td>
                            )}
                            {visibleCols.has("grossPnl") && (
                              <td className={cn("text-end px-3 py-2.5 font-medium",
                                (p.grossPnl ?? 0) > 0 ? "text-emerald-600 dark:text-emerald-400" :
                                (p.grossPnl ?? 0) < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                                {(p.grossPnl ?? 0) >= 0 ? "+" : ""}{fmt$(p.grossPnl ?? 0)}
                              </td>
                            )}
                            {visibleCols.has("fees") && <td className="text-end px-3 py-2.5 text-muted-foreground hidden sm:table-cell">-{fmt$(p.totalFees)}</td>}
                            {visibleCols.has("netPnl") && (
                              <td className={cn("text-end px-4 py-2.5 font-bold",
                                p.netPnl > 0 ? "text-emerald-600 dark:text-emerald-400" :
                                p.netPnl < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                                {p.netPnl >= 0 ? "+" : ""}{fmt$(p.netPnl)}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border/40 bg-muted/10">
                        <td className="px-4 py-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Total</td>
                        {visibleCols.has("trades")   && <td className="text-end px-3 py-2 text-xs font-medium">{totTrades}</td>}
                        {visibleCols.has("winPct")   && <td className={cn("text-end px-3 py-2 text-xs font-medium", totWinPct >= 50 ? "text-emerald-500" : "text-red-500")}>{totWinPct}%</td>}
                        {visibleCols.has("grossPnl") && <td className={cn("text-end px-3 py-2 text-xs font-medium", totGross >= 0 ? "text-emerald-500" : "text-red-500")}>{totGross >= 0 ? "+" : ""}{fmt$(totGross)}</td>}
                        {visibleCols.has("fees")     && <td className="text-end px-3 py-2 text-xs text-muted-foreground hidden sm:table-cell">-{fmt$(totFees)}</td>}
                        {visibleCols.has("netPnl")   && <td className={cn("text-end px-4 py-2 text-xs font-bold", totNet >= 0 ? "text-emerald-500" : "text-red-500")}>{totNet >= 0 ? "+" : ""}{fmt$(totNet)}</td>}
                      </tr>
                    </tfoot>
                  </table>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<DashTab>("overview");
  const [dashView, setDashView] = useState<DashView>("month");
  const [calView, setCalView] = useState<CalView>("score");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [periodMode, setPeriodMode] = useState<PeriodMode>(
    () => (localStorage.getItem("tb_period_mode") as PeriodMode) ?? "months"
  );
  const { t } = useI18n();

  const year = currentDate.getFullYear();
  const monthStr = format(currentDate, "yyyy-MM");
  const prevYear = year - 1;

  const { data: calendarData, isLoading: isLoadingCalendar } = useGetTbaCalendar({ month: monthStr });
  const { data: insightsData, isLoading: isLoadingInsights } = useGetTbaBehaviorInsights({ period: "month" });

  const { data: yearData, isLoading: isLoadingYear } = useQuery<{ days: DayEntry[] }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const { data: prevYearData } = useQuery<{ days: DayEntry[] }>({
    queryKey: ["tba-calendar-year", prevYear],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${prevYear}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const { data: behaviorData } = useQuery({
    queryKey: ["tba-behavior-month"],
    queryFn: () => fetch("/api/tba/behavior?period=month").then(r => r.json()),
    staleTime: 60_000,
  });

  const allDays = useMemo(() => [
    ...(prevYearData?.days ?? []),
    ...(yearData?.days ?? []),
  ], [yearData, prevYearData]);

  // ── KPI period cards
  const today = new Date();

  const periodCards = useMemo(
    () => buildPeriodCards(periodMode, today),
    [periodMode]
  );

  const kpiData = useMemo(
    () => periodCards.map(card => ({
      ...card,
      summary: aggregateDays(allDays, card.from, card.to),
    })),
    [allDays, periodCards]
  );

  const tradingDays = calendarData?.days.filter(d => d.tradeCount > 0) ?? [];
  const avgScore = tradingDays.length
    ? Math.round(tradingDays.reduce((s, d) => s + (d.behaviorScore ?? 50), 0) / tradingDays.length)
    : null;
  const summary = calendarData?.monthSummary;

  const allInsights = insightsData?.insights ?? [];
  const coachInsights = [
    ...allInsights.filter(i => i.severity === "critical" || i.severity === "warning"),
    ...allInsights.filter(i => i.severity === "positive"),
  ].slice(0, 5);

  const handleDrillMonth = (date: Date) => { setCurrentDate(date); setDashView("month"); };

  return (
    <div className="space-y-0 pb-10">

      {/* ── DASHBOARD TAB BAR ─────────────────────────────────────────── */}
      <div className="flex items-center gap-1 border-b border-border mb-5 -mx-4 md:-mx-8 px-4 md:px-8 overflow-x-auto no-scrollbar">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={cn(
              "flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all shrink-0",
              activeTab === key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ── TAB CONTENT ───────────────────────────────────────────────── */}

      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* ── Period Comparison KPI tiles (overview only) */}
          <div>
            <div className="flex items-center gap-1.5 mb-3 flex-wrap">
              <span className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground shrink-0 me-1">Compare:</span>
              {PERIOD_MODES.map(mode => (
                <button
                  key={mode.id}
                  onClick={() => {
                    setPeriodMode(mode.id);
                    localStorage.setItem("tb_period_mode", mode.id);
                    setSelectedCard(null);
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border",
                    periodMode === mode.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
                  )}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
              {kpiData.map(card => (
                <KpiTile
                  key={card.key}
                  title={card.label}
                  sublabel={card.sublabel}
                  tileKey={card.key}
                  color={card.color}
                  current={card.summary}
                  previous={null}
                  isLoading={isLoadingYear}
                  onClick={() => setSelectedCard(selectedCard === card.key ? null : card.key)}
                  active={selectedCard === card.key}
                />
              ))}
            </div>
            {selectedCard && (() => {
              const card = kpiData.find(c => c.key === selectedCard);
              return card ? (
                <TradesByPairPanel
                  label={card.label}
                  dateRange={{ from: card.from, to: card.to }}
                  onClose={() => setSelectedCard(null)}
                />
              ) : null;
            })()}
          </div>

          {/* ── AI Coach */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <BrainCircuit className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">AI Coach — This Month</h2>
            </div>
            {isLoadingInsights ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1,2,3,4].map(i => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
              </div>
            ) : coachInsights.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {coachInsights.map(insight => (
                  <div key={insight.id} className={cn("p-3 rounded-xl border space-y-1", insight.severity === "critical" ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800" : insight.severity === "warning" ? "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800" : "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800")}>
                    <p className={cn("font-semibold text-[10px] uppercase tracking-wide", insight.severity === "critical" ? "text-red-700 dark:text-red-400" : insight.severity === "warning" ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400")}>{insight.title}</p>
                    <p className="text-muted-foreground leading-relaxed text-xs">{insight.description}</p>
                    {insight.dataPoint && <p className="text-[10px] font-mono text-foreground/60">{insight.dataPoint}</p>}
                    {insight.action && <p className="text-[10px] text-foreground/70 pt-1 border-t border-border/40">→ {insight.action}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">Tag your trades to unlock behavioral coaching insights.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === "calendar" && (
        <div className="space-y-5">
          {/* Controls Row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
                <button onClick={() => setDashView("year")} className={cn("px-3 py-1.5 font-medium transition-colors", dashView === "year" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}>Year</button>
                <button onClick={() => setDashView("month")} className={cn("px-3 py-1.5 font-medium transition-colors", dashView === "month" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}>Month</button>
              </div>
              <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
                <Button variant="ghost" size="icon" onClick={() => dashView === "year" ? setCurrentDate(d => subYears(d, 1)) : setCurrentDate(d => subMonths(d, 1))}><ChevronLeft className="h-4 w-4" /></Button>
                <span className="w-32 text-center font-semibold tracking-tight text-sm">{dashView === "year" ? String(year) : format(currentDate, "MMMM yyyy")}</span>
                <Button variant="ghost" size="icon" onClick={() => dashView === "year" ? setCurrentDate(d => addYears(d, 1)) : setCurrentDate(d => addMonths(d, 1))}><ChevronRight className="h-4 w-4" /></Button>
              </div>
              {dashView === "month" && avgScore != null && (
                <div className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium", scoreBg(avgScore))}>
                  <Flame className={cn("h-3 w-3", scoreColor(avgScore))} />
                  <span className={scoreColor(avgScore)}>avg {avgScore} · {scoreLabel(avgScore)}</span>
                </div>
              )}
            </div>
            <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
              <button onClick={() => setCalView("score")} className={cn("px-3 py-1.5 font-medium transition-colors", calView === "score" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}>Behavior</button>
              <button onClick={() => setCalView("pnl")} className={cn("px-3 py-1.5 font-medium transition-colors", calView === "pnl" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}>P&L</button>
            </div>
          </div>

          {/* Calendar + Coach */}
          <div className={dashView === "year" ? "space-y-4" : "grid grid-cols-1 xl:grid-cols-4 gap-6"}>
            {dashView === "year" ? (
              <div className="bg-card border border-border rounded-xl p-5">
                <YearView year={year} calView={calView} onDrillMonth={handleDrillMonth} />
              </div>
            ) : (
              <>
                <div className="xl:col-span-3 bg-card border border-border rounded-xl p-5">
                  <MonthView currentDate={currentDate} calView={calView} calendarData={calendarData as any} isLoadingCalendar={isLoadingCalendar} />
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
                      {coachInsights.map(insight => (
                        <div key={insight.id} className={cn("p-3 rounded-xl border space-y-1", insight.severity === "critical" ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800" : insight.severity === "warning" ? "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800" : "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800")}>
                          <p className={cn("font-semibold text-[10px] uppercase tracking-wide", insight.severity === "critical" ? "text-red-700 dark:text-red-400" : insight.severity === "warning" ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400")}>{insight.title}</p>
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
                        <div className="p-2 rounded-lg bg-muted/30"><p className="text-base font-bold">{summary.tradingDays}</p><p className="text-muted-foreground text-[10px]">days</p></div>
                        <div className="p-2 rounded-lg bg-muted/30"><p className="text-base font-bold">{summary.totalTrades}</p><p className="text-muted-foreground text-[10px]">trades</p></div>
                        <div className="p-2 rounded-lg bg-muted/30 col-span-2"><p className={cn("text-base font-bold", pnlColor(summary.totalNetPnl))}>{fmt$(summary.totalNetPnl)}</p><p className="text-muted-foreground text-[10px]">net P&L</p></div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === "pnl" && <PnlTab />}

      {activeTab === "behavior" && <BehaviorTab data={behaviorData} />}

      {activeTab === "strategy" && (
        <ComingSoonCard icon={Target} title="Strategy & Asset Breakdown" desc="Performance by asset, setup, exchange, and time of day. Import and categorize trades to unlock." />
      )}

      {activeTab === "trends" && (
        <ComingSoonCard icon={TrendingUp} title="Performance Trends" desc="PnL trend, behavior trend, win rate trend over time. Available once you have at least 7 days of trade data." />
      )}

      {activeTab === "heatmaps" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">Quick Heatmap Preview</p>
            <Link href="/heatmaps">
              <span className="flex items-center gap-1 text-sm text-primary hover:underline font-medium">
                Full heatmap analysis <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <YearView year={year} calView={calView} onDrillMonth={handleDrillMonth} />
          </div>
        </div>
      )}

    </div>
  );
}
