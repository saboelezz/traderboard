/**
 * The Reports page, worked out in the browser from one list of trades (GET /api/board/trades), so every click
 * shows at once. Pure functions: pages/Reports.tsx draws what they return and lib/report-files.ts saves it.
 */
import { CHART_STEPS, addDays, type ChartStep } from "./chart-build.ts";
import { DIMS, SHOWN, type Dim, type Keys, type Picks, type Shown } from "./explore.ts";
import { FEE_KINDS, MEASURES, type MeasureKey, type SourceTrade, type Unit as SourceUnit } from "./source.ts";

export interface ReportTrade extends SourceTrade { entry: number | null; exit: number | null; size: number | null; note?: string | null }
export type Unit = SourceUnit | "time";
export type ColId = MeasureKey | "best" | "worst" | "onPlan" | "held" | "running";
export interface Col { name: string; unit: Unit; of: (ts: ReportTrade[]) => number | null }

const minutes = (t: ReportTrade) => (Date.parse(t.closedAt!) - Date.parse(t.at)) / 60_000;
const edge = (ts: ReportTrade[], f: (a: number, b: number) => number) => (ts.length ? ts.reduce((a, t) => f(a, t.net), ts[0].net) : null);
const own = (m: MeasureKey, name: string): Col => ({ name, unit: MEASURES[m].unit, of: ts => MEASURES[m].of(MEASURES[m].only?.(ts) ?? ts) });
/** Everything a table can show about a group of trades. Those shared with the source panel are worked out there. */
export const COLS: Record<ColId, Col> = {
  trades: own("trades", "Trades"), days: own("days", "Trading days"), perDay: own("perDay", "Trades a day"), winRate: own("winRate", "Win rate"),
  won: own("won", "Won, before fees"), lost: own("lost", "Lost, before fees"), gross: own("gross", "Before fees"), fees: own("fees", "Fees"),
  feeTaker: own("feeTaker", "Taker fees"), feeMaker: own("feeMaker", "Maker fees"), feeRebate: own("feeRebate", "Maker rebates"), feeOther: own("feeOther", "Other trading fees"),
  feeLiquidation: own("feeLiquidation", "Liquidation clearance fees"), feeUnknown: own("feeUnknown", "Fees not split"),
  net: own("net", "Net P&L"),
  running: { name: "Running total", unit: "money", of: () => null },
  avg: own("avg", "Average trade"), avgWinNet: own("avgWinNet", "Average win"), avgLossNet: own("avgLossNet", "Average loss"),
  avgWin: own("avgWin", "Average win, before fees"), avgLoss: own("avgLoss", "Average loss, before fees"),
  best: { name: "Best trade", unit: "money", of: ts => edge(ts, Math.max) }, worst: { name: "Toughest trade", unit: "money", of: ts => edge(ts, Math.min) },
  factor: own("factor", "Profit factor"), avgFee: own("avgFee", "Average fee"), feeShare: own("feeShare", "Fees out of gross profit"), lossShare: own("lossShare", "Losses out of gross profit"), netShare: own("netShare", "Kept out of gross profit"),
  wonTrades: own("wonTrades", "Winning trades"), lostTrades: own("lostTrades", "Losing trades"), netDay: own("netDay", "Average day"), avgGross: own("avgGross", "Average trade, before fees"), habits: own("habits", "Result of habit trades"),
  onPlan: { name: "On plan", unit: "pct", of: ts => { const said = ts.filter(t => t.planFollowed != null); return said.length ? said.filter(t => t.planFollowed).length / said.length : null; } },
  held: { name: "Time held", unit: "time", of: ts => { const done = ts.filter(t => t.closedAt); return done.length ? done.reduce((a, t) => a + minutes(t), 0) / done.length : null; } },
};
export const COL_IDS = Object.keys(COLS) as ColId[];
/** The number the source panel can explain; the others have no sum to show. */
export const measureOf = (c: ColId): MeasureKey | null => (c in MEASURES ? c as MeasureKey : null);

/** A table: what its rows are, what opens under each, what the columns split by, and what they show. */
export interface Layout { rows: Dim; then: Dim | null; across: Dim | null; cols: ColId[] }
export type Kind = "full" | "time" | "coins" | "habits" | "costs" | "style" | "trades" | "own";
export interface Plan { shown: Shown; charts: Dim[]; tables: Layout[]; list?: "ends" | "all" }
const table = (rows: Dim, then: Dim | null, cols: ColId[]): Layout => ({ rows, then, across: null, cols });
const USUAL: ColId[] = ["trades", "winRate", "gross", "fees", "net"];
/** The ready-made reports. "own" starts from a table the customer changes. */
export const PLANS: Record<Kind, Plan> = {
  full: { shown: "net", charts: ["time", "coin", "habit", "side", "held"], list: "ends",
    tables: [table("time", "coin", [...USUAL, "running"]), table("coin", "time", [...USUAL, "avg"]), table("habit", "coin", ["trades", "winRate", "net", "avg"])] },
  time: { shown: "net", charts: ["time"], tables: [table("time", "coin", ["trades", "winRate", "won", "lost", "fees", "net", "running"])] },
  coins: { shown: "net", charts: ["time", "coin"], tables: [table("coin", "time", [...USUAL, "avg", "best", "worst"])] },
  habits: { shown: "net", charts: ["time", "habit", "mood", "plan"], tables: [table("habit", "coin", ["trades", "winRate", "net", "avg", "best", "worst"]), table("mood", "habit", ["trades", "winRate", "net", "avg"]), table("plan", "habit", ["trades", "winRate", "net", "avg"])] },
  costs: { shown: "fees", charts: ["time", "exchange", "market"], tables: [table("exchange", "market", ["trades", ...FEE_KINDS, "fees", "avgFee", "feeShare"]), table("coin", "time", ["trades", ...FEE_KINDS, "fees", "avgFee", "feeShare"])] },
  style: { shown: "net", charts: ["side", "held", "market"], tables: [table("side", "held", [...USUAL, "avg", "factor"]), table("held", "side", [...USUAL, "avg", "factor"]), table("market", "side", [...USUAL, "avg", "factor"])] },
  trades: { shown: "net", charts: ["time"], tables: [], list: "all" },
  own: { shown: "net", charts: ["time"], tables: [table("coin", "side", USUAL)] },
};
export const KINDS = Object.keys(PLANS) as Kind[];
/** Without the kinds of fees nobody paid, which would be columns of zeros. */
export const paidOnly = (l: Layout, trades: ReportTrade[]): Layout => ({ ...l, cols: l.cols.filter(c => !(FEE_KINDS as ColId[]).includes(c) || Math.abs(COLS[c].of(trades) ?? 0) > 0.00005) });

/** What is on the page, small enough to keep in the address, so a link or a saved report opens it as it was. */
export interface View { kind: Kind; shown: Shown; step: ChartStep | null; picks: Picks; own: Layout }
export const viewOf = (kind: Kind, before?: View): View => ({ kind, shown: PLANS[kind].shown, step: before?.step ?? null, picks: before?.picks ?? {}, own: before?.own ?? PLANS.own.tables[0] });
const isDim = (d: unknown): d is Dim => DIMS.includes(d as Dim);
/** A view from an address or a saved report, or null when it makes no sense. */
export function readView(text: string | null): View | null {
  try {
    const v = JSON.parse(text ?? "null") as Partial<View> | null;
    if (!v || !KINDS.includes(v.kind as Kind)) return null;
    const o = v.own, usual = viewOf(v.kind as Kind);
    const cols = Array.isArray(o?.cols) ? COL_IDS.filter(c => o.cols.includes(c)) : [];
    return {
      kind: usual.kind, shown: SHOWN.includes(v.shown as Shown) ? v.shown as Shown : usual.shown, step: CHART_STEPS.includes(v.step as ChartStep) ? v.step as ChartStep : null,
      picks: Object.fromEntries(Object.entries(v.picks ?? {}).filter(([d, l]) => isDim(d) && Array.isArray(l) && l.length && l.every(k => typeof k === "string"))) as Picks,
      own: isDim(o?.rows) && cols.length ? { rows: o.rows, then: isDim(o.then) && o.then !== o.rows ? o.then : null, across: isDim(o.across) && o.across !== o.rows ? o.across : null, cols } : usual.own,
    };
  } catch { return null; }
}

export interface Row { key: string; trades: ReportTrade[]; values: (number | null)[]; from?: string; to?: string }
export function group(trades: ReportTrade[], key: (t: ReportTrade) => string): Map<string, ReportTrade[]> {
  const by = new Map<string, ReportTrade[]>();
  for (const t of trades) { const k = key(t), list = by.get(k); if (list) list.push(t); else by.set(k, [t]); }
  return by;
}
/** The rows of a table, or of what opens under one of its rows. */
export function rowsOf(trades: ReportTrade[], dim: Dim, cols: ColId[], keys: Keys): Row[] {
  const rows = [...group(trades, keys[dim])].map(([key, ts]): Row => ({ key, trades: ts, values: cols.map(c => COLS[c].of(ts)) }));
  const at = cols.indexOf("running");
  if (at < 0) return rows;
  // Added up from the first day, whatever order the rows are shown in. It means nothing for anything but time.
  if (dim === "time") {
    let sum = 0;
    for (const r of [...rows].sort((a, b) => a.key.localeCompare(b.key))) r.values[at] = sum += r.trades.reduce((a, t) => a + t.net, 0);
  }
  return rows;
}

export interface Order { col: number; up: boolean }
/** -1 is the name: by date for time, by the name itself for the rest. Rows without a number come last either way. */
export function ordered(rows: Row[], o: Order, name: (key: string) => string, byKey: boolean): Row[] {
  const sign = o.up ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (o.col < 0) return sign * (byKey ? a.key.localeCompare(b.key) : name(a.key).localeCompare(name(b.key)));
    const x = a.values[o.col], y = b.values[o.col];
    if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1;
    return sign * (x - y) || a.key.localeCompare(b.key);
  });
}

/** With more groups than this across the top, the smallest are added up as one. */
export const MOST_ACROSS = 8;
export const OTHERS = "\u0000others";
/** Column groups across the top: the ones with most trades, time in its own order. */
export function acrossOf(trades: ReportTrade[], dim: Dim, keys: Keys): { heads: string[]; of: (t: ReportTrade) => string } {
  const by = group(trades, keys[dim]);
  if (dim === "time") {
    const all = [...by.keys()].sort(), heads = all.slice(-MOST_ACROSS), first = heads[0];
    return all.length > heads.length ? { heads: [OTHERS, ...heads], of: t => (keys.time(t) < first ? OTHERS : keys.time(t)) } : { heads, of: keys.time };
  }
  const all = [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([k]) => k);
  if (all.length <= MOST_ACROSS) return { heads: all, of: keys[dim] };
  const heads = all.slice(0, MOST_ACROSS), kept = new Set(heads);
  return { heads: [...heads, OTHERS], of: t => (kept.has(keys[dim](t)) ? keys[dim](t) : OTHERS) };
}

/** The days just before, as many as these. `whole` is the calendar period before, when these are one. */
export function daysBefore(r: { from: string; to: string }, whole: { from: string; to: string } | null, today: string): { from: string; to: string } {
  const n = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000);
  if (!whole) return { from: addDays(r.from, -n - 1), to: addDays(r.from, -1) };
  if (r.to < today) return { from: whole.from, to: whole.to };
  // A month still running is held against the same days of the month before.
  const end = addDays(whole.from, n);
  return { from: whole.from, to: end < whole.to ? end : whole.to };
}

/** What a report says in words, as facts; pages/Reports.tsx puts them into sentences. */
export interface Facts {
  net: number; trades: number; before: number | null; best: { key: string; net: number; trades: number } | null; bestDay: { day: string; net: number } | null;
  fees: number; feeShare: number | null; calm: { net: number; trades: number } | null; habit: { key: string; net: number; trades: number } | null;
}
const netOf = (ts: ReportTrade[]) => ts.reduce((a, t) => a + t.net, 0);
export function factsOf(trades: ReportTrade[], earlier: ReportTrade[] | null): Facts {
  const top = (key: (t: ReportTrade) => string, worst = false) => [...group(trades, key)].map(([k, ts]) => ({ key: k, net: netOf(ts), trades: ts.length }))
    .reduce<{ key: string; net: number; trades: number } | null>((a, g) => (!a || (worst ? g.net < a.net : g.net > a.net) ? g : a), null);
  const best = top(t => t.coin), day = top(t => t.day), marked = trades.filter(t => t.habit), calm = trades.filter(t => !t.habit);
  const habit = [...group(marked, t => t.habit!)].map(([k, ts]) => ({ key: k, net: netOf(ts), trades: ts.length })).sort((a, b) => a.net - b.net)[0];
  return {
    net: netOf(trades), trades: trades.length, before: earlier?.length ? netOf(earlier) : null,
    best: best && best.net > 0 ? best : null, bestDay: day && day.net > 0 ? { day: day.key, net: day.net } : null,
    fees: trades.reduce((a, t) => a + t.fees, 0), feeShare: COLS.feeShare.of(trades),
    calm: marked.length && calm.length ? { net: netOf(calm), trades: calm.length } : null, habit: habit && habit.net < 0 ? habit : null,
  };
}
