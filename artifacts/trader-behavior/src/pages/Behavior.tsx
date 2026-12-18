import React, { useState } from "react";
import { getJson } from "@/lib/get-json";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Timer, BarChart2, Activity, Flame, Heart, Target, Grid3x3 } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, CartesianGrid, ReferenceLine,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import { useReportSeen } from "@/components/Guide";
import { cn } from "@/lib/utils";
import BehaviorEvidence, { type Evidence } from "@/components/BehaviorEvidence";
import TimeRangePicker, { useTimeRange, buildRangeQuery } from "@/components/TimeRangePicker";

/* ── Fear & Greed ─────────────────────────────────────────────────────── */

interface FGSourceEntry { date: string; value: number; classification: string }
interface FGSource {
  id: string; name: string; available: boolean;
  current: number | null; classification: string | null;
  history: FGSourceEntry[];
}
interface FGMultiResponse {
  composite: { score: number | null; classification: string | null; sourcesAvailable: number; sourcesTotal: number };
  sources: FGSource[];
  compositeHistory: { date: string; value: number | null; classification: string | null; contributors: string[] }[];
  timeframe: string;
}

const FG_COLOR = (v: number) =>
  v >= 75 ? "#f97316" : v >= 55 ? "#facc15" : v >= 45 ? "#a3a3a3" : v >= 25 ? "#60a5fa" : "#3b82f6";

const FG_LABEL_COLOR = (cls: string) => ({
  "Extreme Fear": "text-blue-400",
  Fear: "text-sky-400",
  Neutral: "text-gray-400",
  Greed: "text-yellow-400",
  "Extreme Greed": "text-orange-400",
})[cls] ?? "text-foreground";

const SOURCE_COLORS: Record<string, string> = {
  alternative_me: "#60a5fa",
  coinglass: "#8b5cf6",
  social_sentiment: "#22c55e",
};

type FGTimeframe = "24h" | "7d" | "30d";

function deriveAutoTimeframe(preset: string): FGTimeframe {
  if (preset === "7d") return "7d";
  if (preset === "24h" || preset === "custom") return "24h";
  return "30d";
}

function FearGreedWidget({ globalPreset }: { globalPreset?: string }) {
  const { t } = useI18n();
  const autoTf = deriveAutoTimeframe(globalPreset ?? "30d");
  const [userOverride, setUserOverride] = useState<FGTimeframe | null>(null);
  const timeframe = userOverride ?? autoTf;

  const { data, isLoading } = useQuery<FGMultiResponse>({
    queryKey: ["fear-greed-multi", timeframe],
    queryFn: async () => { const r = await fetch(`/api/tba/fear-greed-multi?timeframe=${timeframe}`); if (!r.ok) throw new Error("Failed to fetch Fear & Greed data"); return r.json(); },
    staleTime: 3_600_000,
  });

  if (isLoading) return <Skeleton className="h-44 w-full rounded-xl" />;
  if (!data) return null;

  const score = data.composite.score;
  const cls = data.composite.classification;

  interface FGChartPoint {
    date: string;
    composite: number | null;
    contributors: string[];
    [sourceId: string]: string | number | null | string[];
  }

  const chartData: FGChartPoint[] = data.compositeHistory
    .filter(d => d.value != null)
    .map(d => {
      const point: FGChartPoint = {
        date: new Date(d.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        composite: d.value,
        contributors: d.contributors,
      };
      for (const src of data.sources) {
        const entry = src.history.find(e => e.date === d.date);
        if (entry) point[src.id] = entry.value;
      }
      return point;
    });

  const timeframes: { key: FGTimeframe; label: string }[] = [
    { key: "24h", label: t("fearGreed.timeframe24h") },
    { key: "7d", label: t("fearGreed.timeframe7d") },
    { key: "30d", label: t("fearGreed.timeframe30d") },
  ];

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/20 flex-wrap">
        <Activity className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("fearGreed.title")}</h2>
        <div className="ms-auto flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">
            {data.composite.sourcesAvailable}/{data.composite.sourcesTotal} {t("fearGreed.sourcesAvailable")}
          </span>
          <div className="flex items-center gap-0.5 bg-muted/50 rounded-md p-0.5">
            {timeframes.map(tf => (
              <button
                key={tf.key}
                onClick={() => setUserOverride(tf.key)}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                  timeframe === tf.key
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-stretch gap-0 divide-x divide-border">
        <div className="flex flex-col items-center justify-center px-6 py-4 min-w-[120px] gap-1">
          {score != null ? (
            <>
              <span className="text-4xl font-black" style={{ color: FG_COLOR(score) }}>{score}</span>
              <span className={`text-xs font-semibold ${FG_LABEL_COLOR(cls ?? "")}`}>{cls}</span>
              <span className="text-[9px] text-muted-foreground/60 uppercase font-medium mt-0.5">{t("fearGreed.composite")}</span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">{t("fearGreed.unavailable")}</span>
          )}
        </div>
        <div className="flex-1 px-2 py-3">
          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height={110}>
              <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} width={24} />
                <ReferenceLine y={50} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" strokeWidth={0.8} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const pointData = payload[0]?.payload as FGChartPoint | undefined;
                    return (
                      <div className="bg-popover border border-border rounded-lg px-2.5 py-1.5 text-[10px] shadow-lg space-y-0.5">
                        <p className="text-muted-foreground">{label}</p>
                        {payload.map((p) => {
                          const key = String(p.dataKey ?? "");
                          const sourceName = key === "composite" ? t("fearGreed.composite") : data.sources.find(s => s.id === key)?.name ?? key;
                          return (
                            <p key={key} className="font-medium" style={{ color: String(p.color ?? "#888") }}>
                              {sourceName}: {p.value}
                            </p>
                          );
                        })}
                        {pointData?.contributors && pointData.contributors.length > 0 && (
                          <p className="text-muted-foreground/70 pt-0.5 border-t border-border/50">
                            {t("fearGreed.sourceLabel")}: {pointData.contributors.map(c => data.sources.find(s => s.id === c)?.name ?? c).join(", ")}
                          </p>
                        )}
                      </div>
                    );
                  }}
                />
                <Line type="monotone" dataKey="composite" stroke="#f59e0b" strokeWidth={2.5} dot={false} activeDot={{ r: 3 }} />
                {data.sources.filter(s => s.available && s.history.length > 1).map(src => (
                  <Line
                    key={src.id}
                    type="monotone"
                    dataKey={src.id}
                    stroke={SOURCE_COLORS[src.id] ?? "#888"}
                    strokeWidth={1}
                    dot={false}
                    strokeDasharray="4 2"
                    opacity={0.7}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : score != null ? (
            <div className="flex items-center justify-center h-[110px]">
              <div className="text-center space-y-1">
                <p className="text-3xl font-bold" style={{ color: FG_COLOR(score) }}>{score}</p>
                <p className="text-xs text-muted-foreground">{t("fearGreed.today")}</p>
              </div>
            </div>
          ) : null}
        </div>
        <div className="hidden md:flex flex-col justify-center px-4 py-3 gap-1.5 text-[10px]">
          {data.sources.map(src => (
            <div key={src.id} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full inline-block" style={{ background: src.available ? (SOURCE_COLORS[src.id] ?? "#888") : "#555" }} />
              <span className={src.available ? "text-foreground" : "text-muted-foreground line-through"}>{src.name}</span>
              {src.available && src.current != null && (
                <span className="font-bold" style={{ color: FG_COLOR(src.current) }}>{src.current}</span>
              )}
            </div>
          ))}
          <div className="flex items-center gap-1.5 border-t border-border pt-1 mt-0.5">
            <span className="h-2 w-2 rounded-full inline-block bg-amber-500" />
            <span className="text-foreground font-medium">{t("fearGreed.composite")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── types ────────────────────────────────────────────────────────────── */

interface HourlySlot {
  hour: number;
  tradeCount: number;
  avgPnl: number;
  totalPnl: number;
  winRate: number;
}

interface BehaviorData {
  period: string;
  evidence: Evidence;
  metrics: {
    winRate: number; profitFactor: number; expectancy: number;
    avgWinner: number; avgLoser: number;
    avgHoldingWinnerHours: number | null; avgHoldingLoserHours: number | null;
    tradesPerDay: number;
  };
  tagStats: { tag: string; tradeCount: number; totalPnl: number; avgPnl: number; winRate: number; pnlImpact: string }[];
  hourlyBreakdown?: HourlySlot[];
  bestPerformingHour: number | null;
  worstPerformingHour: number | null;
}

interface DeepBehaviorData {
  period: string;
  streakAnalysis: {
    longestWinStreak: number;
    longestLossStreak: number;
    avgWinStreakLength: number;
    avgLossStreakLength: number;
    pnlByStreakPosition: { position: number; avgPnl: number; count: number }[];
    avgPnlAfterWinStreak: number | null;
    avgPnlAfterLossStreak: number | null;
    totalStreaks: number;
  };
  emotionalCorrelation: {
    byEmotion: { state: string; avgPnl: number; totalPnl: number; tradeCount: number; winRate: number }[];
    bySleep: { quality: string; avgPnl: number; totalPnl: number; tradeCount: number; winRate: number }[];
    byPlanAdherence: { adherence: string; avgPnl: number; totalPnl: number; tradeCount: number; winRate: number }[];
    journaledDays: number;
    coverage: number;
  };
  strategyConsistency: {
    tagRate: number;
    weeklyTagConsistency: { week: string; tagRate: number; tradeCount: number }[];
    topTags: { tag: string; count: number }[];
  };
  heatmap: { day: number; dayName: string; hour: number; avgPnl: number; winRate: number; tradeCount: number }[];
}

/* ── helpers ──────────────────────────────────────────────────────────── */

function formatHour(h: number) {
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:00 ${ampm}`;
}

const EMOTION_COLORS: Record<string, string> = {
  focused: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
  confident: "text-green-400 bg-green-500/10 border-green-500/20",
  neutral: "text-gray-400 bg-muted/20 border-border",
  distracted: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  anxious: "text-rose-400 bg-rose-500/10 border-rose-500/20",
};

const SLEEP_COLORS: Record<string, string> = {
  good: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
  average: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  poor: "text-rose-400 bg-rose-500/10 border-rose-500/20",
};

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
            <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} interval={2} tickFormatter={v => `${v}h`} />
            <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={v => `$${v.toFixed(0)}`} width={42} />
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
      </div>
    </div>
  );
}

/* ── Avg hold time ────────────────────────────────────────────────────── */
function HoldTimeCards({ winner, loser }: { winner: number | null; loser: number | null }) {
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
            {winner != null ? winner.toFixed(1) : "—"}<span className="text-sm font-normal ms-1">{t("behavior.hours")}</span>
          </p>
          <p className="text-xs text-muted-foreground">{t("behavior.winners")}</p>
        </div>
        <div className="bg-rose-500/5 border border-rose-500/20 rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.lossHold")}</p>
          <p className="text-2xl font-bold text-rose-400">
            {loser != null ? loser.toFixed(1) : "—"}<span className="text-sm font-normal ms-1">{t("behavior.hours")}</span>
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

/* ── Streak Analysis ──────────────────────────────────────────────────── */
function StreakSection({ streaks }: { streaks: DeepBehaviorData["streakAnalysis"] }) {
  const { t } = useI18n();
  const posData = streaks.pnlByStreakPosition.map(p => ({
    pos: `#${p.position}`,
    avgPnl: p.avgPnl,
    count: p.count,
  }));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Flame className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.streaks")}</h2>
      </div>
      <p className="text-xs text-muted-foreground -mt-1">{t("behavior.streaksSubtitle")}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.longestWin")}</p>
          <p className="text-2xl font-bold text-cyan-400">{streaks.longestWinStreak}</p>
        </div>
        <div className="bg-rose-500/5 border border-rose-500/20 rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.longestLoss")}</p>
          <p className="text-2xl font-bold text-rose-400">{streaks.longestLossStreak}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.avgWinStreak")}</p>
          <p className="text-2xl font-bold">{streaks.avgWinStreakLength.toFixed(1)}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.avgLossStreak")}</p>
          <p className="text-2xl font-bold">{streaks.avgLossStreakLength.toFixed(1)}</p>
        </div>
      </div>

      {posData.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-2">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.streakPosition")}</p>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={posData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <XAxis dataKey="pos" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={v => `$${v.toFixed(0)}`} width={42} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as typeof posData[number];
                  return (
                    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-lg space-y-1">
                      <p className="font-medium">Trade {d.pos} in streak</p>
                      <p className={d.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}>
                        Avg P&L: {d.avgPnl >= 0 ? "+" : ""}{d.avgPnl.toFixed(2)}
                      </p>
                      <p className="text-muted-foreground">{d.count} occurrences</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="avgPnl" radius={[3, 3, 0, 0]} maxBarSize={24}>
                {posData.map((entry, i) => (
                  <Cell key={i} fill={entry.avgPnl >= 0 ? "hsl(180 60% 50%)" : "hsl(0 65% 55%)"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {streaks.avgPnlAfterWinStreak != null && (
          <div className={`rounded-xl border p-4 space-y-1 ${streaks.avgPnlAfterWinStreak >= 0 ? "bg-cyan-500/5 border-cyan-500/20" : "bg-rose-500/5 border-rose-500/20"}`}>
            <p className="text-xs text-muted-foreground font-medium">{t("behavior.afterWinStreak")}</p>
            <p className={`text-xl font-bold ${streaks.avgPnlAfterWinStreak >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
              {streaks.avgPnlAfterWinStreak >= 0 ? "+" : "-"}${Math.abs(streaks.avgPnlAfterWinStreak).toFixed(2)}
            </p>
          </div>
        )}
        {streaks.avgPnlAfterLossStreak != null && (
          <div className={`rounded-xl border p-4 space-y-1 ${streaks.avgPnlAfterLossStreak >= 0 ? "bg-cyan-500/5 border-cyan-500/20" : "bg-rose-500/5 border-rose-500/20"}`}>
            <p className="text-xs text-muted-foreground font-medium">{t("behavior.afterLossStreak")}</p>
            <p className={`text-xl font-bold ${streaks.avgPnlAfterLossStreak >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
              {streaks.avgPnlAfterLossStreak >= 0 ? "+" : "-"}${Math.abs(streaks.avgPnlAfterLossStreak).toFixed(2)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Emotional Correlation ────────────────────────────────────────────── */
function EmotionalCorrelation({ data }: { data: DeepBehaviorData["emotionalCorrelation"] }) {
  const { t } = useI18n();
  const hasData = data.byEmotion.length > 0 || data.bySleep.length > 0 || data.byPlanAdherence.length > 0;

  if (!hasData) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.emotionalCorrelation")}</h2>
        </div>
        <div className="bg-muted/10 border border-border rounded-xl p-6 text-center">
          <p className="text-sm text-muted-foreground">{t("behavior.noJournalData")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Heart className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.emotionalCorrelation")}</h2>
      </div>
      <p className="text-xs text-muted-foreground -mt-1">{t("behavior.emotionalSubtitle")}</p>

      <div className="flex flex-wrap gap-3 text-xs">
        <span className="px-2.5 py-1 rounded-full bg-muted/20 border border-border text-muted-foreground">
          {t("behavior.journaledDays")}: {data.journaledDays}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-muted/20 border border-border text-muted-foreground">
          {t("behavior.coverage")}: {(data.coverage * 100).toFixed(0)}%
        </span>
      </div>

      {data.byEmotion.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("behavior.emotion")}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.byEmotion.map(e => (
              <div key={e.state} className={`rounded-lg border p-3 space-y-1 ${EMOTION_COLORS[e.state] ?? "bg-card border-border"}`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold capitalize">{e.state}</span>
                  <span className="text-xs opacity-70">{e.tradeCount} {t("behavior.tradesLabel")}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-lg font-bold ${e.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                    {e.avgPnl >= 0 ? "+" : "-"}${Math.abs(e.avgPnl).toFixed(2)}
                  </span>
                  <span className="text-xs opacity-70">{(e.winRate * 100).toFixed(0)}% WR</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {data.bySleep.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("behavior.sleep")}</p>
          <div className="grid grid-cols-3 gap-2">
            {data.bySleep.map(s => (
              <div key={s.quality} className={`rounded-lg border p-3 space-y-1 ${SLEEP_COLORS[s.quality] ?? "bg-card border-border"}`}>
                <span className="text-sm font-semibold capitalize">{s.quality}</span>
                <div className="flex items-center gap-2">
                  <span className={`text-lg font-bold ${s.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                    {s.avgPnl >= 0 ? "+" : "-"}${Math.abs(s.avgPnl).toFixed(2)}
                  </span>
                </div>
                <p className="text-xs opacity-70">{s.tradeCount} {t("behavior.tradesLabel")} · {(s.winRate * 100).toFixed(0)}% WR</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {data.byPlanAdherence.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("behavior.planAdherence")}</p>
          <div className="grid grid-cols-2 gap-3">
            {data.byPlanAdherence.map(p => (
              <div key={p.adherence} className={`rounded-xl border p-4 space-y-1 ${p.adherence === "followed" ? "bg-cyan-500/5 border-cyan-500/20" : "bg-rose-500/5 border-rose-500/20"}`}>
                <p className="text-xs text-muted-foreground font-medium">{p.adherence === "followed" ? t("behavior.followed") : t("behavior.deviated")}</p>
                <p className={`text-2xl font-bold ${p.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                  {p.avgPnl >= 0 ? "+" : "-"}${Math.abs(p.avgPnl).toFixed(2)}
                </p>
                <p className="text-xs text-muted-foreground">{p.tradeCount} {t("behavior.tradesLabel")} · {(p.winRate * 100).toFixed(0)}% WR</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Strategy Consistency ─────────────────────────────────────────────── */
function StrategyConsistency({ data }: { data: DeepBehaviorData["strategyConsistency"] }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Target className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.consistency")}</h2>
      </div>
      <p className="text-xs text-muted-foreground -mt-1">{t("behavior.consistencySubtitle")}</p>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-xl p-4 space-y-1">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.tagRate")}</p>
          <p className="text-2xl font-bold">{(data.tagRate * 100).toFixed(0)}%</p>
        </div>
        {data.topTags.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-4 space-y-2">
            <p className="text-xs text-muted-foreground font-medium">{t("behavior.topTags")}</p>
            <div className="flex flex-wrap gap-1">
              {data.topTags.map(tt => (
                <Badge key={tt.tag} variant="secondary" className="text-[10px]">{tt.tag} ({tt.count})</Badge>
              ))}
            </div>
          </div>
        )}
      </div>

      {data.weeklyTagConsistency.length > 1 && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-2">
          <p className="text-xs text-muted-foreground font-medium">{t("behavior.weeklyTagging")}</p>
          <ResponsiveContainer width="100%" height={100}>
            <BarChart data={data.weeklyTagConsistency} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <XAxis dataKey="week" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={v => v.slice(5)} />
              <YAxis tick={{ fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={v => `${(v * 100).toFixed(0)}%`} domain={[0, 1]} width={32} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as typeof data.weeklyTagConsistency[number];
                  return (
                    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-lg space-y-1">
                      <p className="font-medium">Week of {d.week}</p>
                      <p>{(d.tagRate * 100).toFixed(0)}% tagged</p>
                      <p className="text-muted-foreground">{d.tradeCount} {t("behavior.tradesLabel")}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="tagRate" radius={[3, 3, 0, 0]} maxBarSize={20} fill="hsl(var(--primary))" opacity={0.7} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/* ── Profitability Heatmap ────────────────────────────────────────────── */
function ProfitabilityHeatmap({ data }: { data: DeepBehaviorData["heatmap"] }) {
  const { t } = useI18n();
  if (data.length === 0) return null;

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const maxAbsPnl = Math.max(...data.map(d => Math.abs(d.avgPnl)), 1);

  const cellColor = (avgPnl: number) => {
    const intensity = Math.min(Math.abs(avgPnl) / maxAbsPnl, 1);
    if (avgPnl >= 0) return `rgba(34, 211, 238, ${0.15 + intensity * 0.6})`;
    return `rgba(244, 63, 94, ${0.15 + intensity * 0.6})`;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Grid3x3 className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("behavior.heatmap")}</h2>
      </div>
      <p className="text-xs text-muted-foreground -mt-1">{t("behavior.heatmapSubtitle")}</p>
      <div className="bg-card border border-border rounded-xl p-4 overflow-x-auto">
        <div className="min-w-[600px]">
          <div className="grid grid-cols-[50px_repeat(24,1fr)] gap-0.5">
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="text-[9px] text-muted-foreground text-center py-1">{h}h</div>
            ))}
            {dayNames.map((day, di) => (
              <React.Fragment key={di}>
                <div className="text-[10px] text-muted-foreground font-medium flex items-center">{day}</div>
                {Array.from({ length: 24 }, (_, h) => {
                  const cell = data.find(d => d.day === di && d.hour === h);
                  return (
                    <div
                      key={`${di}-${h}`}
                      className="aspect-square rounded-sm relative group cursor-default"
                      style={{ backgroundColor: cell ? cellColor(cell.avgPnl) : "hsl(var(--muted) / 0.15)" }}
                    >
                      {cell && (
                        <div className="absolute z-20 hidden group-hover:block bottom-full left-1/2 -translate-x-1/2 mb-1 bg-popover border border-border rounded-lg px-2.5 py-1.5 text-[10px] shadow-lg whitespace-nowrap">
                          <p className="font-medium">{day} {formatHour(h)}</p>
                          <p className={cell.avgPnl >= 0 ? "text-cyan-400" : "text-rose-400"}>
                            {cell.avgPnl >= 0 ? "+" : ""}{cell.avgPnl.toFixed(2)} avg
                          </p>
                          <p className="text-muted-foreground">{cell.tradeCount} trades · {(cell.winRate * 100).toFixed(0)}% WR</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
          <div className="flex items-center justify-center gap-4 mt-3 text-[10px] text-muted-foreground">
            <div className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: "rgba(244, 63, 94, 0.6)" }} />
              <span>Loss</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: "hsl(var(--muted) / 0.15)" }} />
              <span>No data</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: "rgba(34, 211, 238, 0.6)" }} />
              <span>Profit</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main page ────────────────────────────────────────────────────────── */
export default function Behavior() {
  // The guide links here with ?range=all, so trades older than a year are in the report too.
  const [timeRange, setTimeRange] = useTimeRange(new URLSearchParams(window.location.search).get("range") === "all" ? "all" : "1y");
  useReportSeen();
  const { t } = useI18n();

  const rangeParams = buildRangeQuery(timeRange);

  const { data, isLoading } = useQuery<BehaviorData>({
    queryKey: ["behavior", rangeParams],
    queryFn: () => getJson(`/api/tba/behavior?${rangeParams}&tzOffset=${-new Date().getTimezoneOffset()}`),
  });

  const { data: deep } = useQuery<DeepBehaviorData>({
    queryKey: ["behavior-deep", rangeParams],
    queryFn: () => getJson(`/api/tba/behavior/deep?${rangeParams}`),
  });

  return (
    <div className="space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("behavior.title")}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t("behavior.subtitle")}</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m", "1y", "all"]}
          compact
        />
      </div>

      <FearGreedWidget globalPreset={timeRange.preset} />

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
          <BehaviorEvidence evidence={data.evidence} />

          {/* Streak Analysis */}
          {deep && deep.streakAnalysis.totalStreaks > 0 && <StreakSection streaks={deep.streakAnalysis} />}

          {/* Profitability Heatmap */}
          {deep && <ProfitabilityHeatmap data={deep.heatmap} />}

          {/* 24-Hour Activity */}
          {data.hourlyBreakdown && data.hourlyBreakdown.length > 0 && (
            <HourlyChart breakdown={data.hourlyBreakdown} />
          )}

          {/* Emotional Correlation */}
          {deep && <EmotionalCorrelation data={deep.emotionalCorrelation} />}

          {/* Strategy Consistency */}
          {deep && <StrategyConsistency data={deep.strategyConsistency} />}

          {/* Avg Hold Time */}
          <HoldTimeCards
            winner={data.metrics.avgHoldingWinnerHours}
            loser={data.metrics.avgHoldingLoserHours}
          />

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
                            {stat.avgPnl < 0 ? "-" : ""}${Math.abs(stat.avgPnl).toFixed(0)}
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

          {/* Trading Results */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {t("behavior.signals")}
            </h2>
            <div className="grid grid-cols-2 gap-3">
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
