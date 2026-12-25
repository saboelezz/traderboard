import { heldKey, sums, sumsBy, type Sums } from "./explore.ts";
import { HABITS, type SourceTrade } from "./source.ts";

/**
 * What the page of one coin says (pages/CoinPage.tsx), worked out from the trades of its dates. Pure functions.
 * It describes past trades only, and says that something works better only where chance is an unlikely reason.
 */

/** With fewer finished trades on either side nothing is compared. */
export const ENOUGH = 10;
/** Standard errors between two groups before one is called better. Four things are looked at, so two would be too few. */
const CLEAR = 2.5;

/** Where the coin stands by result among the coins with enough trades. Null when there is nothing to stand beside. */
export function placeOf(trades: SourceTrade[], coin: string): { rank: number; of: number } | null {
  const main = [...sumsBy(trades, t => t.coin)].filter(([, s]) => s.trades >= ENOUGH).sort((a, b) => b[1].net - a[1].net);
  const at = main.findIndex(([c]) => c === coin);
  return at < 0 || main.length < 2 ? null : { rank: at + 1, of: main.length };
}

const rateGap = (a: number, n: number, b: number, m: number): number => {
  const all = (a + b) / (n + m), se = Math.sqrt(all * (1 - all) * (1 / n + 1 / m));
  return se ? (a / n - b / m) / se : 0;
};
function meanGap(a: SourceTrade[], b: SourceTrade[]): number {
  const of = (ts: SourceTrade[]) => { const mean = ts.reduce((x, t) => x + t.net, 0) / ts.length; return { mean, part: ts.reduce((x, t) => x + (t.net - mean) ** 2, 0) / (ts.length - 1) / ts.length }; };
  const x = of(a), y = of(b), se = Math.sqrt(x.part + y.part);
  return se ? (x.mean - y.mean) / se : 0;
}

export type Side = "short_held" | "long_held" | "long" | "short";
export interface Better { better: Side; other: Side; by: "avg" | "winRate"; a: Sums; b: Sums }
const PAIRS: [Side, Side, (t: SourceTrade) => boolean | null][] = [
  ["short_held", "long_held", t => { const h = heldKey(t); return h ? h === "hour" || h === "day" : null; }],
  ["long", "short", t => t.side === "long"],
];
/**
 * What clearly works better on these trades: up to a day or longer, long or short. By the average trade, or else by how
 * often it won; never when the two disagree, as many small wins beside one large loss do.
 */
export function whatWorks(trades: SourceTrade[]): Better | null {
  let best: (Better & { gap: number }) | null = null;
  for (const [one, two, is] of PAIRS) {
    const a = trades.filter(t => is(t) === true), b = trades.filter(t => is(t) === false);
    if (a.length < ENOUGH || b.length < ENOUGH) continue;
    const x = sums(a), y = sums(b), mean = meanGap(a, b), rate = rateGap(x.wins, x.trades, y.wins, y.trades);
    if (mean * rate <= 0) continue;
    const by = Math.abs(mean) >= CLEAR ? "avg" : "winRate", gap = Math.abs(by === "avg" ? mean : rate);
    if (gap < CLEAR || (best && best.gap >= gap)) continue;
    best = mean > 0 ? { better: one, other: two, by, a: x, b: y, gap } : { better: two, other: one, by, a: y, b: x, gap };
  }
  if (!best) return null;
  const { gap: _gap, ...said } = best;
  return said;
}

export interface HabitLine { habit: string; here: number; share: number; elsewhere: number; net: number; /** Set only when the difference is clear. */ way: "more" | "less" | null }
const shows = (t: SourceTrade, habit: string) => !!t.habits?.includes(habit);
const wayOf = (a: number, n: number, b: number, m: number): HabitLine["way"] => {
  if (n < ENOUGH || m < ENOUGH) return null;
  const gap = rateGap(a, n, b, m);
  return Math.abs(gap) < CLEAR ? null : gap > 0 ? "more" : "less";
};
/** Each habit seen on the coin: its share of the trades here and on the other coins, and what those trades made. Most frequent first. */
export function habitLines(mine: SourceTrade[], others: SourceTrade[]): HabitLine[] {
  const n = mine.length, m = others.length;
  return HABITS.map((habit): HabitLine => {
    const here = mine.filter(t => shows(t, habit)), there = others.filter(t => shows(t, habit)).length;
    return { habit, here: here.length, share: n ? here.length / n : 0, elsewhere: m ? there / m : 0, net: here.reduce((a, t) => a + t.net, 0), way: wayOf(here.length, n, there, m) };
  }).filter(l => l.here || l.way === "less").sort((a, b) => b.share - a.share || b.elsewhere - a.elsewhere);
}
/** The share of trades with any habit, here and on the other coins. */
export function anyHabit(mine: SourceTrade[], others: SourceTrade[]): { share: number; elsewhere: number | null; way: HabitLine["way"] } {
  const count = (ts: SourceTrade[]) => ts.filter(t => HABITS.some(h => shows(t, h))).length, a = count(mine), b = count(others);
  return { share: mine.length ? a / mine.length : 0, elsewhere: others.length >= ENOUGH ? b / others.length : null, way: wayOf(a, mine.length, b, others.length) };
}
