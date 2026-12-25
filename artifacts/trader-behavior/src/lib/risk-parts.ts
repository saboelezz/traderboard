/** `end`: everything beyond this side is counted in it too. */
export interface Bin { from: number; to: number; days: number; end?: "low" | "high" }
export interface DayShape { bins: Bin[]; usualLoss: number | null; usualGain: number | null; /** 19 of 20 days were better than this. */ rough: number | null }

const BINS = 12, ENOUGH = 20;
const middle = (xs: number[]) => (xs.length ? (xs[(xs.length - 1) >> 1] + xs[xs.length >> 1]) / 2 : null);
/** 1, 2 or 5 times a power of ten, not below `n`. */
const round = (n: number) => { const p = 10 ** Math.floor(Math.log10(n)); return ([1, 2, 5].find(m => m * p >= n * 0.9999) ?? 10) * p; };

/** How often a day ended where: the days with a finished trade in even steps from zero. The odd extreme day joins the last step, or it would squeeze all the others together. */
export function dayShape(nets: number[]): DayShape {
  const all = [...nets].sort((a, b) => a - b), n = all.length, few = Math.floor(n / ENOUGH);
  const usualLoss = middle(all.filter(x => x < 0)), usualGain = middle(all.filter(x => x > 0));
  const rough = few ? all[few - 1] : null;
  const low = Math.min(0, all[few] ?? 0), high = Math.max(0, all[n - 1 - few] ?? 0);
  if (high - low <= 0) return { bins: [], usualLoss, usualGain, rough };
  const wide = round((high - low) / (BINS - 2)), first = Math.floor(low / wide), last = Math.max(first, Math.ceil(high / wide) - 1);
  const bins: Bin[] = Array.from({ length: last - first + 1 }, (_, i) => ({ from: (first + i) * wide, to: (first + i + 1) * wide, days: 0 }));
  for (const x of all) {
    const at = Math.floor(x / wide) - first, bin = bins[Math.min(Math.max(at, 0), bins.length - 1)];
    bin.days++;
    if (at < 0) bin.end = "low";
    // A day exactly on the last edge belongs to that step.
    else if (at >= bins.length && x > bin.to) bin.end = "high";
  }
  return { bins, usualLoss, usualGain, rough };
}
