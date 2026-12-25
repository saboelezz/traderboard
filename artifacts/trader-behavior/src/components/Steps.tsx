import { Amount } from "@/components/Amount";
import { hover } from "@/components/FollowTip";
import { TipBox } from "@/components/Tips";
import { cn } from "@/lib/utils";

/** Days, weeks or months for the Strategies page, and the small bars drawn from them. */
const DAY = 86_400_000;
const utc = (d: string) => Date.parse(d + "T00:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export interface Steps { by: "day" | "week" | "month"; keys: string[]; of: (day: string) => string; name: (key: string) => string }
/** Days for up to a month, weeks (from Sunday) for up to seven months, then months. Starts at the first trade. */
export function stepsFor(days: string[], from: string, to: string, lang: string): Steps {
  const first = days.reduce((a, b) => (b < a ? b : a), to), start = first > from ? first : from;
  const span = (utc(to) - utc(start)) / DAY;
  const by = span <= 31 ? "day" : span <= 215 ? "week" : "month";
  const of = (d: string) => (by === "day" ? d : by === "week" ? iso(utc(d) - new Date(utc(d)).getUTCDay() * DAY) : d.slice(0, 7) + "-01");
  const keys: string[] = [];
  for (let k = of(start); k <= to; k = by === "month" ? of(iso(utc(k) + 32 * DAY)) : iso(utc(k) + (by === "week" ? 7 : 1) * DAY)) keys.push(k);
  const f = new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { timeZone: "UTC", month: "short", ...(by === "month" ? { year: "numeric" } : { day: "numeric" }) });
  return { by, keys, of, name: k => f.format(utc(k)) };
}
/** The results of these trades, step by step. */
export const netBy = (trades: { day: string; net: number }[], s: Steps): number[] => {
  const m = new Map(s.keys.map(k => [k, 0]));
  for (const t of trades) { const k = s.of(t.day); if (m.has(k)) m.set(k, m.get(k)! + t.net); }
  return s.keys.map(k => m.get(k)!);
};

/** One small bar for each step: up for a gain, down for a loss. */
export function StepBars({ values, steps, name, className }: { values: number[]; steps: Steps; name: string; className?: string }) {
  const top = Math.max(...values.map(Math.abs), 1e-9), w = 100 / values.length;
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" className={cn("block h-6 w-full", className)}>
      <line x1="0" x2="100" y1="12" y2="12" className="stroke-border" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {values.map((v, i) => { const h = (Math.abs(v) / top) * 11; return v ? <rect key={i} x={i * w + w * 0.12} width={w * 0.76} y={v > 0 ? 12 - h : 12} height={Math.max(h, 0.6)} fill={v > 0 ? "var(--up-600)" : "var(--down-600)"} /> : null; })}
      {values.map((v, i) => <rect key={i} x={i * w} width={w} y="0" height="24" fill="transparent" {...hover(() => <TipBox title={steps.name(steps.keys[i])} lines={[{ name, value: v ? <Amount v={v} /> : "–" }]} />)} />)}
    </svg>
  );
}
