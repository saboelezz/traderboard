/**
 * The dashboard's Interactive view, worked out in the browser from one list of trades (GET /api/board/trades),
 * so every click shows at once. Pure functions: Interactive.tsx draws what they return.
 */
import { startOf, stepFor, type ChartStep, type ChartTrade } from "./chart-build.ts";

/** One part of the page that can be clicked. */
export type Dim = "time" | "coin" | "habit" | "held" | "side" | "market" | "exchange" | "mood" | "plan";
export const DIMS: Dim[] = ["time", "coin", "habit", "held", "side", "market", "exchange", "mood", "plan"];
export type Picks = Partial<Record<Dim, string[]>>;
export interface ExploreTrade extends ChartTrade { exchange: string; coin: string }
export type Keys = Record<Dim, (t: ExploreTrade) => string>;

export const HELD = ["hour", "day", "week", "longer"] as const;
const HOUR = 3_600_000;
export function heldKey(t: Pick<ExploreTrade, "at" | "closedAt">): string {
  if (!t.closedAt) return "";
  const h = (Date.parse(t.closedAt) - Date.parse(t.at)) / HOUR;
  return h < 1 ? "hour" : h < 24 ? "day" : h < 168 ? "week" : "longer";
}
/** What each part groups trades by. "" is "none": no habit, or nothing marked. */
export const keysFor = (step: ChartStep): Keys => ({
  time: t => startOf(step, t.day), coin: t => t.coin, habit: t => t.habit ?? "", held: heldKey, side: t => t.side,
  market: t => t.market.toLowerCase(), exchange: t => t.exchange.toLowerCase(), mood: t => t.mood ?? "",
  plan: t => (t.planFollowed == null ? "" : t.planFollowed ? "yes" : "no"),
});

/**
 * `chosen` passes every pick. `seen[part]` passes the picks of all the other parts, so a part that was clicked
 * still shows what else could be clicked in it.
 */
export function crossFilter(trades: ExploreTrade[], picks: Picks, keys: Keys): { chosen: ExploreTrade[]; seen: Record<Dim, ExploreTrade[]> } {
  const active = DIMS.filter(d => picks[d]?.length).map(d => ({ d, set: new Set(picks[d]) }));
  const chosen: ExploreTrade[] = [], only = new Map<Dim, ExploreTrade[]>(active.map(a => [a.d, []]));
  for (const t of trades) {
    let failed: Dim | null = null, count = 0;
    for (const { d, set } of active) if (!set.has(keys[d](t))) { failed = d; if (++count > 1) break; }
    if (count === 0) { chosen.push(t); for (const list of only.values()) list.push(t); } else if (count === 1) only.get(failed!)!.push(t);
  }
  return { chosen, seen: Object.fromEntries(DIMS.map(d => [d, only.get(d) ?? chosen])) as Record<Dim, ExploreTrade[]> };
}

export interface Sums { net: number; trades: number; wins: number; fees: number; winRate: number | null; avg: number | null; habitNet: number; habitTrades: number }
const EMPTY = (): Sums => ({ net: 0, trades: 0, wins: 0, fees: 0, winRate: null, avg: null, habitNet: 0, habitTrades: 0 });
function add(s: Sums, t: ExploreTrade) {
  s.net += t.net; s.trades++; s.fees += t.fees;
  if (t.net > 0) s.wins++;
  if (t.habit) { s.habitNet += t.net; s.habitTrades++; }
}
const finish = (s: Sums): Sums => { if (s.trades) { s.winRate = s.wins / s.trades; s.avg = s.net / s.trades; } return s; };
export function sums(trades: ExploreTrade[]): Sums { const s = EMPTY(); for (const t of trades) add(s, t); return finish(s); }
export function sumsBy(trades: ExploreTrade[], key: (t: ExploreTrade) => string): Map<string, Sums> {
  const by = new Map<string, Sums>();
  for (const t of trades) { const k = key(t); let s = by.get(k); if (!s) by.set(k, s = EMPTY()); add(s, t); }
  for (const s of by.values()) finish(s);
  return by;
}

export type Shown = "net" | "trades" | "winRate" | "avg" | "fees";
export const SHOWN: Shown[] = ["net", "trades", "winRate", "avg", "fees"];
/** What a bar is as long as. Fees are money paid, so they go below zero. */
export const valueOf = (s: Sums | undefined, m: Shown): number | null => (!s || !s.trades ? null : m === "fees" ? -s.fees : s[m]);

/**
 * The order of a list of bars. A short list runs from best to worst. A long one is cut off by scrolling, so what
 * matters most comes first: the biggest amounts, won or lost, and for a rate the most trades behind it.
 */
export function ranked(keys: string[], by: Map<string, Sums>, m: Shown, long: boolean): string[] {
  const rank = (k: string) => {
    const s = by.get(k), v = valueOf(s, m);
    if (v == null) return -Infinity;
    return m === "fees" ? -v : !long ? v : m === "winRate" || m === "avg" ? s!.trades : Math.abs(v);
  };
  const at = new Map(keys.map(k => [k, rank(k)]));
  return [...keys].sort((a, b) => (at.get(a) === at.get(b) ? 0 : at.get(b)! - at.get(a)!) || a.localeCompare(b));
}

/** A click picks one thing, or lets it go when it was the only one. With Ctrl or Shift it is added or taken out. */
export function pick(picks: Picks, dim: Dim, keys: string[], more: boolean): Picks {
  const now = picks[dim] ?? [];
  const same = now.length === keys.length && keys.every(k => now.includes(k));
  const next = more ? (keys.every(k => now.includes(k)) ? now.filter(k => !keys.includes(k)) : [...new Set([...now, ...keys])]) : same ? [] : keys;
  const { [dim]: _old, ...rest } = picks;
  return next.length ? { ...rest, [dim]: next } : rest;
}

/** Days for up to six weeks, weeks up to eight months, months up to four years, then quarters. */
export function naturalStep(from: string, to: string): ChartStep {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return stepFor(from, to, days <= 45 ? "day" : days <= 245 ? "week" : days <= 1500 ? "month" : "quarter");
}

/** The lowest and highest end of an axis that holds these values and zero, with a little room. */
export function axis(values: (number | null)[]): { low: number; high: number } {
  let low = 0, high = 0;
  for (const v of values) if (v != null) { low = Math.min(low, v); high = Math.max(high, v); }
  return low === high ? { low: 0, high: 1.04 } : { low: low * 1.04, high: high * 1.04 };
}
