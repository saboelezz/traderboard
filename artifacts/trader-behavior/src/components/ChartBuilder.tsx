import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, LineChart as LineIcon, Plus, Table2, X } from "lucide-react";
import { MoneyTick } from "@/components/Amount";
import { CoinSearch } from "@/components/BoardControls";
import { Liquidated } from "@/components/MoneyMoves";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { Ltr, Money, pct } from "@/components/MoneyBoard";
import { ariaSort, SortButton } from "@/components/SortHead";
import { Inside, TipBox, type TipLine } from "@/components/Tips";
import { LatestTrades } from "@/components/LatestTrades";
import { around, type DateRange } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBoardText } from "@/lib/board-text";
import {
  CHART_STEPS, MEASURES, OTHER, SPLITS, UNITS, addDays, fits, groupPoints, groups, measure, points, stepFor, totals,
  type ChartStep, type ChartTrade, type Measure, type MeasureId, type Point, type Split, type Style, type Unit,
} from "@/lib/chart-build";
import { slotName, tick } from "@/lib/chart-names";
import { sorted, type Sort } from "@/lib/sort";
import { namedHabit, type SourceTrade } from "@/lib/source";
import { getJson } from "@/lib/get-json";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { say, spanText, when } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * The Chart tab: a chart the trader puts together. They tick the measures, pick bars or a line for each,
 * the step, a split (by coin, habit, mood …) and a coin or side, then can keep it under a name.
 * Measures on different scales are drawn one under the other over the same days.
 */
interface Look { step: ChartStep; shown: Partial<Record<MeasureId, Style>>; split: Split; splitStyle: Style; compare: boolean }
const READY: { name: string; look: Look }[] = [
  { name: "Growth", look: { step: "day", shown: { net: "bar", running: "line" }, split: "none", splitStyle: "bar", compare: false } },
  { name: "Cost of emotions", look: { step: "week", shown: { net: "bar", habits: "bar", habitTrades: "bar" }, split: "none", splitStyle: "bar", compare: false } },
  { name: "Fees", look: { step: "week", shown: { gross: "line", net: "line", fees: "bar", trades: "bar" }, split: "none", splitStyle: "bar", compare: false } },
  { name: "Quality", look: { step: "week", shown: { avg: "bar", winRate: "line", trades: "bar" }, split: "none", splitStyle: "bar", compare: false } },
  { name: "Risk", look: { step: "day", shown: { running: "line", drop: "line" }, split: "none", splitStyle: "bar", compare: false } },
  { name: "Coins", look: { step: "week", shown: { net: "bar", trades: "bar" }, split: "coin", splitStyle: "line", compare: false } },
];
const STORE = "tb_chart", SAVED = "tb_charts", MAX_SAVED = 12;
const isLook = (x: unknown): x is Look => {
  const l = x as Look | null;
  return !!l && CHART_STEPS.includes(l.step) && SPLITS.includes(l.split) && typeof l.shown === "object" && l.shown !== null
    && Object.entries(l.shown).every(([k, v]) => MEASURES.some(m => m.id === k) && (v === "bar" || v === "line"));
};
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const same = (a: Look, b: Look) => a.step === b.step && a.split === b.split && a.compare === b.compare && (a.split === "none" || a.splitStyle === b.splitStyle)
  && MEASURES.every(m => a.shown[m.id] === b.shown[m.id]);

const colour = (n: number) => (n ? `var(--series-${n})` : "hsl(var(--muted-foreground))");
const STEP_NAMES: Record<ChartStep, string> = { day: "Day", week: "Week", month: "Month", quarter: "Quarter" };
const SPLIT_NAMES: Record<Split, string> = { none: "Nothing", coin: "Coin", side: "Long and short", market: "Market", habit: "Habit", mood: "Mood", plan: "On plan or not" };
const LANE: Record<Unit, string> = { money: "Money", avg: "Average trade", pct: "Out of 100", count: "Trades", time: "Time held" };
function Value({ unit, v, className }: { unit: Unit; v: number | null; className?: string }) {
  if (v == null) return <span className={className}>-</span>;
  if (unit === "money" || unit === "avg") return <Money v={v} className={className} />;
  return <Ltr className={className}>{unit === "pct" ? pct(v) : unit === "time" ? spanText(v) : v}</Ltr>;
}
const BOX = "h-9 rounded-lg border border-border bg-card px-2.5 text-sm";
const Swatch = ({ c, style, sign }: { c: number; style: Style; sign?: boolean }) => (
  <span aria-hidden className={cn("inline-block shrink-0 rounded-sm", style === "line" ? "h-0.5 w-3.5" : "h-3 w-3")}
    style={{ background: sign ? "linear-gradient(135deg, var(--up-600) 50%, var(--down-600) 50%)" : colour(c) }} />
);
/** Bars of the result itself are green and red like every amount on the site. */
const twoTone = (m: Measure, style: Style) => style === "bar" && (m.id === "net" || m.id === "avg");

export default function ChartBuilder({ range, onDates }: { range: DateRange; onDates: (r: DateRange) => void }) {
  const tx = useBoardText();
  const rv = useReviewText();
  const [look, setLookState] = useState<Look>(() => { const l = read(STORE); return isLook(l) ? l : READY[0].look; });
  const setLook = (l: Look) => { setLookState(l); write(STORE, l); setPicked(null); };
  const [saved, setSavedState] = useState<{ name: string; look: Look }[]>(() => {
    const s = read(SAVED);
    return Array.isArray(s) ? s.filter(x => typeof x?.name === "string" && isLook(x.look)).slice(0, MAX_SAVED) : [];
  });
  const setSaved = (s: typeof saved) => { setSavedState(s); write(SAVED, s); };
  const [naming, setNaming] = useState<string | null>(null);
  const [coin, setCoin] = useState("");
  const [side, setSide] = useState("");
  const [market, setMarket] = useState("");
  const [hidden, setHidden] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [table, setTable] = useState(false);

  // The server looks back ten years at most.
  const oldest = addDays(range.to, -3650);
  const asked = range.from < oldest ? oldest : range.from;
  const days = (Date.parse(range.to) - Date.parse(asked)) / 86_400_000 + 1;
  const load = (from: string, to: string) => ({
    queryKey: ["board-trades", "chart", from, to],
    queryFn: (): Promise<{ trades: ChartTrade[] }> => getJson(`/api/board/trades?tile=custom:${from}:${to}`),
    staleTime: 30_000,
  });
  const main = useQuery({ ...load(asked, range.to), placeholderData: prev => prev });
  const canCompare = range.preset !== "all" && look.split === "none";
  const before = useQuery({ ...load(addDays(asked, -days), addDays(asked, -1)), enabled: canCompare && look.compare });
  const comparing = canCompare && look.compare && !!before.data?.trades.length;

  const all = main.data?.trades;
  const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^10{3,}(?=[A-Z])/, "");
  const keep = (t: ChartTrade) => (!coin || plain(t.symbol).startsWith(plain(coin))) && (!side || t.side === side) && (!market || t.market === market);
  const kept = useMemo(() => (all ?? []).filter(keep), [all, coin, side, market]);
  // Starts at the first trade, not with empty months before it, unless the dates were picked or are compared.
  const first = useMemo(() => (all ?? []).reduce((m, t) => (t.day < m ? t.day : m), range.to), [all, range.to]);
  const from = range.preset !== "custom" && !comparing && first > asked ? first : asked;
  const step = stepFor(from, range.to, look.step);
  const ps = useMemo(() => points(kept, from, range.to, step), [kept, from, range.to, step]);
  const whole = useMemo(() => totals(ps), [ps]);
  const split = look.split;
  const gs = useMemo(() => (split === "none" ? [] : groups(kept, split)), [kept, split]);
  const chosen = MEASURES.filter(m => look.shown[m.id]);
  // The period before is drawn for one measure: the running total when it is shown, or the first money one.
  const ghostOf = comparing ? chosen.find(m => m.id === "running") ?? chosen.find(m => m.unit === "money") : undefined;
  const ghost = useMemo(() => (ghostOf ? points(before.data!.trades.filter(keep), addDays(from, -days), addDays(from, -1), step) : []), [ghostOf, before.data, from, step, coin, side, market]);
  const rows = useMemo(() => {
    const g = split === "none" ? [] : groupPoints(ps, gs, split);
    return ps.map((p, i) => ({ ...p, ...g[i], ghost: ghostOf ? ghost[i]?.[ghostOf.id] ?? null : null }));
  }, [ps, gs, split, ghost, ghostOf]);

  if (main.isError) return <div className="rounded-xl border border-border p-6 text-sm space-y-3"><p>{say("The chart could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => main.refetch()}>{tx("retry")}</Button></div>;
  if (!all) return <Skeleton className="h-[32rem] rounded-xl" />;

  const toggle = (m: Measure) => {
    const shown = { ...look.shown };
    if (shown[m.id]) delete shown[m.id]; else shown[m.id] = m.style;
    if (Object.keys(shown).length) setLook({ ...look, shown });
  };
  const groupName = (key: string): string => {
    if (key === OTHER) return say("Other");
    if (key === "") return split === "habit" ? say("No habit") : say("Not marked");
    if (split === "side") return key === "long" ? tx("long") : tx("short");
    if (split === "market") return key === "spot" || key === "futures" || key === "options" ? tx(key) : key === "margin" ? say("Margin") : key;
    if (split === "habit") return rv(key as ReviewKey);
    if (split === "plan") return key === "yes" ? say("On plan") : say("Off plan");
    return split === "mood" ? say(key).replace(/^./, c => c.toUpperCase()) : key;
  };
  const visible = gs.filter(g => !hidden.includes(`${split}:${g.key}`));
  /** Every lane tells the same story about a point: what is drawn, what it was before, and what is inside it. */
  const tipFor = (p: Row) => {
    const shown: TipLine[] = split !== "none"
      ? visible.map(g => ({ mark: <Swatch c={g.colour} style={look.splitStyle} />, name: groupName(g.key), value: <Money v={p[`${look.splitStyle}:${g.key}`]} /> }))
      : chosen.map(m => ({ mark: <Swatch c={m.colour} style={look.shown[m.id]!} sign={twoTone(m, look.shown[m.id]!)} />, name: say(m.name), value: <Value unit={m.unit} v={p[m.id]} /> }));
    return (
      <TipBox title={slotName(step, p)} hint={p.trades ? say("Click to see these trades") : undefined}
        lines={[...shown, !!ghostOf && p.ghost != null && { mark: <span className="w-3.5 border-t-2 border-dashed border-muted-foreground" />, name: say("Previous period"), value: <Value unit={ghostOf.unit} v={p.ghost} /> }]}>
        {p.trades > 0 && split === "none" && <Inside trades={p.list.map(t => ({ ...(t as SourceTrade), coin: coinOf(t.symbol) }))} />}
      </TipBox>
    );
  };
  /** What one measure is, and its best and lowest point in the dates shown. */
  const measureTip = (m: Measure) => {
    const has = ps.filter(p => p.trades && p[m.id] != null).sort((a, b) => b[m.id]! - a[m.id]!), top = has[0], low = has[has.length - 1];
    const at = (name: string, p: Point): TipLine => ({ name: `${name} · ${slotName(step, p)}`, value: <Value unit={m.unit} v={p[m.id]} /> });
    return (
      <TipBox title={say(m.name)} lines={[has.length > 1 && at(say("Highest"), top), has.length > 1 && at(say("Lowest"), low), { name: say("All dates shown"), value: <Value unit={m.unit} v={whole[m.id]} />, strong: true }]}>
        <p className="text-muted-foreground">{say(m.about)}</p>
      </TipBox>
    );
  };
  // With a split, the money chart shows the groups, so money measures wait until it is off.
  const lanes = UNITS.map(unit => ({ unit, list: chosen.filter(m => m.unit === unit && !(split !== "none" && unit === "money")) }))
    .filter(l => l.list.length > 0 || (l.unit === "money" && split !== "none"));
  const isReady = (l: Look) => same(l, look);
  const choice = picked ? ps.find(p => p.key === picked) : undefined;
  const filtered = coin || side || market;
  const save = () => {
    const name = (naming ?? "").trim();
    if (name) setSaved([...saved.filter(s => s.name !== name), { name, look }].slice(-MAX_SAVED));
    setNaming(null);
  };
  const pill = (on: boolean) => cn("rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={say("Ready-made charts")}>
        {READY.map(r => <button key={r.name} type="button" aria-pressed={isReady(r.look)} onClick={() => setLook(r.look)} className={pill(isReady(r.look))}>{say(r.name)}</button>)}
        {saved.map(s => (
          <span key={s.name} className={cn(pill(isReady(s.look)), "inline-flex items-center gap-1 pe-1.5")}>
            <button type="button" aria-pressed={isReady(s.look)} onClick={() => setLook(s.look)}>{s.name}</button>
            <button type="button" aria-label={say("Delete the chart {name}", { name: s.name })} onClick={() => setSaved(saved.filter(x => x !== s))} className="rounded-full p-0.5 hover:bg-foreground/15"><X className="h-3 w-3" /></button>
          </span>
        ))}
        {naming == null
          ? <button type="button" onClick={() => setNaming("")} disabled={saved.length >= MAX_SAVED} className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-xs text-primary hover:bg-muted disabled:opacity-50"><Plus className="h-3 w-3" />{say("Save this chart")}</button>
          : (
            <form onSubmit={e => { e.preventDefault(); save(); }} className="inline-flex items-center gap-1">
              <input autoFocus value={naming} onChange={e => setNaming(e.target.value)} onKeyDown={e => { if (e.key === "Escape") setNaming(null); }} maxLength={30} aria-label={say("Name of the chart")} placeholder={say("Name of the chart")} className="h-7 w-40 rounded-md border border-border bg-background px-2 text-xs" />
              <Button type="submit" size="sm" className="h-7 px-2.5 text-xs" disabled={!naming.trim()}>{say("Save")}</Button>
            </form>
          )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="seg" role="group" aria-label={say("Show by")}>
          {CHART_STEPS.map(s => {
            const no = !fits(from, range.to, s);
            return <button key={s} type="button" disabled={no} aria-pressed={step === s} title={no ? say("Too many points for this time. Choose a shorter time.") : undefined} onClick={() => setLook({ ...look, step: s })}
              className={cn("rounded-md px-2.5 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-40", step === s ? "bg-primary text-primary-foreground" : "text-muted-foreground enabled:hover:text-foreground")}>{say(STEP_NAMES[s])}</button>;
          })}
        </div>
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">{say("Split by")}
          <select value={split} onChange={e => setLook({ ...look, split: e.target.value as Split })} className={cn(BOX, "font-medium text-foreground")}>
            {SPLITS.map(s => <option key={s} value={s}>{say(SPLIT_NAMES[s])}</option>)}
          </select>
        </label>
        <CoinSearch value={coin} coins={[...new Set(all.map(t => t.symbol))]} onChange={q => { setCoin(q); setPicked(null); }} />
        <select value={side} onChange={e => setSide(e.target.value)} aria-label={tx("g_side")} className={BOX}>
          <option value="">{say("Long and short")}</option><option value="long">{tx("long")}</option><option value="short">{tx("short")}</option>
        </select>
        <select value={market} onChange={e => setMarket(e.target.value)} aria-label={tx("g_market")} className={BOX}>
          <option value="">{say("All markets")}</option>
          {[...new Set(all.map(t => t.market))].sort().map(m => <option key={m} value={m}>{m === "spot" || m === "futures" || m === "options" ? tx(m) : m === "margin" ? say("Margin") : m}</option>)}
        </select>
        {canCompare && (
          <label className="flex items-center gap-1.5 text-sm cursor-pointer"><input type="checkbox" checked={look.compare} onChange={e => setLook({ ...look, compare: e.target.checked })} className="h-4 w-4 accent-primary" />{say("Compare with the previous period")}
            {look.compare && before.data?.trades.length === 0 && <span className="text-xs text-muted-foreground">{say("(no trades then)")}</span>}</label>
        )}
        <button type="button" aria-pressed={table} onClick={() => setTable(!table)} className={cn(BOX, "ms-auto inline-flex items-center gap-1.5 hover:bg-muted", table && "border-primary text-primary")}><Table2 className="h-4 w-4" />{say("Table")}</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] items-start">
        <section className="rounded-xl border border-border bg-card p-4 min-w-0 space-y-4" aria-label={say("Chart")}>
          {kept.length === 0 ? (filtered ? <p className="py-24 text-center text-sm text-muted-foreground">{say("No trades match this filter in this time.")}</p>
            : <LatestTrades dates={range} onGo={d => onDates(around(range, d))}><p className="py-24 text-center text-sm text-muted-foreground">{tx("noTrades")}</p></LatestTrades>)
            : table ? <Table rows={rows} step={step} measures={chosen} />
            : lanes.map((lane, i) => {
              const grouped = lane.unit === "money" && split !== "none";
              const money = lane.unit === "money" || lane.unit === "avg";
              return (
                <div key={lane.unit}>
                  <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <h3 className={grouped || lane.list.length > 1 ? "font-semibold" : "sr-only"}>{grouped ? say(look.splitStyle === "bar" ? "Net P&L" : "Running total") : say(LANE[lane.unit])}</h3>
                    {grouped ? visible.map(g => <span key={g.key} className="inline-flex items-center gap-1.5 text-muted-foreground"><Swatch c={g.colour} style={look.splitStyle} />{groupName(g.key)}</span>)
                      : lane.list.map(m => <span key={m.id} className="inline-flex items-center gap-1.5 text-muted-foreground"><Swatch c={m.colour} style={look.shown[m.id]!} sign={twoTone(m, look.shown[m.id]!)} />{say(m.name)}</span>)}
                    {ghostOf?.unit === lane.unit && <span className="inline-flex items-center gap-1.5 text-muted-foreground"><span aria-hidden className="w-4 border-t-2 border-dashed border-muted-foreground" />{say("{name}, previous period", { name: say(ghostOf.name) })}</span>}
                  </div>
                  <div dir="ltr" className="cursor-pointer" style={{ height: i === 0 ? (lanes.length > 2 ? 280 : 340) : 130 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={rows} syncId="tb-chart" barGap={1} barCategoryGap="14%" stackOffset={grouped ? "sign" : "none"} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}
                        onClick={(e: { activeTooltipIndex?: number } | null) => { const p = rows[e?.activeTooltipIndex ?? -1]; if (p) setPicked(p.trades ? p.key : null); }}>
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="key" hide={i < lanes.length - 1} tickFormatter={(k: string) => tick(step, k)} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={32} />
                        <YAxis width={56} tickLine={false} axisLine={false} allowDecimals={lane.unit !== "count"} domain={lane.unit === "pct" ? [0, 1] : undefined} ticks={lane.unit === "pct" ? [0, 0.5, 1] : undefined}
                          tick={money ? <MoneyTick size={11} /> : { fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={lane.unit === "pct" ? (v: number) => pct(v) : lane.unit === "time" ? (v: number) => spanText(v) : undefined} />
                        <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.6} />
                        <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<Row>(tipFor)} />
                        {/* A chart of lines only starts at the very edge; an empty bar keeps every day right above the same day below. */}
                        {!(grouped ? look.splitStyle === "bar" : lane.list.some(m => look.shown[m.id] === "bar")) && <Bar dataKey={() => null} isAnimationActive={false} />}
                        {grouped
                          ? visible.map(g => (look.splitStyle === "bar"
                            ? <Bar key={g.key} dataKey={(r: Record<string, number>) => r[`bar:${g.key}`]} stackId="g" fill={colour(g.colour)} stroke="hsl(var(--card))" strokeWidth={1} maxBarSize={36} isAnimationActive={false} />
                            : <Line key={g.key} dataKey={(r: Record<string, number>) => r[`line:${g.key}`]} stroke={colour(g.colour)} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />))
                          : [
                            // Bars first, so lines are drawn over them.
                            ...lane.list.filter(m => look.shown[m.id] === "bar").map(m => (
                              <Bar key={m.id} dataKey={m.id} fill={colour(m.colour)} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                                {twoTone(m, "bar") && rows.map(r => <Cell key={r.key} fill={(r[m.id] ?? 0) >= 0 ? "var(--up-600)" : "var(--down-600)"} />)}
                              </Bar>
                            )),
                            ...lane.list.filter(m => look.shown[m.id] === "line").map(m => (
                              <Line key={m.id} dataKey={m.id} stroke={colour(m.colour)} strokeWidth={2} dot={rows.length <= 16 ? { r: 3 } : false} activeDot={{ r: 4 }} connectNulls isAnimationActive={false} />
                            )),
                          ]}
                        {ghostOf?.unit === lane.unit && <Line dataKey="ghost" stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={false} connectNulls isAnimationActive={false} />}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })}
        </section>

        <aside className="rounded-xl border border-border bg-card p-3 space-y-3 text-sm" aria-label={say("What the chart shows")}>
          {split !== "none" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="text-xs font-semibold text-muted-foreground">{say(SPLIT_NAMES[split])}</h3>
                <StyleSwitch value={look.splitStyle} name={say(SPLIT_NAMES[split])} onChange={splitStyle => setLook({ ...look, splitStyle })} />
              </div>
              {gs.map(g => {
                const id = `${split}:${g.key}`, on = !hidden.includes(id);
                return (
                  <label key={g.key} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 hover:bg-muted">
                    <input type="checkbox" checked={on} onChange={() => setHidden(on ? [...hidden, id] : hidden.filter(x => x !== id))} className="h-4 w-4 shrink-0 accent-primary" />
                    <Swatch c={g.colour} style={look.splitStyle} />
                    {split === "coin" && g.key !== OTHER && <CoinLogo symbol={g.key} size={16} className="" />}
                    <span className={cn("min-w-0 flex-1 truncate", !on && "text-muted-foreground")} title={`${groupName(g.key)} · ${tx("tradesN", { n: g.trades })}`}>{groupName(g.key)}</span>
                    <Money v={g.net} />
                  </label>
                );
              })}
            </div>
          )}
          <div className="space-y-0.5">
            <h3 className="px-1 text-xs font-semibold text-muted-foreground">{say("Show on the chart")}</h3>
            {MEASURES.map(m => {
              const style = look.shown[m.id], off = split !== "none" && m.unit === "money";
              return (
                <div key={m.id} {...(off ? {} : hover(() => measureTip(m)))} className={cn("flex items-center gap-2 rounded-md px-1 py-1", off ? "opacity-50" : "hover:bg-muted")}>
                  <label className={cn("flex min-w-0 flex-1 max-md:min-h-9 items-center gap-2", !off && "cursor-pointer")} title={off ? say("Set “Split by” to Nothing to see this one.") : undefined}>
                    <input type="checkbox" checked={!!style && !off} disabled={off} onChange={() => toggle(m)} className="h-4 w-4 shrink-0 accent-primary" />
                    <span className="min-w-0 flex-1 leading-4">{say(m.name)}</span>
                  </label>
                  {style && !off && <StyleSwitch value={style} name={say(m.name)} onChange={s => setLook({ ...look, shown: { ...look.shown, [m.id]: s } })} />}
                  <Value unit={m.unit} v={whole[m.id]} className="shrink-0 text-xs font-medium" />
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {choice ? <Picked point={choice} title={slotName(step, choice)} query={`from=${choice.from}&to=${choice.to}${side ? `&side=${side}` : ""}${market ? `&market=${encodeURIComponent(market)}` : ""}`} onClose={() => setPicked(null)} />
        : kept.length > 0 && !table && <p className="text-xs text-muted-foreground">{say("Click any point on the chart to see its trades.")}</p>}
    </div>
  );
}

function StyleSwitch({ value, name, onChange }: { value: Style; name: string; onChange: (s: Style) => void }) {
  return (
    <span className="seg shrink-0" role="group" aria-label={say("{name}: bars or a line", { name })}>
      {([["bar", BarChart3, "Bars"], ["line", LineIcon, "Line"]] as const).map(([s, Icon, label]) => (
        <button key={s} type="button" aria-pressed={value === s} aria-label={say(label)} title={say(label)} onClick={() => onChange(s)} className={cn("p-1 max-md:px-3", value === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-background")}><Icon className="h-3 w-3" /></button>
      ))}
    </span>
  );
}

type Row = Point & Record<string, number> & { ghost: number | null };

function Table({ rows, step, measures }: { rows: Point[]; step: ChartStep; measures: Measure[] }) {
  const [sort, setSort] = useState<Sort>({ key: "time", down: true });
  const head = (id: string, label: string) => <th key={id} className={cn("px-2 py-1.5 font-medium", id === "time" ? "text-start" : "text-end")} aria-sort={ariaSort(sort, id)}><SortButton id={id} label={label} sort={sort} onSort={setSort} /></th>;
  const shown = sorted(rows.filter(r => r.trades > 0).map((r, i) => ({ r, i })), x => (sort.key === "time" ? x.i : (x.r as unknown as Record<string, number | null>)[sort.key]), sort.down).map(x => x.r);
  return (
    <div className="max-h-[30rem] overflow-auto" tabIndex={0} role="region" aria-label={say("Table")}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-card text-xs text-muted-foreground"><tr>
          {head("time", say("Time"))}{measures.map(m => head(m.id, say(m.name)))}
        </tr></thead>
        <tbody>{shown.map(r => (
          <tr key={r.key} className="border-t border-border/50"><td className="px-2 py-1 whitespace-nowrap">{slotName(step, r)}</td>{measures.map(m => <td key={m.id} className="px-2 py-1 text-end"><Value unit={m.unit} v={r[m.id]} /></td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

const FEW = 12;
/** The trades behind the point that was clicked. */
function Picked({ point, title, query, onClose }: { point: Point; title: string; query: string; onClose: () => void }) {
  const tx = useBoardText();
  const rv = useReviewText();
  const v = measure(point.list);
  const list = [...point.list].sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, FEW);
  return (
    <section className="rounded-xl border border-primary/50 bg-card p-4 space-y-2" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="font-semibold">{title}</h3>
        <span className="text-sm text-muted-foreground">{tx("tradesN", { n: point.trades })} · {tx("winRate")} <Ltr>{pct(v.winRate)}</Ltr> · {tx("result")} <Money v={v.net} className="font-semibold" /></span>
        <Link href={`/trades?${query}`} className="ms-auto text-sm text-primary hover:underline">{say("See these days in Trades")}</Link>
        <button type="button" aria-label={say("Close")} onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
      </div>
      <ul className="grid gap-x-6 text-sm md:grid-cols-2">
        {list.map(t => (
          <li key={t.id} className="border-t border-border/60">
            <Link href={`/trade/${t.id}`} className="flex items-center gap-2 rounded px-1 py-1.5 hover:bg-muted">
              <CoinLogo symbol={t.symbol} size={16} className="" /><Ltr className="font-medium">{t.symbol}</Ltr>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{when(t.at, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · {t.side === "long" ? tx("long") : tx("short")}{namedHabit(t) && ` · ${rv(namedHabit(t) as ReviewKey)}`}</span>{t.liquidated && <Liquidated />}
              <Money v={t.net} className="font-semibold" />
            </Link>
          </li>
        ))}
      </ul>
      {point.trades > FEW && <p className="text-xs text-muted-foreground">{say("The {n} biggest wins and losses are shown.", { n: FEW })}</p>}
    </section>
  );
}
