import type { BalanceDay } from "@/components/Balance";
import { gainOf, type Entry } from "./cash-flow.ts";

/** The number in each box of the calendar (pages/Calendar.tsx) says what trades made, or how money moved. */
export const KINDS = ["pnl", "cash"] as const;
export type Kind = (typeof KINDS)[number];
/** What a day, a week, a month and a year can say. */
export const SHOWS = {
  pnl: ["net", "trades", "winRate", "avg", "fees", "volume"],
  cash: ["net", "in", "out", "entries", "made", "change", "end"],
} as const;
export type Show = (typeof SHOWS)[Kind][number];
export const SHOW_NAMES: { [K in Kind]: Record<(typeof SHOWS)[K][number], string> } = {
  pnl: { net: "Net P&L", trades: "Trades", winRate: "Win rate", avg: "Average trade", fees: "Fees", volume: "Volume" },
  cash: { net: "Net money in", in: "Money in", out: "Money out", entries: "Entries", made: "Trading and coin prices", change: "Change in the balance", end: "Balance" },
};
export const nameOf = (kind: Kind, show: Show): string => (SHOW_NAMES[kind] as Record<string, string>)[show];
/** One number out of both groups. Each has its own "net", so the group goes with it. */
export type Box = `${Kind}:${Show}`;
export const BOXES = KINDS.flatMap(k => SHOWS[k].map((s): Box => `${k}:${s}`));

/** One day. For money that moved, `netPnl` is what came in less what went out and `tradeCount` counts the entries. */
export interface DayEntry { date: string; netPnl: number; fees?: number; tradeCount: number; winCount: number; volume?: number; cash?: CashDay }
/** `made`, `change` and `end` are null on days before the balance is known. */
export interface CashDay { in: number; out: number; made: number | null; change: number | null; end: number | null }

/** `up` and `down` count the days above and below zero, `known` those with a balance; `end` is the balance of the last of them. */
export interface Sum { net: number; fees: number; trades: number; wins: number; days: number; up: number; down: number; volume: number; in: number; out: number; made: number; change: number; end: number; known: number }
export function sumOf(days: (DayEntry | undefined)[]): Sum {
  const s: Sum = { net: 0, fees: 0, trades: 0, wins: 0, days: 0, up: 0, down: 0, volume: 0, in: 0, out: 0, made: 0, change: 0, end: 0, known: 0 };
  let last = "";
  for (const d of days) {
    if (!d) continue;
    s.net += d.netPnl; s.fees += d.fees ?? 0; s.trades += d.tradeCount; s.wins += d.winCount; s.volume += d.volume ?? 0; s.days++;
    if (d.netPnl > 0) s.up++; else if (d.netPnl < 0) s.down++;
    if (!d.cash) continue;
    s.in += d.cash.in; s.out += d.cash.out;
    if (d.cash.end == null) continue;
    s.made += d.cash.made!; s.change += d.cash.change!; s.known++;
    if (d.date > last) { last = d.date; s.end = d.cash.end; }
  }
  return s;
}

/** Whether there is anything to say about a day: trades or entries, or a balance that is known. */
const ofBalance = (kind: Kind, show: Show) => kind === "cash" && (show === "made" || show === "change" || show === "end");
export const says = (kind: Kind, show: Show, d: DayEntry): boolean => (ofBalance(kind, show) ? d.cash?.end != null : d.tradeCount > 0);
/** The number in the box as its colour takes it: green above zero, red below it, so what was paid or went out counts below. */
export function colourOf(show: Show, s: Sum): number {
  if (show === "winRate") return s.wins / s.trades;
  if (show === "avg") return s.net / s.trades;
  if (show === "fees" || show === "out") return -s[show];
  return show === "entries" ? s.trades : s[show];
}
/** Neither good nor bad, so not green or red: one neutral colour, stronger for more. */
export const isPlain = (show: Show): boolean => show === "trades" || show === "winRate" || show === "volume" || show === "entries" || show === "end";
/** How strong the neutral colour is, 0 to 1. A balance hardly moves against itself, so it goes from the lowest to the highest in view. */
export function shareOf(show: Show, inView: number[]): (v: number) => number {
  if (show === "winRate") return v => v;
  const high = inView.reduce((a, v) => Math.max(a, v), 0), low = inView.reduce((a, v) => Math.min(a, v), high);
  if (show === "end") return v => (high > low ? (v - low) / (high - low) : 1);
  return v => Math.sqrt(v / (high || 1)); // the root lets a small day show beside one very big one
}

/** Each day's entries beside what the balance did that day, oldest first. The balance counts the same money where it is known. */
export function cashDays(entries: Entry[], balance: BalanceDay[]): DayEntry[] {
  const by = new Map<string, DayEntry>();
  for (const d of balance) {
    const made = gainOf(d);
    by.set(d.day, { date: d.day, netPnl: d.in - d.out, tradeCount: 0, winCount: 0, cash: { in: d.in, out: d.out, made, change: made + d.in - d.out, end: d.total } });
  }
  for (const e of entries) {
    let d = by.get(e.day);
    if (!d) by.set(e.day, d = { date: e.day, netPnl: 0, tradeCount: 0, winCount: 0, cash: { in: 0, out: 0, made: null, change: null, end: null } });
    d.tradeCount++;
    if (d.cash!.end != null) continue;
    d.netPnl += e.value;
    d.cash![e.value > 0 ? "in" : "out"] += Math.abs(e.value);
  }
  return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
