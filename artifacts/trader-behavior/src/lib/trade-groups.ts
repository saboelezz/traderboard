import { pairOf } from "./forex.ts";

/** What the Trades page counts from GET /api/trades/analytics: every trade its filters leave, not only the rows on the page. */
export interface ListedTrade {
  id: number; asset: string; symbol: string; direction: string; leverage: number | null; isOpen: boolean;
  day: string; netPnl: number | null; durationMinutes: number | null; tags: string[];
}
export const GROUPINGS = ["coin", "side", "held", "leverage", "weekday"] as const;
export type Grouping = (typeof GROUPINGS)[number];
export interface GroupSum { key: string; n: number; wins: number; net: number }

export const isLong = (direction: string) => ["buy", "long", "open_long"].includes(direction);
/** The page's own "Held for" and leverage filters, so a group can be clicked to see its trades. */
const heldOf = (minutes: number | null) => (minutes == null ? "unknown" : minutes < 60 ? "hour" : minutes < 1440 ? "day" : minutes < 10_080 ? "week" : "longer");
export const LEVERAGE: Record<string, [min: string, max: string]> = { "1": ["", "1"], "2-5": ["1.01", "5"], "6-20": ["5.01", "20"], "20+": ["20.01", ""] };
const leverageOf = (x: number) => (x <= 1 ? "1" : x <= 5 ? "2-5" : x <= 20 ? "6-20" : "20+");
const keyOf: Record<Grouping, (t: ListedTrade) => string> = {
  coin: t => (pairOf(t.symbol) ? t.symbol : t.asset), side: t => (isLong(t.direction) ? "long" : "short"), held: t => heldOf(t.durationMinutes), leverage: t => leverageOf(t.leverage ?? 1),
  weekday: t => String(new Date(t.day + "T12:00:00Z").getUTCDay()),
};
const ORDER: Partial<Record<Grouping, string[]>> = { held: ["hour", "day", "week", "longer", "unknown"], leverage: Object.keys(LEVERAGE), weekday: ["0", "1", "2", "3", "4", "5", "6"] };

function sums(trades: ListedTrade[], key: (t: ListedTrade) => string | string[]): GroupSum[] {
  const all = new Map<string, GroupSum>();
  for (const t of trades) {
    if (t.netPnl == null) continue; // still open
    for (const k of [key(t)].flat()) {
      const g = all.get(k) ?? { key: k, n: 0, wins: 0, net: 0 };
      g.n++; g.net += t.netPnl; if (t.netPnl > 0) g.wins++;
      all.set(k, g);
    }
  }
  return [...all.values()];
}
/** Finished trades split one way: the biggest amounts first, or in their own order for times and leverage. */
export const groupTrades = (trades: ListedTrade[], by: Grouping): GroupSum[] => {
  const order = ORDER[by];
  return sums(trades, keyOf[by]).sort((a, b) => (order ? order.indexOf(a.key) - order.indexOf(b.key) : Math.abs(b.net) - Math.abs(a.net)));
};
/** Every day's trades, its open ones too, and its result. */
export function byDay(trades: ListedTrade[]): Map<string, { n: number; net: number | null }> {
  const days = new Map<string, { n: number; net: number | null }>();
  for (const t of trades) {
    const d = days.get(t.day) ?? { n: 0, net: null };
    d.n++; if (t.netPnl != null) d.net = (d.net ?? 0) + t.netPnl;
    days.set(t.day, d);
  }
  return days;
}
/** The finished trades with the best and the toughest result, and what the best few gave beside all the others. */
export function ends(trades: ListedTrade[], few = 5) {
  const done = trades.filter((t): t is ListedTrade & { netPnl: number } => t.netPnl != null).sort((a, b) => b.netPnl - a.netPnl);
  const net = (list: { netPnl: number }[]) => list.reduce((a, t) => a + t.netPnl, 0);
  return { best: done[0] ?? null, toughest: done.length > 1 ? done[done.length - 1] : null, few, top: net(done.slice(0, few)), rest: net(done.slice(few)), others: Math.max(0, done.length - few) };
}
/** How often trades are tagged: in all, each week (from Sunday), and the tags used most with their results. */
export function tagging(trades: ListedTrade[]) {
  const weeks = new Map<string, { week: string; n: number; tagged: number }>();
  for (const t of trades) {
    const at = new Date(t.day + "T12:00:00Z"); at.setUTCDate(at.getUTCDate() - at.getUTCDay());
    const week = at.toISOString().slice(0, 10), w = weeks.get(week) ?? { week, n: 0, tagged: 0 };
    w.n++; if (t.tags.length) w.tagged++;
    weeks.set(week, w);
  }
  const used = new Map<string, number>();
  for (const t of trades) for (const g of t.tags) used.set(g, (used.get(g) ?? 0) + 1);
  const results = new Map(sums(trades, t => t.tags).map(g => [g.key, g.net]));
  return {
    tagged: trades.filter(t => t.tags.length).length,
    weeks: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)),
    top: [...used].map(([tag, n]) => ({ tag, n, net: results.get(tag) ?? null })).sort((a, b) => b.n - a.n),
  };
}
