import { addDays } from "./dates.ts";

export type Span = "day" | "week" | "month";
export const SPANS: Span[] = ["day", "week", "month"];
/** Smaller moves than these are not called a move: of the whole market, and of a part's share of it. */
const QUIET: Record<Span, number> = { day: 0.01, week: 0.02, month: 0.04 }, SAME: Record<Span, number> = { day: 0.002, week: 0.005, month: 0.01 };

type Way = "up" | "down" | "still";
const way = (v: number | null, least: number): Way | null => (v == null ? null : Math.abs(v) < least ? "still" : v > 0 ? "up" : "down");
/** What happened, for the two sentences at the top of the page: to the whole market, and to Bitcoin's share of it. */
export const story = (market: number | null, share: number | null, span: Span): { market: Way | null; share: Way | null } => ({ market: way(market, QUIET[span]), share: way(share, SAME[span]) });

/** How a coin did beside Bitcoin: 0.1 means 10% better. */
export const beside = (coin: number | null, bitcoin: number | null): number | null => (coin == null || bitcoin == null || bitcoin <= -1 ? null : (1 + coin) / (1 + bitcoin) - 1);

/** 1.78T, 243B, 52.1M */
export function short(n: number): string {
  const [by, sign] = n >= 999.5e9 ? [1e12, "T"] : n >= 999.5e6 ? [1e9, "B"] : n >= 999.5e3 ? [1e6, "M"] : [1e3, "K"], v = n / by;
  return `${v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)}${sign}`;
}

export interface Mood { day: string; value: number; name: string }
/** The mood so many days before the latest one, or none when that day is missing. */
export function moodBefore(mood: Mood[], days: number): Mood | null {
  const last = mood[mood.length - 1];
  return (last && mood.find(m => m.day === addDays(last.day, -days))) ?? null;
}
