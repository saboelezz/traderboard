import { useState } from "react";
import { datesOf, localDay, startOf, type DateRange } from "@/lib/dates";
import { say, when } from "@/lib/say";
import { rememberDates, sameDates, START, useSharedDates } from "@/lib/use-dates";

/** The periods a statement shows side by side, as api-python/traderboard/periods.py works them out. */
export type Step = "week" | "month" | "quarter" | "year";
export const STEPS: Step[] = ["week", "month", "quarter", "year"];
export interface Period { month: string; from: string; to: string; partial: boolean; cut?: boolean }
/** What the server says it used: a span too long for weeks comes back in months. */
export interface SpanInfo { by: Step; steps: Step[]; from: string; to: string }
/** `count` is how many steps, "all", "custom" for the dates in `from` and `to`, or "start" while none were chosen. */
export interface Span { by: Step; count: string; from: string; to: string; preset?: DateRange["preset"] }

export const COUNTS: Record<Step, number[]> = { week: [4, 8, 13, 26, 52], month: [3, 6, 12, 24], quarter: [4, 8, 12], year: [2, 3, 5] };
/** Without chosen dates: those every page starts with, or a few whole quarters or years, which those would not fill. */
const usual = (by: Step): Span => (by === "quarter" ? { by, count: "4", from: "", to: "" } : by === "year" ? { by, count: "3", from: "", to: "" } : { by, count: "custom", ...datesOf(START) });
export const countName = (by: Step, n: number) => say({ week: "Last {n} weeks", month: "Last {n} months", quarter: "Last {n} quarters", year: "Last {n} years" }[by], { n });

export const spanQuery = (s: Span) => new URLSearchParams(s.count === "custom" ? { by: s.by, from: s.from, to: s.to } : { by: s.by, count: s.count }).toString();

/** "Last 6 months": that many whole ones, the running one included. */
export const lastSteps = (by: Step, n: number, today = localDay()): DateRange => ({ from: startOf(by, today, 1 - n), to: today, preset: "custom" });

/**
 * How one page splits the time, kept on this device, and the dates: those chosen on any page, else the page's own.
 */
export function useSpan(page: string) {
  const key = `tb_span_${page}`, shared = useSharedDates();
  const [span, setSpan] = useState<Span>(() => {
    try {
      const s = JSON.parse(localStorage.getItem(key) ?? "null");
      if (s && STEPS.includes(s.by)) return s.count === "all" || (s.count === "custom" && s.from && s.to) ? s : { by: s.by, count: "start", from: "", to: "" };
    } catch { /* fall back to the start */ }
    return { by: "month", count: "start", from: "", to: "" };
  });
  const save = (s: Span) => { setSpan(s); try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* private mode */ } };
  const choose = (r: DateRange) => { if (sameDates()) rememberDates(r); else save({ by: span.by, count: r.preset === "all" ? "all" : "custom", from: r.from, to: r.to }); };
  const setStep = (by: Step) => save({ ...span, by });
  const now: Span = shared ? { by: span.by, count: shared.preset === "all" ? "all" : "custom", from: shared.from, to: shared.to, preset: shared.preset } : span.count === "start" ? usual(span.by) : span;
  return { span: now, choose, setStep };
}

const at = (d: string) => d + "T12:00:00";
const day = (d: string) => when(at(d), { month: "short", day: "numeric" });
const quarter = (p: Period) => `Q${Math.floor((Number(p.from.slice(5, 7)) - 1) / 3) + 1}`;
const between = (p: Period) => (p.from === p.to ? day(p.from) : `${day(p.from)} – ${day(p.to)}`);

/** A column's heading and the small line under it. */
export function periodHead(by: Step, p: Period): { top: string; sub: string } {
  const year = p.from.slice(0, 4);
  const sub = p.cut ? between(p) : p.partial ? say("so far") : year;
  if (by === "week") return { top: day(p.from), sub: p.partial ? say("so far") : say("to {day}", { day: day(p.to) }) };
  if (by === "month") return { top: when(at(p.from), { month: "short" }), sub };
  if (by === "quarter") return { top: quarter(p), sub };
  return { top: year, sub: p.cut || p.partial ? sub : "" };
}
/** A period's name inside a sentence. */
export function periodName(by: Step, p: Period): string {
  if (p.cut) return between(p);
  if (by === "week") return say("the week of {day}", { day: day(p.from) });
  if (by === "month") return when(at(p.from), { month: "long", year: "numeric" });
  return by === "quarter" ? `${quarter(p)} ${p.from.slice(0, 4)}` : p.from.slice(0, 4);
}
/** "Dec 1, 2025 – Dec 23, 2026" */
export const spanDates = (from: string, to: string) => [from, to].map(d => when(at(d), { dateStyle: "medium" })).join(" – ");
