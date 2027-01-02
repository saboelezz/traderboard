/**
 * Statements that add up on screen. Their amounts are shown without cents, and rounded one by one a column comes out a dollar off.
 * So a line is rounded first and what it is made of is rounded to fit it, and a total is the sum of the periods as they are shown.
 */
export interface Line<C> {
  key: string;
  /** The row this one is a part of. `under`: it only says more about that row. `group`: it only opens into others. */
  of?: string; under?: string; group?: boolean;
  /** Money that adds up on screen. Any other row keeps its number. */
  whole?: boolean;
  amount?: (c: C) => number | null; value?: (c: C) => number | null;
  /** The lines above it that it is the sum of: they are rounded to fit it. */
  sum?: string[];
  /** Shown on other pages too, so it is rounded by itself and the lines beside it fit around it. */
  firm?: boolean;
  /** Lines that fit another sum already: this one is what they come to. */
  adds?: string[];
  /** The line whose periods it adds up. */
  runs?: string;
  /** What is there at one moment, such as a balance: its total is not the sum of the periods. */
  level?: boolean;
}

const near = (x: number) => Math.round(x) + 0, total = (list: (number | null)[]) => list.reduce<number>((a, x) => a + (x ?? 0), 0);
/** The parts rounded so that they come to `whole`: those nearest to the next number give way. Parts that are too far from it are only rounded. */
export function fit(parts: number[], whole: number): number[] {
  const out = parts.map(near);
  if (Math.abs(whole - total(parts)) >= 3) return out;
  for (let gap = whole - total(out); gap && out.length; gap = whole - total(out)) {
    const way = Math.sign(gap), i = parts.reduce((a, x, n) => ((x - out[n]) * way > (parts[a] - out[a]) * way ? n : a), 0);
    out[i] += way;
  }
  return out;
}

/** What every row shows in every column. `dec`: the decimals that money is written with. */
export function addUp<C extends { month: string }>(rows: Line<C>[], columns: C[], dec: number): (r: Line<C>, c: C) => number | null {
  const k = 10 ** dec, at = new Map(rows.map(r => [r.key, r])), shown = new Map<string, number | null>(), id = (r: Line<C>, c: C) => `${r.key} ${c.month}`;
  const raw = (r: Line<C>, c: C) => (r.amount ?? r.value)?.(c) ?? null, units = (r: Line<C>, c: C) => { const v = raw(r, c); return v == null ? null : v * k; };
  const counts = (r: Line<C> | undefined): r is Line<C> => !!r?.whole && !r.under && !r.group, lines = rows.filter(counts), named = (keys: string[] = []) => keys.map(x => at.get(x)).filter(counts);
  const now = (r: Line<C>, c: C) => shown.get(id(r, c)) ?? null, summed = new Set(lines.flatMap(r => r.sum ?? []));
  // What each line is made of: the rows right under it, and those behind every row that opens it in another way.
  const parts = new Map<string, Map<string, Line<C>[]>>();
  for (const r of lines) {
    const by = at.get(r.of ?? ""), line = by?.group ? at.get(by.of ?? "") : by;
    if (!counts(line)) continue;
    const ways = parts.get(line.key) ?? new Map<string, Line<C>[]>();
    parts.set(line.key, ways.set(r.of!, [...(ways.get(r.of!) ?? []), r]));
  }
  const split = (list: Line<C>[], c: C, n: number | null) => {
    const own = list.filter(r => units(r, c) != null), exact = own.map(r => units(r, c)!), out = n == null ? exact.map(near) : fit(exact, n);
    for (const r of list) { const i = own.indexOf(r); put(r, c, i < 0 ? null : out[i]); }
  };
  function put(r: Line<C>, c: C, n: number | null): void {
    shown.set(id(r, c), n);
    const sum = named(r.sum), firm = sum.filter(x => x.firm);
    for (const x of firm) { const v = units(x, c); put(x, c, v == null ? null : near(v)); }
    split(sum.filter(x => !x.firm), c, n == null ? null : n - total(firm.map(x => now(x, c))));
    for (const list of parts.get(r.key)?.values() ?? []) split(list, c, n);
  }
  const months = columns.filter(c => c.month !== "total"), all = columns.find(c => c.month === "total");
  const inside = new Set([...parts.values()].flatMap(ways => [...ways.values()].flat())), roots = lines.filter(r => !inside.has(r) && !summed.has(r.key) && !r.adds && !r.runs);
  for (const c of months) for (const r of roots) { const v = units(r, c); put(r, c, v == null ? null : near(v)); }
  if (all) for (const r of lines) {
    const v = units(r, all);
    if (!r.level) shown.set(id(r, all), v == null ? null : total(months.map(c => now(r, c))));
    else if (!inside.has(r)) { shown.set(id(r, all), v == null ? null : near(v)); for (const list of parts.get(r.key)?.values() ?? []) split(list, all, v == null ? null : near(v)); }
  }
  for (const r of lines) if (r.adds) for (const c of columns) shown.set(id(r, c), raw(r, c) == null ? null : total(named(r.adds).map(x => now(x, c))));
  for (const r of lines) if (r.runs) { const of = at.get(r.runs)!; let sum = 0; for (const c of months) shown.set(id(r, c), (sum += now(of, c) ?? 0)); if (all) shown.set(id(r, all), sum); }
  return (r, c) => { const n = shown.get(id(r, c)); return n === undefined ? raw(r, c) : n == null ? null : n / k; };
}
