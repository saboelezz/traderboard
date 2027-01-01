import { say, percent } from "@/lib/say";
import { useQuery } from "@tanstack/react-query";
import { BrainCircuit, CircleAlert, CircleCheck, CircleDot, ShieldAlert } from "lucide-react";
import { Lines } from "@/components/Lines";
import { TipBox } from "@/components/Tips";
import { useI18n } from "@/lib/i18n";
import { getJson } from "@/lib/get-json";
import { amt } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { useShowScores } from "@/lib/score-pref";

/**
 * The two scores of the Dashboard, on each card and in one line each for the open one:
 *  - Discipline score: the behaviour score (100 = no sign of the costly habits), with each habit's state.
 *  - Risk health: four plain checks from the Risk page (drawdown, losing streak, oversized trades, win rate vs break-even).
 * Competitors lead with one score (TradeZella's Zella Score, TraderSync's Risk Health); ours is built on behaviour.
 */
const pad = (n: number) => String(n).padStart(2, "0");
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

interface Measure { id: string; status: string }
interface Behaviour { evidence: { score: { points: number; range: [number, number] } | null; profile: string; measures: Measure[] } }
interface Risk {
  finished: number; nowBelowBest: number; deepestFall: { amount: number } | null; currentLosingStreak: number;
  winRate: number | null; breakEvenWinRate: number | null; size: { overTwice: number } | null; hasTrades: boolean;
}

const HABIT: Record<string, string> = {
  loss_holding: "Holding losers longer",
  size_after_loss: "Bigger trade after a loss",
  size_later_in_day: "Bigger trades after a slow start",
  reentry_speed: "Re-entering fast after a loss",
};
type Level = "good" | "watch" | "bad";
/** Each state has a sign of its own, so it can be told without its colour. */
const SIGN = { good: CircleCheck, watch: CircleDot, bad: CircleAlert };

export function useHealth(from: string, to: string) {
  const q = `from=${from}&to=${to}`;
  const beh = useQuery<Behaviour>({ queryKey: ["dash-behaviour", q], queryFn: () => getJson(`/api/tba/behavior?${q}&tzOffset=${-new Date().getTimezoneOffset()}`) });
  const risk = useQuery<Risk>({ queryKey: ["dash-risk", q], queryFn: () => getJson(`/api/risk-view?${q}`) });

  const score = beh.data?.evidence.score ?? null;
  const habits = (beh.data?.evidence.measures ?? []).filter(m => HABIT[m.id]);
  const r = risk.data;
  const checks: { label: string; value: string; level: Level }[] = r && r.finished ? [
    {
      label: say("Below your best point"),
      value: r.nowBelowBest < 0 ? amt(Math.abs(r.nowBelowBest)) : say("At your best"),
      level: r.nowBelowBest >= 0 ? "good" : r.deepestFall && Math.abs(r.nowBelowBest) < 0.5 * Math.abs(r.deepestFall.amount) ? "watch" : "bad",
    },
    {
      label: say("Losing streak now"),
      value: say("Trades: {n}", { n: r.currentLosingStreak }),
      level: r.currentLosingStreak <= 1 ? "good" : r.currentLosingStreak <= 3 ? "watch" : "bad",
    },
    {
      label: say("Trades over twice your usual size"),
      value: r.size ? String(r.size.overTwice) : say("Too few trades"),
      level: !r.size || r.size.overTwice === 0 ? "good" : r.size.overTwice <= 3 ? "watch" : "bad",
    },
    {
      label: say("Win rate vs break-even"),
      value: r.winRate != null && r.breakEvenWinRate != null ? `${percent(Math.round(r.winRate * 100))} / ${percent(Math.round(r.breakEvenWinRate * 100))}` : "-",
      level: r.winRate == null || r.breakEvenWinRate == null ? "watch" : r.winRate >= r.breakEvenWinRate ? "good" : r.winRate >= r.breakEvenWinRate - 0.05 ? "watch" : "bad",
    },
  ] : [];
  const riskPoints = checks.length ? Math.round(checks.reduce((s, c) => s + (c.level === "good" ? 25 : c.level === "watch" ? 12.5 : 0), 0)) : null;
  return { beh, risk, score, habits, checks, riskPoints };
}

const level = (v: number | null): Level | null => (v == null ? null : v >= 75 ? "good" : v >= 50 ? "watch" : "bad");

/** Two small scores on a date card, for that card's dates. */
export function HealthChips({ from, to }: { from: string; to: string }) {
  if (!useShowScores()) return null;
  return <Chips from={from} to={to} />;
}

const BAR: Record<Level, string> = { good: "bg-emerald-500", watch: "bg-amber-500", bad: "bg-red-500" };
const TEXT: Record<Level, string> = { good: "text-emerald-600 dark:text-emerald-400", watch: "text-amber-600 dark:text-amber-400", bad: "text-red-600 dark:text-red-400" };

function Chips({ from, to }: { from: string; to: string }) {
  const { score, riskPoints, beh, risk } = useHealth(from, to);
  if (beh.isLoading || risk.isLoading) return <div className="border-t border-border pt-2 h-11" />;
  const chip = (name: string, v: number | null, title: string) => {
    const l = level(v);
    return (
      <div title={title} className="min-w-0 rounded-lg bg-muted/50 px-2.5 py-1.5">
        <div className="text-[10px] leading-tight text-muted-foreground">{name}</div>
        <div className={cn("text-sm font-bold tabular-nums leading-tight", l ? TEXT[l] : "text-muted-foreground")}>{v ?? "–"}<span className="text-[10px] font-normal text-muted-foreground">/100</span></div>
        <div className="mt-1 h-1 rounded-full bg-muted overflow-hidden">
          {v != null && l && <div className={cn("h-full rounded-full", BAR[l])} style={{ width: `${Math.max(3, v)}%` }} />}
        </div>
      </div>
    );
  };
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-border pt-2">
      {chip(say("Discipline"), score?.points ?? null, score ? say("Likely range {a}–{b}", { a: score.range[0], b: score.range[1] }) : say("Not enough trades for these dates"))}
      {chip(say("Risk"), riskPoints, say("Risk health: four checks, 25 points each"))}
    </div>
  );
}

/** Both scores for the dates of the opened card, one line each. Behavior and Risk show what is behind them. */
export default function DashboardHealth({ from, to }: { from: string; to: string }) {
  if (!useShowScores()) return null;
  return <HealthLines from={from} to={to} />;
}

const HABIT_LEVEL = (status: string): Level => (status === "detected" ? "bad" : status === "inconclusive" || status === "insufficient_data" ? "watch" : "good");
/** The names behind a score, each with its light. */
const LightTip = ({ title, note, rows }: { title: string; note: string; rows: { name: string; level: Level; value?: string }[] }) => (
  <TipBox title={title} sub={note} hint={say("Click to look closer")} lines={rows.map(r => { const Sign = SIGN[r.level]; return { name: <span className="inline-flex items-center gap-1.5"><Sign aria-hidden className={cn("h-3.5 w-3.5 shrink-0", TEXT[r.level])} />{r.name}</span>, value: r.value ? <bdi dir="ltr">{r.value}</bdi> : "" }; })} />
);

function HealthLines({ from, to }: { from: string; to: string }) {
  const { t } = useI18n(), { beh, risk, score, habits, checks, riskPoints } = useHealth(from, to), dates = `from=${from}&to=${to}`;
  if (beh.isLoading || risk.isLoading || (!score && !checks.length)) return null;
  const work = habits.filter(h => HABIT_LEVEL(h.status) === "bad"), good = checks.filter(c => c.level === "good").length;
  const points = (v: number) => <bdi dir="ltr" className={cn("font-bold", TEXT[level(v)!])}>{v}/100</bdi>;
  return (
    <section className="rounded-xl border border-border bg-card px-4 py-2">
      <Lines rows={[
        !!score && { id: "discipline", icon: BrainCircuit, name: say("Discipline score"), href: `/behavior?${dates}`, to: t("nav.behavior"),
          text: <>{points(score.points)} · {work.length ? say("[n|# habit|# habits] to work on", { n: work.length }) : say("No habit to work on. Well done.")}</>,
          tip: () => <LightTip title={say("Discipline score")} note={`${say("100 means no sign of the costly habits.")} ${say("Likely range {a}–{b}", { a: score.range[0], b: score.range[1] })}.`} rows={habits.map(h => ({ name: say(HABIT[h.id]), level: HABIT_LEVEL(h.status) }))} /> },
        riskPoints != null && { id: "risk", icon: ShieldAlert, name: say("Risk health"), href: `/risk?${dates}`, to: t("nav.risk"),
          text: <>{points(riskPoints)} · {say("{a} of {b} checks in good shape", { a: good, b: checks.length })}</>,
          tip: () => <LightTip title={say("Risk health")} note={say("25 points for each check in good shape, half for one that is close.")} rows={checks.map(c => ({ name: c.label, level: c.level, value: c.value }))} /> },
      ]} />
    </section>
  );
}
