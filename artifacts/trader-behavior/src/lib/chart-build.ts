/**
 * The dashboard's own chart, worked out in the browser from the list of trades (GET /api/board/trades),
 * so every choice shows at once. Pure functions: ChartBuilder.tsx draws what they return.
 */
export interface ChartTrade {
  id: number; at: string; closedAt: string | null; day: string; symbol: string; market: string; side: "long" | "short";
  gross: number; fees: number; net: number; habit: string | null; habits?: string[]; liquidated?: boolean; mood: string | null; planFollowed: boolean | null;
}
export type ChartStep = "day" | "week" | "month" | "quarter";
export const CHART_STEPS: ChartStep[] = ["day", "week", "month", "quarter"];
/** More points than this can't be read or clicked. */
export const MAX_POINTS = 190;

/** Measures on one scale share a chart; the others get their own below, so no line is read against the wrong scale. */
export type Unit = "money" | "avg" | "pct" | "count" | "time";
export const UNITS: Unit[] = ["money", "avg", "pct", "count", "time"];
export type MeasureId = "net" | "running" | "gross" | "fees" | "habits" | "drop" | "avg" | "winRate" | "onPlan" | "trades" | "habitTrades" | "held";
export type Style = "bar" | "line";
export interface Measure { id: MeasureId; name: string; about: string; unit: Unit; style: Style; colour: number }
/** `colour` is a place in the chart colours of index.css (--series-1 …). It belongs to the measure, whatever else is shown. */
export const MEASURES: Measure[] = [
  { id: "net", name: "Net P&L", about: "What you made or lost after fees", unit: "money", style: "bar", colour: 5 },
  { id: "running", name: "Running total", about: "Running total of net P&L from the first day shown", unit: "money", style: "line", colour: 1 },
  { id: "gross", name: "Before fees", about: "The result before fees are taken off", unit: "money", style: "line", colour: 3 },
  { id: "fees", name: "Fees", about: "What you paid, below the zero line", unit: "money", style: "bar", colour: 2 },
  { id: "habits", name: "Result of habit trades", about: "What the trades showing an emotional habit made or lost", unit: "money", style: "bar", colour: 4 },
  { id: "drop", name: "Drop from the peak", about: "How far the running total is below its best point", unit: "money", style: "line", colour: 2 },
  { id: "avg", name: "Average trade", about: "Net P&L of a usual trade", unit: "avg", style: "bar", colour: 5 },
  { id: "winRate", name: "Win rate", about: "Trades that made money after fees", unit: "pct", style: "line", colour: 1 },
  { id: "onPlan", name: "On plan", about: "Of the trades you marked, how many followed your plan", unit: "pct", style: "line", colour: 2 },
  { id: "trades", name: "Number of trades", about: "Finished trades", unit: "count", style: "bar", colour: 1 },
  { id: "habitTrades", name: "Number of habit trades", about: "How many trades showed an emotional habit", unit: "count", style: "bar", colour: 2 },
  { id: "held", name: "Time held", about: "How long a usual trade stayed open", unit: "time", style: "line", colour: 1 },
];

export type Split = "none" | "coin" | "side" | "market" | "habit" | "mood" | "plan";
export const SPLITS: Split[] = ["none", "coin", "side", "market", "habit", "mood", "plan"];
/** Only this many groups can be told apart by colour; the rest are added up as "other". */
export const MAX_GROUPS = 5;

const DAY_MS = 86_400_000;
export const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
const START: Record<ChartStep, (d: string) => string> = {
  day: d => d,
  week: d => addDays(d, -new Date(d + "T00:00:00Z").getUTCDay()), // weeks start on Sunday, as everywhere on the site
  month: d => d.slice(0, 7) + "-01",
  quarter: d => `${d.slice(0, 5)}${String(Math.floor((Number(d.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`,
};
export const startOf = (step: ChartStep, day: string): string => START[step](day);
const LONGEST: Record<ChartStep, number> = { day: 1, week: 7, month: 31, quarter: 92 };

export interface Slot { key: string; from: string; to: string }
/** Every step between two days, also those without trades, so gaps in trading stay visible. */
export function slots(from: string, to: string, step: ChartStep): Slot[] {
  const out: Slot[] = [];
  for (let start = START[step](from); start <= to;) {
    const next = START[step](addDays(start, LONGEST[step]));
    const end = addDays(next, -1);
    out.push({ key: start, from: start < from ? from : start, to: end > to ? to : end });
    start = next;
  }
  return out;
}
export const fits = (from: string, to: string, step: ChartStep) =>
  (Date.parse(to) - Date.parse(from)) / DAY_MS / LONGEST[step] <= MAX_POINTS && slots(from, to, step).length <= MAX_POINTS;
export const stepFor = (from: string, to: string, wanted: ChartStep): ChartStep =>
  CHART_STEPS.slice(CHART_STEPS.indexOf(wanted)).find(s => fits(from, to, s)) ?? "quarter";

export type Values = Record<MeasureId, number | null>;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Every measure for one lot of trades. `running` and `drop` need the steps before, so points() fills them in. */
export function measure(ts: ChartTrade[]): Values {
  const n = ts.length, habit = ts.filter(t => t.habit), said = ts.filter(t => t.planFollowed != null);
  const held = ts.filter(t => t.closedAt).map(t => (Date.parse(t.closedAt!) - Date.parse(t.at)) / 60_000);
  const net = sum(ts.map(t => t.net));
  return {
    net: n ? net : null, gross: n ? sum(ts.map(t => t.gross)) : null, fees: n ? -sum(ts.map(t => t.fees)) : null,
    habits: habit.length ? sum(habit.map(t => t.net)) : null, running: null, drop: null,
    avg: n ? net / n : null, winRate: n ? ts.filter(t => t.net > 0).length / n : null,
    onPlan: said.length ? said.filter(t => t.planFollowed).length / said.length : null,
    trades: n, habitTrades: habit.length, held: held.length ? sum(held) / held.length : null,
  };
}

export interface Point extends Slot, Values { trades: number; list: ChartTrade[] }
export function points(trades: ChartTrade[], from: string, to: string, step: ChartStep): Point[] {
  const all = slots(from, to, step), at = new Map(all.map(s => [s.key, [] as ChartTrade[]]));
  for (const t of trades) at.get(START[step](t.day))?.push(t);
  let running = 0, best = 0;
  return all.map(s => {
    const list = at.get(s.key)!;
    running += sum(list.map(t => t.net));
    best = Math.max(best, running);
    return { ...s, ...measure(list), trades: list.length, running, drop: running - best, list };
  });
}
/** The figure beside each measure's name: the whole time shown, and for the drop its deepest point. */
export function totals(ps: Point[]): Values {
  const all = measure(ps.flatMap(p => p.list));
  return { ...all, running: ps.length ? ps[ps.length - 1].running : null, drop: ps.length ? Math.min(...ps.map(p => p.drop!)) : null };
}

export interface Group { key: string; net: number; trades: number; colour: number }
export const OTHER = "~other";
const KEY: Record<Exclude<Split, "none">, (t: ChartTrade) => string> = {
  coin: t => t.symbol, side: t => t.side, market: t => t.market, habit: t => t.habit ?? "", mood: t => t.mood ?? "",
  plan: t => (t.planFollowed == null ? "" : t.planFollowed ? "yes" : "no"),
};
/** What the trades split into, most traded first. "" is "none": no habit, or nothing marked. Colour 0 is grey. */
export function groups(trades: ChartTrade[], split: Exclude<Split, "none">): Group[] {
  const by = new Map<string, ChartTrade[]>();
  for (const t of trades) { const k = KEY[split](t); by.set(k, [...(by.get(k) ?? []), t]); }
  const line = (key: string, ts: ChartTrade[], colour: number): Group => ({ key, net: sum(ts.map(t => t.net)), trades: ts.length, colour });
  const named = [...by].filter(([k]) => k).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const out = named.slice(0, MAX_GROUPS).map(([k, ts], i) => line(k, ts, i + 1));
  const rest = named.slice(MAX_GROUPS).flatMap(([, ts]) => ts);
  if (rest.length) out.push(line(OTHER, rest, 0));
  if (by.has("")) out.push(line("", by.get("")!, 0));
  return out;
}
/** Net P&L of each group in each step: `bar:key` on its own, `line:key` added up so far. */
export function groupPoints(ps: Point[], gs: Group[], split: Exclude<Split, "none">): Record<string, number>[] {
  const known = new Set(gs.map(g => g.key)), so = new Map<string, number>();
  return ps.map(p => {
    const row: Record<string, number> = {};
    for (const g of gs) row[`bar:${g.key}`] = 0;
    for (const t of p.list) { const k = KEY[split](t); row[`bar:${known.has(k) ? k : OTHER}`] += t.net; }
    for (const g of gs) { so.set(g.key, (so.get(g.key) ?? 0) + row[`bar:${g.key}`]); row[`line:${g.key}`] = so.get(g.key)!; }
    return row;
  });
}
