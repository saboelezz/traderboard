import { HELD, keysFor, type Dim } from "./explore.ts";
import type { ReportTrade } from "./report.ts";

/**
 * What the P&L statement says about each line beyond its amount: by market, side, time held and exchange, the largest trade,
 * how long trades were held, and the days. Worked out from the trades themselves (GET /api/board/trades), a period at a time.
 */
export const DETAIL_DIMS = ["market", "side", "held", "exchange"] as const satisfies readonly Dim[];
export type DetailDim = (typeof DETAIL_DIMS)[number];
/** `won` and `lost` before fees. */
export interface Tally { trades: number; won: number; lost: number; fees: number }
interface Top { id: number; v: number }
interface TopDay { day: string; v: number }
export interface Detail {
  by: Record<DetailDim, Map<string, Tally>>;
  /** The largest gain and the largest loss before fees. */
  topWin: Top | null; topLoss: Top | null;
  /** Average minutes held: all trades, the winning ones and the losing ones. */
  held: number | null; heldWon: number | null; heldLost: number | null;
  /** Days that ended above and below zero after fees, and the best and toughest of all. */
  upDays: number; downDays: number; best: TopDay | null; worst: TopDay | null;
}

const KEYS = keysFor("month");
const average = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);

export function detailOf(trades: ReportTrade[]): Detail {
  const by = Object.fromEntries(DETAIL_DIMS.map(d => [d, new Map<string, Tally>()])) as Detail["by"], days = new Map<string, number>();
  const held = { all: [] as number[], won: [] as number[], lost: [] as number[] };
  let topWin: Top | null = null, topLoss: Top | null = null;
  for (const t of trades) {
    for (const d of DETAIL_DIMS) {
      const key = KEYS[d](t);
      let s = by[d].get(key);
      if (!s) by[d].set(key, s = { trades: 0, won: 0, lost: 0, fees: 0 });
      s.trades++; s.fees += t.fees;
      if (t.gross > 0) s.won += t.gross; else s.lost += t.gross;
    }
    if (t.gross > (topWin?.v ?? 0)) topWin = { id: t.id, v: t.gross };
    if (t.gross < (topLoss?.v ?? 0)) topLoss = { id: t.id, v: t.gross };
    if (t.closedAt) {
      const minutes = (Date.parse(t.closedAt) - Date.parse(t.at)) / 60_000;
      held.all.push(minutes);
      if (t.gross > 0) held.won.push(minutes); else if (t.gross < 0) held.lost.push(minutes);
    }
    days.set(t.day, (days.get(t.day) ?? 0) + t.net);
  }
  const list = [...days].map(([day, v]): TopDay => ({ day, v }));
  return {
    by, topWin, topLoss, held: average(held.all), heldWon: average(held.won), heldLost: average(held.lost),
    upDays: list.filter(d => d.v > 0).length, downDays: list.filter(d => d.v < 0).length,
    best: list.reduce<TopDay | null>((a, d) => (!a || d.v > a.v ? d : a), null), worst: list.reduce<TopDay | null>((a, d) => (!a || d.v < a.v ? d : a), null),
  };
}

/** The groups worth a row each, biggest first; times held go from short to long. Fewer than two would only repeat the line. */
export function groupsOf(total: Detail, dim: DetailDim, of: (t: Tally) => number): string[] {
  const list = [...total.by[dim]].filter(([, t]) => Math.abs(of(t)) >= 0.005);
  if (list.length < 2) return [];
  const place = (k: string) => { const i = (HELD as readonly string[]).indexOf(k); return i < 0 ? HELD.length : i; };
  return list.sort((a, b) => (dim === "held" ? place(a[0]) - place(b[0]) : Math.abs(of(b[1])) - Math.abs(of(a[1])))).map(([k]) => k);
}
