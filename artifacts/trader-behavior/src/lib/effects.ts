/** Trades that have something in common, such as a mood or a weekday, and what one of them gave on average. */
export interface Group { key: string; n: number; avg: number }

/**
 * The groups whose average trade went better or worse than the usual one, the biggest difference first.
 * A group counts from 5 trades and a twentieth of all of them, and only when as many trades are outside it:
 * a smaller one is too easily chance, and one with nearly every trade is the usual trade itself.
 */
export function effectsOf<G extends Group>(groups: G[], usual: number, all: number, most = 4): { helps: (G & { diff: number })[]; improve: (G & { diff: number })[]; least: number } {
  const least = Math.max(5, Math.ceil(all / 20));
  const judged = groups.filter(g => g.n >= least && all - g.n >= least).map(g => ({ ...g, diff: g.avg - usual })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  return { helps: judged.filter(g => g.diff > 0).slice(0, most), improve: judged.filter(g => g.diff < 0).slice(0, most), least };
}
