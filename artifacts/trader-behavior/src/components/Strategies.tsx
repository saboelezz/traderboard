import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowUpRight, ChevronDown, Layers, SlidersHorizontal, X } from "lucide-react";
import { LatestTrades } from "@/components/LatestTrades";
import { around, type DateRange } from "@/lib/dates";
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount, GAIN, MoneyTick, OUT } from "@/components/Amount";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { coinPage } from "@/lib/coins";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { Label as Explain } from "@/components/Info";
import { SourceScope, Sourced, TopTrade } from "@/components/Sourced";
import { netBy, StepBars, stepsFor, type Steps } from "@/components/Steps";
import { SplitTip, TipBox, TradesTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { amt, amtShort, displayCurrency, longAmounts, tinted, withMinus } from "@/lib/currency";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { say, shortYear, spanText, when, percent } from "@/lib/say";
import type { MeasureKey, SourceSpec } from "@/lib/source";
import { useStrategyText } from "@/lib/strategy-text";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * The Strategies page: which coins, tags, markets and times make or lose the customer money.
 * One row of choices, the result over time, one table, and the chosen group's report at the side. Every figure
 * counts the same finished trades as the rest of the site. Data: GET /api/tba/strategy-trades.
 */
export interface Trade {
  id: number; day: string; hour: number; weekday: number; symbol: string; market: "spot" | "derivatives";
  exchange: string; side: "long" | "short"; gross: number; fees: number; net: number; holdMin: number | null; volume: number; tags: string[];
}
type By = "coin" | "tag" | "market" | "exchange" | "side" | "weekday" | "hour" | "hold";
type Sort = "net" | "trades" | "win" | "pf" | "exp" | "fees" | "used" | "rate";
const BYS: By[] = ["coin", "tag", "market", "exchange", "side", "weekday", "hour", "hold"], SORTS: Sort[] = ["net", "trades", "win", "pf", "exp", "fees", "used", "rate"];
const HOLDS = ["h_5m", "h_1h", "h_4h", "h_1d", "h_more", "h_unknown"];
const pad = (n: number) => String(n).padStart(2, "0");
const money = (n: number) => amt(Math.abs(n));
const full$ = (n: number) => tinted(n);
const acct = (n: number) => tinted(n);
const tone = (n: number) => (n > 0 ? "text-emerald-600 dark:text-emerald-400" : n < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground");
const Num = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;

const rateTone = (r: number | null) => (r == null || r === 0 ? "" : r > 0 ? GAIN : OUT);
const rateText = (r: number | null) => (r == null ? "-" : withMinus(r, percent(Math.abs(r * 100).toFixed(2))));

/** All the figures of one group of trades. */
interface Stats {
  /** Grouped by coin, so its logo can be shown. */
  coin?: boolean;
  key: string; label: string; trades: Trade[]; n: number; wins: number; gross: number; fees: number; net: number;
  gains: number; losses: number; winSum: number; lossSum: number; largestWin: number; largestLoss: number;
  longs: number; volume: number; avgHold: number | null; winRate: number; pf: number; exp: number;
  /** Net result for each unit of money put to work. */
  rate: number | null;
}
function statsOf(key: string, label: string, trades: Trade[]): Stats {
  let wins = 0, gross = 0, fees = 0, net = 0, gains = 0, losses = 0, winSum = 0, lossSum = 0, largestWin = 0, largestLoss = 0, longs = 0, volume = 0, holdSum = 0, holdN = 0;
  for (const t of trades) {
    gross += t.gross; fees += t.fees; net += t.net; volume += t.volume;
    if (t.gross > 0) gains += t.gross; else losses += t.gross;
    if (t.net > 0) { wins++; winSum += t.net; largestWin = Math.max(largestWin, t.net); } else { lossSum += t.net; largestLoss = Math.min(largestLoss, t.net); }
    if (t.side === "long") longs++;
    if (t.holdMin != null) { holdSum += t.holdMin; holdN++; }
  }
  const n = trades.length;
  return {
    key, label, trades, n, wins, gross, fees, net, gains, losses, winSum, lossSum, largestWin, largestLoss, longs, volume,
    avgHold: holdN ? holdSum / holdN : null, winRate: n ? wins / n : 0,
    // Before fees, as on the P&L statement.
    pf: losses < 0 ? gains / -losses : gains > 0 ? Infinity : 0, exp: n ? net / n : 0, rate: volume > 0 ? net / volume : null,
  };
}
/** One of a group's figures, which opens the trades of that group. */
const Of = ({ s, m, name, tip, children }: { s: Stats; m: MeasureKey; name: string; tip?: (spec: SourceSpec) => ReactNode; children: ReactNode }) => (s.n && !(m === "factor" && s.pf === Infinity) ? <Sourced m={m} name={name} tip={tip} about={s.label} where={{ ids: s.trades.map(t => t.id) }}>{children}</Sourced> : <>{children}</>);
const pfText = (s: Stats) => (s.pf === Infinity ? "∞" : s.n ? s.pf.toFixed(2) : "-");

function useNames() {
  const { lang } = useI18n();
  return useMemo(() => {
    const loc = `${lang}-u-nu-latn`;
    const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(loc, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + i))));
    const day = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    return { weekday: wd, day: (d: string) => shortYear(day.format(new Date(d + "T12:00:00Z"))) };
  }, [lang]);
}

export function StrategiesView({ from, to, q, set, onDates }: { from: string; to: string; q: URLSearchParams; set: (changes: Record<string, string | null>) => void; onDates: (r: DateRange) => void }) {
  const { lang } = useI18n(), tx = useStrategyText(), names = useNames();
  const one = <T extends string>(k: string, of: readonly T[], or: T): T => (of.includes(q.get(k) as T) ? (q.get(k) as T) : or);
  const by = one("by", BYS, "coin"), sort = one("sort", SORTS, "net"), market = one("market", ["spot", "derivatives", "all"], "all"), side = one("side", ["long", "short", "all"], "all");
  const ex = q.get("ex") ?? "all", min = Math.max(1, Number(q.get("min")) || 1), sel = q.get("sel");
  const { data, isLoading, isError, refetch } = useQuery<{ trades: Trade[] }>({
    queryKey: ["strategy-trades", from, to], queryFn: () => getJson(`/api/tba/strategy-trades?from=${from}&to=${to}`), staleTime: 60_000,
  });
  // The server sends trades already in the site-wide display currency (top bar).
  const all = data?.trades ?? [], exchanges = [...new Set(all.map(t => t.exchange))].sort();
  const trades = useMemo(() => all.filter(t => (market === "all" || t.market === market) && (side === "all" || t.side === side) && (ex === "all" || t.exchange === ex)), [data, market, side, ex]); // eslint-disable-line react-hooks/exhaustive-deps

  const keyLabel = (t: Trade): [string, string][] => {
    switch (by) {
      case "coin": return [[t.symbol, t.symbol]];
      case "tag": return t.tags.length ? t.tags.map(g => [g, g]) : [["__none", tx("noTag")]];
      case "market": return [[t.market, tx(t.market)]];
      case "exchange": return [[t.exchange, t.exchange]];
      case "side": return [[t.side, tx(t.side)]];
      case "weekday": return [[String(t.weekday), names.weekday[t.weekday]]];
      case "hour": return [[pad(t.hour), `${pad(t.hour)}:00–${pad((t.hour + 1) % 24)}:00`]];
      case "hold": {
        const m = t.holdMin, k = m == null ? "h_unknown" : m < 5 ? "h_5m" : m < 60 ? "h_1h" : m < 240 ? "h_4h" : m < 1440 ? "h_1d" : "h_more";
        return [[k, tx(k as "h_5m")]];
      }
    }
  };
  const groups = useMemo(() => {
    const map = new Map<string, { label: string; trades: Trade[] }>();
    for (const t of trades) for (const [k, l] of keyLabel(t)) {
      if (!map.has(k)) map.set(k, { label: l, trades: [] });
      map.get(k)!.trades.push(t);
    }
    const natural = by === "weekday" || by === "hour" || by === "hold";
    const val = (s: Stats) => ({ net: s.net, trades: s.n, win: s.winRate, pf: s.pf === Infinity ? 1e9 : s.pf, exp: s.exp, fees: s.fees, used: s.volume, rate: s.rate ?? -Infinity })[sort];
    return [...map].map(([k, g]) => ({ ...statsOf(k, g.label, g.trades), coin: by === "coin" })).filter(s => s.n >= min).sort((a, b) => (natural && q.get("sort") == null
      ? (by === "hold" ? HOLDS.indexOf(a.key) - HOLDS.indexOf(b.key) : Number(a.key) - Number(b.key)) : val(b) - val(a)));
  }, [trades, by, sort, min, names, tx]); // eslint-disable-line react-hooks/exhaustive-deps
  const [moreFilters, setMoreFilters] = useState(false);
  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (isError) return (
    <div className="space-y-2 rounded-xl border border-border p-4 text-sm"><p>{tx("failed")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button></div>
  );
  if (!all.length) return (
    <LatestTrades dates={{ from, to }} onGo={d => onDates(around({ from, to }, d))}>
      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-8 text-center">
        <Layers className="h-8 w-8 text-muted-foreground/40" />
        <p className="text-sm">{tx("noTrades")}</p>
        <Link href="/import" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">{tx("importLink")}<ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" /></Link>
      </div>
    </LatestTrades>
  );
  const total = statsOf("__all", tx("totals"), trades), chosen = groups.find(g => g.key === sel) ?? null, steps = stepsFor(trades.map(t => t.day), from, to, lang);
  const pick = (k: string) => set({ sel: k === sel ? null : k });
  const won = groups.filter(g => g.net > 0).sort((a, b) => b.net - a.net)[0], lost = groups.filter(g => g.net < 0).sort((a, b) => a.net - b.net)[0];
  const chip = (g: Stats, words: string) => (
    <button type="button" onClick={() => pick(g.key)} aria-pressed={sel === g.key} {...groupTip(g)} className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs hover:bg-muted/50">
      <span className="text-muted-foreground">{words}</span>{g.coin && <CoinLogo symbol={g.key} size={14} />}<b className="truncate font-semibold">{g.label}</b><Amount v={g.net} className="font-semibold" />
    </button>
  );
  const select = "h-8 rounded-md border border-input bg-background px-1.5 text-xs text-foreground";
  const hide = !moreFilters && "max-md:hidden", filtersOn = market !== "all" || side !== "all" || ex !== "all" || min > 1;
  return (
    <SourceScope from={from} to={to}><div className="space-y-3">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2 rounded-xl border border-border bg-card px-4 py-2.5">
        <Field label={tx("groupBy")}>
          <div className="flex flex-wrap gap-1">{BYS.map(b => (
            <button key={b} type="button" onClick={() => set({ by: b, sel: null, sort: null })} aria-pressed={by === b}
              className={cn("rounded-full border px-2.5 py-1 text-xs font-medium transition-colors", by === b ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary/50 hover:bg-primary/12 hover:text-primary")}>{tx(`g_${b}` as "g_coin")}</button>
          ))}</div>
        </Field>
        <Button variant={moreFilters ? "secondary" : "outline"} size="sm" className="h-8 gap-1.5 md:hidden" aria-expanded={moreFilters} onClick={() => setMoreFilters(!moreFilters)}><SlidersHorizontal className="h-3.5 w-3.5" />{say("More")}<ChevronDown aria-hidden className={cn("h-3 w-3", moreFilters && "rotate-180")} /></Button>
        <div className={cn("contents", hide)}>
        <Field label={tx("market")}><Seg label={tx("market")} value={market} onChange={v => set({ market: v === "all" ? null : v, sel: null })} options={[["all", tx("all")], ["spot", tx("spot")], ["derivatives", tx("derivatives")]]} /></Field>
        <Field label={tx("side")}><Seg label={tx("side")} value={side} onChange={v => set({ side: v === "all" ? null : v, sel: null })} options={[["all", tx("all")], ["long", tx("long")], ["short", tx("short")]]} /></Field>
        {exchanges.length > 1 && <Field label={tx("exchange")}>
          <select aria-label={tx("exchange")} value={ex} onChange={e => set({ ex: e.target.value === "all" ? null : e.target.value, sel: null })} className={cn(select, "capitalize")}>
            <option value="all">{tx("all")}</option>{exchanges.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </Field>}
        <Field label={say("Show groups with")}>
          <select aria-label={say("Show groups with")} value={min} onChange={e => set({ min: e.target.value === "1" ? null : e.target.value, sel: null })} className={select}>
            {[...new Set([1, 3, 5, 10, 20, min])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n === 1 ? say("Any number of trades") : tx("minTrades", { n })}</option>)}
          </select>
        </Field>
        </div>
        {filtersOn && <button type="button" onClick={() => set({ market: null, side: null, ex: null, min: null, sel: null })} className="inline-flex h-8 items-center gap-1 text-xs text-primary hover:underline"><X className="h-3 w-3" />{tx("clear")}</button>}
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-3">
          <div className={cn("grid gap-1.5", longAmounts() ? "grid-cols-12 [&>:nth-child(-n+3)]:col-span-4 [&>:nth-child(n+4)]:col-span-3" : "grid-cols-4 lg:grid-cols-7")}>
            {([
              ["net", tx("net"), <Num className={cn("font-bold", tone(total.net))}>{full$(total.net)}</Num>],
              ["gross", tx("gross"), <Num className={tone(total.gross)}>{full$(total.gross)}</Num>],
              ["fees", tx("fees"), <Num className={OUT}>{acct(-total.fees)}</Num>],
              ["trades", tx("trades"), <Num>{total.n}</Num>],
              ["winRate", tx("winRate"), <Num>{percent(Math.round(total.winRate * 100))}</Num>],
              ["factor", tx("pf"), <Num>{pfText(total)}</Num>],
            ] as [MeasureKey, string, ReactNode][]).map(([m, l, v]) => (
              <div key={l} className="min-w-0 rounded-lg border border-border bg-card px-2.5 py-1.5"><div className="text-[10px] text-muted-foreground">{l}</div><div className="text-sm max-md:text-[13px] max-md:[overflow-wrap:anywhere] md:truncate"><Of s={total} m={m} name={l}>{v}</Of></div></div>
            ))}
            <div className="min-w-0 rounded-lg border border-border bg-card px-2.5 py-1.5" {...rateTip(total)}><div className="text-[10px] text-muted-foreground">{say("On money used")}</div><div className="truncate text-sm"><Num className={rateTone(total.rate)}>{rateText(total.rate)}</Num></div></div>
          </div>
          {by === "tag" && (groups.every(g => g.key === "__none")
            ? <p className="rounded-lg bg-muted px-3 py-2 text-xs">{say("None of these trades has a strategy tag yet. Open a trade and add one, and this page will show which strategy makes your assets grow.")}</p>
            : <p className="text-[11px] text-muted-foreground">{tx("multiTag")}</p>)}
          {groups.length === 0 ? <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{tx("noMatch")}</p> : <>
            {groups.length > 1 && (won || lost) && <div className="flex flex-wrap gap-2">{won && chip(won, say("Earned most"))}{lost && chip(lost, say("Toughest"))}</div>}
            <Growth groups={groups} all={trades} steps={steps} />
            <GroupTable groups={groups} steps={steps} sel={sel} sort={sort} onSort={s => set({ sort: s })} onPick={pick} />
          </>}
          <p className="text-[10px] text-muted-foreground">{tx("note")}{displayCurrency() !== "USD" && <> {tx("fxNote")}</>} {say("Money used is the size of the trades when they opened. The same money is counted again each time you use it, and for futures it is the position size.")}</p>
        </div>
        {groups.length > 0 && <aside className="min-w-0 xl:sticky xl:top-14"><Details s={chosen ?? total} chosen={!!chosen} onClose={() => set({ sel: null })} names={names} page={chosen && by === "coin" ? coinPage(coinOf(chosen.key), from, to) : undefined} allLink={chosen && by === "coin" ? `/trades?symbol=${encodeURIComponent(chosen.key)}&from=${from}&to=${to}` : undefined} /></aside>}
      </div>
    </div></SourceScope>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => <div className="space-y-1"><div className="text-[10px] text-muted-foreground">{label}</div>{children}</div>;
const Seg = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) => (
  <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => (
    <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} className={cn("px-2.5 py-1 text-xs font-medium", value !== v && "text-muted-foreground")}>{l}</button>
  ))}</div>
);

/** A small line of the running result, trade by trade. */
function Spark({ trades, className }: { trades: Trade[]; className?: string }) {
  if (trades.length < 2) return null;
  let run = 0;
  const pts = trades.map(t => (run += t.net));
  const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), span = hi - lo || 1;
  const W = 100, H = 28;
  const xy = pts.map((v, i) => `${(i / (pts.length - 1)) * W},${H - ((v - lo) / span) * H}`).join(" ");
  const zero = H - ((0 - lo) / span) * H;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn("w-full h-7", className)} aria-hidden="true">
      <line x1="0" x2={W} y1={zero} y2={zero} className="stroke-border" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="2 2" />
      <polyline points={xy} fill="none" strokeWidth="1.5" vectorEffect="non-scaling-stroke"
        className={pts[pts.length - 1] >= 0 ? "stroke-emerald-500" : "stroke-red-500"} />
      {Array.from({ length: Math.min(pts.length, 100) }, (_, i, n = Math.min(pts.length, 100), at = Math.round((i / (n - 1)) * (pts.length - 1))) => (
        <rect key={i} x={((i - 0.5) / (n - 1)) * W} width={W / (n - 1)} y="0" height={H} fill="transparent" {...hover(() => (
          <TipBox title={trades[at].symbol} sub={when(trades[at].day + "T12:00:00", { dateStyle: "medium" })} lines={[{ name: say("This trade"), value: <Amount v={trades[at].net} /> }, { name: say("Total so far"), value: <Amount v={pts[at]} />, strong: true }]} />
        ))} />
      ))}
    </svg>
  );
}

/** A group's figures and what is inside it. Its trades are in time order. */
const groupTip = (g: Stats) => hover(() => <TradesTip title={g.label} from={g.trades[0].day} to={g.trades[g.trades.length - 1].day} where={{ ids: g.trades.map(t => t.id) }} skip={g.coin ? ["coin"] : undefined} hint={say("Click to look closer")} />);

/** How the result against the money used is worked out. */
const rateTip = (s: Stats) => hover(() => (
  <TipBox title={say("On the money used")} lines={[{ name: say("Result after fees"), value: <Amount v={s.net} /> }, { name: say("Money used"), value: <Num>{money(s.volume)}</Num> }, { name: say("Result out of that"), value: <Num className={rateTone(s.rate)}>{rateText(s.rate)}</Num>, strong: true }]} />
));

// ── the result over time ────────────────────────────────────────────────────
const LINES = 5;
function Growth({ groups, all, steps }: { groups: Stats[]; all: Trade[]; steps: Steps }) {
  // The groups that moved the most get their own colour; the rest are added together.
  const big = [...groups].sort((a, b) => Math.abs(b.net) - Math.abs(a.net)), shown = big.length > LINES ? big.slice(0, LINES - 1) : big, rest = big.slice(shown.length);
  const series = [...shown.map(g => ({ key: g.key, label: g.label, v: netBy(g.trades, steps) })),
    ...(rest.length ? [{ key: "__rest", label: say("Others ({n})", { n: rest.length }), v: netBy(rest.flatMap(g => g.trades), steps) }] : [])];
  let run = 0;
  const total = netBy(all, steps).map(v => (run += v));
  const rows = steps.keys.map((k, i) => ({ k, total: total[i], ...Object.fromEntries(series.map((s, j) => ["s" + j, s.v[i]])) }));
  const color = (j: number) => `var(--series-${j + 1})`;
  return (
    <section className="space-y-2 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold">{say("What earned, and where to improve, over time")}</h3>
      <p className="text-xs text-muted-foreground">{steps.by === "day" ? say("Bars: what each group added or took away each day. Line: the running total.") : steps.by === "week" ? say("Bars: what each group added or took away each week. Line: the running total.") : say("Bars: what each group added or took away each month. Line: the running total.")}</p>
      <div dir="ltr" className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} stackOffset="sign" margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="k" tickFormatter={steps.name} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={18} />
            <YAxis width={52} tick={<MoneyTick size={11} />} tickLine={false} axisLine={false} />
            <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<{ k: string; total: number; [s: string]: number | string }>(r => (
              <TipBox title={steps.name(r.k)} lines={[
                ...series.map((s, j) => !!r["s" + j] && { name: s.label, value: <Amount v={Number(r["s" + j])} />, mark: <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color(j) }} /> }),
                { name: say("Cumulative P&L"), value: <Amount v={r.total} />, strong: true }]} />
            ))} />
            <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
            {series.map((s, j) => <Bar key={s.key} dataKey={"s" + j} stackId="a" fill={color(j)} stroke="hsl(var(--card))" strokeWidth={1} maxBarSize={36} isAnimationActive={false} />)}
            <Line dataKey="total" stroke="hsl(var(--foreground))" strokeWidth={2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((s, j) => <span key={s.key} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: color(j) }} />{s.label}</span>)}
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 bg-foreground" />{say("Total")}</span>
      </div>
    </section>
  );
}

// ── every group ─────────────────────────────────────────────────────────────
function GroupTable({ groups, steps, sel, sort, onSort, onPick }: { groups: Stats[]; steps: Steps; sel: string | null; sort: Sort; onSort: (s: Sort) => void; onPick: (k: string) => void }) {
  const tx = useStrategyText(), [all, setAll] = useState(false), few = 25;
  const th = (s: Sort, label: string, cls = "") => (
    <th className={cn("px-2 py-2 text-end font-medium", cls)} aria-sort={sort === s ? "descending" : undefined}><button type="button" onClick={() => onSort(s)} className="hover:text-foreground">{label}{sort === s ? " ↓" : ""}</button></th>
  );
  const td = "px-2 py-1.5 text-end";
  return (
    <div className="@container overflow-x-auto rounded-xl border border-border bg-card">
      <table ref={cards} className="cards w-full text-xs">
        <thead className="border-b border-border bg-muted/30 text-muted-foreground"><tr>
          <th className="px-2 py-2 text-start font-medium">{tx("group")}</th>
          <th className="hidden w-28 px-2 py-2 text-start font-medium @xl:table-cell">{steps.by === "day" ? say("Day by day") : steps.by === "week" ? say("Week by week") : say("Month by month")}</th>
          {th("trades", tx("trades"))}{th("win", tx("winRate"))}{th("net", tx("net"))}{th("fees", tx("fees"), "hidden @lg:table-cell")}{th("pf", tx("pf"), "hidden @md:table-cell")}
          {th("exp", tx("exp"), "hidden @2xl:table-cell")}{th("used", say("Money used"), "hidden @3xl:table-cell")}{th("rate", say("On money used"), "hidden @3xl:table-cell")}
        </tr></thead>
        <tbody>{(all ? groups : groups.slice(0, few)).map(g => (
          <tr key={g.key} tabIndex={0} onClick={() => onPick(g.key)} onKeyDown={e => { if (e.key === "Enter") onPick(g.key); }} aria-selected={sel === g.key} {...groupTip(g)}
            className={cn("cursor-pointer border-b border-border/50 last:border-0 hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none", sel === g.key && "bg-primary/10")}>
            <td className="max-w-[11rem] truncate px-2 py-1.5 font-semibold">{g.coin && <CoinLogo symbol={g.key} size={18} className="me-2" />}{g.label}</td>
            <td className="hidden px-2 py-1.5 @xl:table-cell"><StepBars values={netBy(g.trades, steps)} steps={steps} name={tx("net")} /></td>
            <td className={td}><Of s={g} m="trades" name={tx("trades")}><Num>{g.n}</Num></Of></td>
            <td className={td}><Of s={g} m="winRate" name={tx("winRate")}><Num className={g.winRate >= 0.5 ? GAIN : "text-muted-foreground"}>{percent(Math.round(g.winRate * 100))}</Num></Of></td>
            <td className={cn(td, "card-net font-semibold")}><Of s={g} m="net" name={tx("net")}><Num className={tone(g.net)}>{full$(g.net)}</Num></Of></td>
            <td className={cn(td, "hidden @lg:table-cell")}><Of s={g} m="fees" name={tx("fees")}><Num className={OUT}>{acct(-g.fees)}</Num></Of></td>
            <td className={cn(td, "hidden @md:table-cell")}><Of s={g} m="factor" name={tx("pf")}><Num>{pfText(g)}</Num></Of></td>
            <td className={cn(td, "hidden @2xl:table-cell")}><Of s={g} m="avg" name={tx("exp")}><Num className={tone(g.exp)}>{full$(g.exp)}</Num></Of></td>
            <td className={cn(td, "hidden @3xl:table-cell")} {...rateTip(g)}><Num>{amtShort(g.volume)}</Num></td>
            <td className={cn(td, "hidden @3xl:table-cell")} {...rateTip(g)}><Num className={rateTone(g.rate)}>{rateText(g.rate)}</Num></td>
          </tr>
        ))}</tbody>
      </table>
      {groups.length > few && <button type="button" onClick={() => setAll(!all)} className="px-2 py-2 text-xs font-semibold text-primary hover:underline">{all ? say("Show fewer") : say("Show all {n}", { n: groups.length })}</button>}
    </div>
  );
}

function Details({ s, chosen, onClose, names, page, allLink }: { s: Stats; chosen: boolean; onClose: () => void; names: ReturnType<typeof useNames>; page?: string; allLink?: string }) {
  const tx = useStrategyText();
  const line = (m: MeasureKey, label: string, v: number, o: { bold?: boolean; rule?: "single" | "double"; cls?: string } = {}) => (
    <div className={cn("flex items-baseline justify-between gap-3 py-0.5", o.rule === "single" && "border-t border-border mt-0.5 pt-1", o.rule === "double" && "border-t-[3px] border-double border-border mt-1 pt-1")}>
      <span className={cn("text-xs", o.bold ? "font-semibold" : "text-muted-foreground")}>{label}</span>
      <Of s={s} m={m} name={label}><Num className={cn("text-xs", o.bold && "font-bold text-sm", o.cls ?? tone(v))}>{acct(v)}</Num></Of>
    </div>
  );
  const kpi = (label: ReactNode, value: ReactNode) => (
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2">
      <span className="min-w-0 text-[10px] text-muted-foreground">{label}</span>
      <span className="ms-auto shrink-0 text-[11px] font-medium">{value}</span>
    </div>
  );
  const losses = s.n - s.wins;
  const recent = [...s.trades].slice(-8).reverse();
  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">{tx("details")}</div>
          <div className="text-base font-bold truncate">{s.coin && <CoinLogo symbol={s.key} size={22} className="me-2" />}{page ? <Link href={page} className="hover:text-primary hover:underline">{s.label}</Link> : s.label}</div>
          <div className="text-[11px] text-muted-foreground">{chosen ? (allLink ? <Link href={allLink} className="text-primary hover:underline">{say("See all trades: {n}", { n: s.n })}</Link> : tx("tradesN", { n: s.n })) : tx("pickRow")}</div>
        </div>
        {chosen && <button onClick={onClose} aria-label={tx("showingAll")} className="p-1 rounded hover:bg-muted text-muted-foreground"><X className="h-4 w-4" /></button>}
      </div>
      <div>
        <Of s={s} m="net" name={tx("net")}><Num className={cn("text-2xl font-bold", tone(s.net))}>{full$(s.net)}</Num></Of>
        <div className="text-[10px] text-muted-foreground mt-1">{tx("curve")}</div>
        <Spark trades={s.trades} className="h-10" />
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wide text-primary mb-0.5">{tx("stmt")}</div>
        {line("won", tx("grossGains"), s.gains)}
        {line("lost", tx("grossLosses"), s.losses)}
        {line("gross", tx("tradingResult"), s.gross, { rule: "single" })}
        {line("fees", tx("feesComm"), -s.fees, { cls: "text-red-600 dark:text-red-400" })}
        {line("net", tx("netPnl"), s.net, { bold: true, rule: "double", cls: tone(s.net) })}
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wide text-primary mb-0.5">{tx("kpis")}</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {kpi(tx("winsLosses"), <Of s={s} m="trades" name={tx("winsLosses")}><Num>{s.wins} / {losses}</Num></Of>)}
          {kpi(<Explain wrap term="winRate">{tx("winRate")}</Explain>, <Of s={s} m="winRate" name={tx("winRate")}><Num>{percent(Math.round(s.winRate * 100))}</Num></Of>)}
          {kpi(<Explain wrap term="profitFactor">{tx("pf")}</Explain>, <Of s={s} m="factor" name={tx("pf")}><Num>{pfText(s)}</Num></Of>)}
          {kpi(<Explain wrap term="expectancy">{tx("exp")}</Explain>, <Of s={s} m="avg" name={tx("exp")}><Num className={tone(s.exp)}>{full$(s.exp)}</Num></Of>)}
          {kpi(<Explain wrap term="avgWinLoss">{tx("avgWin")}</Explain>, s.wins ? <Of s={s} m="avgWinNet" name={tx("avgWin")}><Num className={tone(1)}>{full$(s.winSum / s.wins)}</Num></Of> : <Num>-</Num>)}
          {kpi(<Explain wrap term="avgWinLoss">{tx("avgLoss")}</Explain>, losses ? <Of s={s} m="avgLossNet" name={tx("avgLoss")}><Num className={tone(-1)}>{full$(s.lossSum / losses)}</Num></Of> : <Num>-</Num>)}
          {kpi(tx("largestWin"), <TopTrade way="best" where={{ ids: s.trades.map(t => t.id) }}><Num className={tone(s.largestWin)}>{full$(s.largestWin)}</Num></TopTrade>)}
          {kpi(tx("largestLoss"), <TopTrade way="worst" where={{ ids: s.trades.map(t => t.id) }}><Num className={tone(s.largestLoss)}>{full$(s.largestLoss)}</Num></TopTrade>)}
          {kpi(<Explain wrap term="longShort">{tx("longShort")}</Explain>, <Of s={s} m="trades" name={tx("longShort")} tip={spec => <SplitTip spec={spec} by="side" />}><Num>{s.longs} / {s.n - s.longs}</Num></Of>)}
          {kpi(tx("avgHold"), <Of s={s} m="trades" name={tx("avgHold")} tip={spec => <SplitTip spec={spec} by="held" />}><bdi>{s.avgHold == null ? "-" : spanText(s.avgHold)}</bdi></Of>)}
          {kpi(say("On money used"), <Num className={rateTone(s.rate)}>{rateText(s.rate)}</Num>)}
          {kpi(<Explain wrap term="volume">{tx("volume")}</Explain>, <Of s={s} m="trades" name={tx("volume")} tip={() => (
            <TipBox title={tx("volume")} hint={say("Click to look closer")} lines={[{ name: say("All trades together"), value: <Num>{money(s.volume)}</Num> }, { name: say("Trades"), value: <Num>{s.n}</Num> }, { name: say("Average size"), value: <Num>{money(s.volume / s.n)}</Num>, strong: true }]} />
          )}><Num>{money(s.volume)}</Num></Of>)}
        </div>
      </div>
      {recent.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-primary mb-0.5">{tx("recent")}</div>
          <div className="divide-y divide-border/50">
            {recent.map(t => (
              <Link key={t.id} href={`/trade/${t.id}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-1 text-[11px] hover:bg-muted/40 rounded px-1">
                <span className="truncate"><CoinLogo symbol={t.symbol} size={16} className="me-1.5" /><span className="font-medium">{t.symbol}</span> <span className="text-muted-foreground">· {tx(t.side)} · <bdi>{names.day(t.day)}</bdi></span></span>
                <Num className={cn("font-semibold", tone(t.net))}>{full$(t.net)}</Num>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
