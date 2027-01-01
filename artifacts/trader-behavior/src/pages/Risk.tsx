import { useMemo, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, ChevronDown, CircleCheck, CircleDashed, CircleDot, Gauge, Layers, Repeat, Scale, ShieldAlert, ShieldCheck, TrendingDown } from "lucide-react";
import { Amount, MoneyTick } from "@/components/Amount";
import { coinOf } from "@/components/CoinLogo";
import DateChooser from "@/components/DateChooser";
import { Fill } from "@/components/Fill";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { Label as Explain } from "@/components/Info";
import { PageHead, Panel, ShareBar, TD, TH, Tile } from "@/components/Panel";
import { ariaSort, SortButton, useSort } from "@/components/SortHead";
import { Sourced, TopTrade } from "@/components/Sourced";
import { TipBox, TradesTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { amt, LEAST, scaleAmt } from "@/lib/currency";
import { LatestTrades } from "@/components/LatestTrades";
import { around, datesQuery } from "@/lib/dates";
import { getJson } from "@/lib/get-json";
import type { Term } from "@/lib/glossary";
import { useI18n } from "@/lib/i18n";
import { dayShape, type Bin } from "@/lib/risk-parts";
import { useRiskTemplate, useRiskText, type RiskKey } from "@/lib/risk-text";
import { say, when, percent } from "@/lib/say";
import { sorted } from "@/lib/sort";
import type { SourceTrade, Where } from "@/lib/source";
import { useDates } from "@/lib/use-dates";
import { cards, isPhone } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * Risk: "How bad can it get, and am I taking more risk than I think?" First a short check-up, then what is behind it.
 * Numbers: GET /api/risk-view; the expert ratios, folded at the end: GET /api/tba/risk (api-python/traderboard/risk.py).
 */

type Band = "1" | "2-3" | "4-5" | "6-10" | "11+" | "unknown";
type Size = "small" | "usual" | "large" | "double";
/** The trades of a band, as `band` in risk.py. */
const LEVERAGE: Record<Band, Where> = {
  "1": { market: "spot" }, "2-3": { leverage: [1, 3] }, "4-5": { leverage: [3, 5] }, "6-10": { leverage: [5, 10] }, "11+": { leverage: [10, Infinity] }, unknown: { market: "derivatives", leverage: [-Infinity, 1] },
};
/** Above the first and up to the second times the usual size, as `SIZES` in risk.py. */
const SIZES: Record<Size, [number, number]> = { small: [-Infinity, 0.5], usual: [0.5, 1.5], large: [1.5, 2], double: [2, Infinity] };
interface Row<K> { band: K; trades: number; net: number; winRate: number | null; avgNet: number }
interface Check { id: "balance" | "size" | "one" | "liquidations" | "leverage" | "streak" | "fall"; ok: boolean | null; value: number | null; limit: number | null }
interface View {
  finished: number; net: number; checks: Check[];
  deepestFall: { amount: number; peakDay: string; lowDay: string; recoveredDay: string | null; days: number } | null;
  nowBelowBest: number;
  longestLosingStreak: { trades: number; net: number; fromDay: string; toDay: string } | null;
  currentLosingStreak: number; usualStreak: number | null;
  avgWin: number | null; avgLoss: number | null; winRate: number | null; breakEvenWinRate: number | null;
  worstTrade: { day: string; net: number } | null;
  worstDay: { day: string; net: number } | null;
  size: { usual: number; biggest: { trades: number; avgTimes: number; net: number; winRate: number | null }; rest: { trades: number; net: number; winRate: number | null } } | null;
  sizes: Row<Size>[]; leverage: Row<Band>[];
  belowBest: { day: string; below: number; net: number }[];
  /** Losses as a share of the money there was the day before; null when that is not known. */
  shares: { fall: number | null; worstTrade: number | null; usualLoss: number | null };
  open: { trades: number; worth: number; biggest: { symbol: string; share: number }; times: number | null } | null;
}
/** Counted per day with a closed trade; no `ratios` with fewer than `neededDays` of them. A ratio nothing can be divided by is null. */
interface Expert {
  days: number; neededDays: number;
  ratios: { sharpeRatio: number | null; sortinoRatio: number | null; dailySharpe: number | null; var95: number; cvar95: number; stdDev: number } | null;
}

/** Fewer than this, and sizes are not compared (the server's SIZE_MIN_TRADES). */
const SIZE_MIN_TRADES = 20;
const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const pct = (r: number | null) => (r == null ? "–" : percent(Math.round(r * 100)));
/** A share of the customer's money, where a tenth of a percent still matters. */
const share = (r: number) => percent((r * 100).toFixed(r < 0.1 ? 1 : 0));
const times = (x: number) => (Math.round(x * 10) / 10).toLocaleString("en-US");
const dayText = (d: string) => when(d + "T12:00:00Z", { day: "numeric", month: "short", timeZone: "UTC" });
const Sentence = ({ k, parts }: { k: RiskKey; parts: Record<string, ReactNode> }) => <Fill text={useRiskTemplate()(k)} parts={parts} />;
const day = (d: string) => <Link href={`/day/${d}`} className="src"><bdi>{dayText(d)}</bdi></Link>;
/** An amount in a sentence that already says it is a loss. */
const Lost = ({ v }: { v: number }) => <Amount v={-Math.abs(v)} said className="font-semibold" />;

export default function Risk() {
  const { t } = useI18n(), tx = useRiskText(), [range, setRange] = useDates(), q = datesQuery(range);
  const view = useQuery<View>({ queryKey: ["risk-view", q], queryFn: () => getJson(`/api/risk-view?${q}`), placeholderData: keepPreviousData });
  const expert = useQuery<Expert>({ queryKey: ["risk", q], queryFn: () => getJson(`/api/tba/risk?${q}`), placeholderData: keepPreviousData });
  const d = view.data;
  return (
    <div className={cn("space-y-3 pb-10", view.isFetching && d && "opacity-80 transition-opacity")}>
      <PageHead icon={ShieldAlert} title={t("nav.risk")} question={tx("question")}><DateChooser value={range} onChange={setRange} /></PageHead>
      {view.isLoading ? <><Skeleton className="h-44 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></>
        : view.isError || !d ? (
          <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{tx("failed")}</p><Button size="sm" variant="outline" onClick={() => view.refetch()}>{tx("retry")}</Button></div>
        ) : d.finished === 0 ? (
          <LatestTrades dates={range} onGo={d => setRange(around(range, d))}><div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{tx("noTrades")}</p><Link href="/import" className="text-primary hover:underline">{tx("importLink")}</Link></div></LatestTrades>
        ) : <>
          <Checkup checks={d.checks} />
          <div className="grid gap-3 lg:grid-cols-2"><Fall d={d} /><DayShapes days={d.belowBest} /></div>
          <div className="grid gap-3 lg:grid-cols-3"><Balance d={d} from={range.from} to={range.to} /><Streaks d={d} />{d.open ? <OpenNow open={d.open} /> : <Toughest d={d} from={range.from} to={range.to} />}</div>
          <div className="grid items-start gap-3 lg:grid-cols-2"><Sizes d={d} from={range.from} to={range.to} /><Leverage rows={d.leverage} from={range.from} to={range.to} /></div>
          {expert.data && <Experts data={expert.data} />}
        </>}
    </div>
  );
}

// ── the check-up ────────────────────────────────────────────────────────────
function Checkup({ checks }: { checks: Check[] }) {
  const good = checks.filter(c => c.ok).length, known = checks.filter(c => c.ok != null).length;
  const text = (c: Check): { name: string; value: ReactNode; limit: ReactNode } => {
    const v = c.value, upTo = c.limit != null && <Fill text={say("Good: up to {n}")} parts={{ n: <Ltr>{c.id === "one" ? times(c.limit) : pct(c.limit)}</Ltr> }} />;
    switch (c.id) {
      case "balance": return { name: say("Wins that cover the losses"), value: v == null ? null : <Fill text={say("You win {n}")} parts={{ n: <Ltr>{pct(v)}</Ltr> }} />, limit: c.limit != null && <Fill text={say("Needed at your sizes: {n}")} parts={{ n: <Ltr>{pct(c.limit)}</Ltr> }} /> };
      case "size": return { name: say("A steady trade size"), value: v == null ? null : <Ltr>{pct(v)}</Ltr>, limit: <>{say("of trades over twice your usual size.")} {upTo}</> };
      case "one": return { name: say("No trade that weighs too much"), value: v == null ? null : <Ltr>{times(v)}×</Ltr>, limit: <>{say("your average loss, on the toughest trade.")} {upTo}</> };
      case "liquidations": return { name: say("Closed by you, not the exchange"), value: c.ok == null ? null : v ? <Fill text={say("Liquidated: {n}")} parts={{ n: <Ltr>{v}</Ltr> }} /> : say("Always"), limit: c.ok == null ? say("This exchange does not tell us.") : say("Good: no liquidations") };
      case "leverage": return { name: say("Leverage under control"), value: v == null ? null : <Ltr>{pct(v)}</Ltr>, limit: v == null ? say("Your trades do not say how much you used.") : <>{say("of trades above 10×.")} {upTo}</> };
      case "streak": return { name: say("Losing trades in a row now"), value: <Ltr>{v}</Ltr>, limit: <Fill text={say("Good: fewer than {n}")} parts={{ n: <Ltr>{c.limit}</Ltr> }} /> };
      case "fall": return { name: say("Back from your deepest fall"), value: c.ok ? say("Yes") : <Lost v={v ?? 0} />, limit: c.ok ? say("You reached a new best point after it.") : say("below your best point. On the way back.") };
    }
  };
  return (
    <section className="grid items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 xl:grid-cols-[11rem_minmax(0,1fr)]">
      <div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck aria-hidden className="h-4 w-4 text-primary" />{say("Your check-up")}</p>
        <p className="text-3xl font-bold leading-tight"><Ltr>{good}/{known}</Ltr></p>
        <p className="text-xs text-muted-foreground">{good === known ? say("in good shape. Well done.") : say("in good shape")}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {checks.map(c => {
          const { name, value, limit } = text(c), Icon = c.ok == null ? CircleDashed : c.ok ? CircleCheck : CircleDot, state = c.ok == null ? say("Not enough to tell") : c.ok ? say("In good shape") : say("Room to improve");
          return (
            <li key={c.id} className="min-w-0 rounded-lg bg-muted/60 px-3 py-2">
              <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
                <Icon role="img" aria-label={state} className={cn("mt-px h-3.5 w-3.5 shrink-0", c.ok == null ? "text-muted-foreground" : c.ok ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")} />{name}
              </p>
              <p className="mt-0.5 text-lg font-bold leading-tight">{value ?? <span className="text-sm font-semibold text-muted-foreground">{state}</span>}</p>
              {(value != null || c.ok == null) && limit && <p className="text-[11px] leading-snug text-muted-foreground">{value == null && c.id !== "liquidations" && c.id !== "leverage" ? say("It takes a few more finished trades.") : limit}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── the deepest fall ────────────────────────────────────────────────────────
function Fall({ d }: { d: View }) {
  const { t } = useI18n(), tx = useRiskText(), [, go] = useLocation(), fall = d.deepestFall;
  return (
    <Panel icon={TrendingDown} title={<Explain term="drawdown">{tx("fallTitle")}</Explain>}>
      {fall ? (
        <div className="space-y-1 text-sm">
          <p className="flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-bold"><Amount v={fall.amount} /></span>{d.shares.fall != null && <Fill text={say("{p} of your money at that time")} parts={{ p: <Ltr className="font-semibold">{share(d.shares.fall)}</Ltr> }} />}</p>
          <p className="text-muted-foreground">
            <Sentence k="fallText" parts={{ peak: day(fall.peakDay), low: day(fall.lowDay), v: <Lost v={fall.amount} /> }} />{" "}
            <Sentence k={fall.recoveredDay ? "fallBack" : "fallNotBack"} parts={{ d: <Ltr>{fall.days}</Ltr> }} />
            {fall.recoveredDay && d.nowBelowBest < -LEAST && <> <Sentence k="nowBelow" parts={{ v: <Lost v={d.nowBelowBest} /> }} /></>}
          </p>
        </div>
      ) : <p className="text-sm">{tx("fallNone")}</p>}
      {d.belowBest.length > 1 && fall && (<>
        <p className="mt-3 text-xs text-muted-foreground">{tx("curveTitle")}</p>
        <div dir="ltr" className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={d.belowBest} margin={{ top: 6, right: 6, bottom: 0, left: 0 }} className="cursor-pointer" onClick={(e: { activeTooltipIndex?: number } | null) => { const x = d.belowBest[e?.activeTooltipIndex ?? -1]; if (x) go(`/day/${x.day}`); }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={30} tickFormatter={dayText} />
              <YAxis tick={<MoneyTick size={11} />} tickLine={false} axisLine={false} width={56} />
              <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<View["belowBest"][number]>(x => (
                <TradesTip title={dayText(x.day)} from={x.day} to={x.day} hint={say("Click to open the day")} caption={say("Results of this day")} lines={[{ name: t("risk.belowPeak"), value: <Amount v={x.below} /> }]} />
              ))} />
              <Area type="stepAfter" dataKey="below" stroke="var(--down-500)" strokeWidth={1.5} fill="var(--down-500)" fillOpacity={0.15} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </>)}
    </Panel>
  );
}

// ── what a day can look like ────────────────────────────────────────────────
const edge = scaleAmt;
/** Amounts along the bottom: red for a loss, green for a gain. The chart fills in x, y and payload. */
const EdgeTick = ({ x, y, payload }: { x?: number; y?: number; payload?: { value: number } }) => (
  <text x={x} y={y} dy={10} textAnchor="middle" fontSize={11} fill={!payload?.value ? "hsl(var(--muted-foreground))" : payload.value > 0 ? "var(--up-500)" : "var(--down-500)"}>{edge(payload?.value ?? 0)}</text>
);
function DayShapes({ days }: { days: View["belowBest"] }) {
  const { bins, usualGain, usualLoss, rough } = useMemo(() => dayShape(days.map(d => d.net)), [days]);
  const span = (b: Bin) => (b.end === "low" ? say("Lost more than {a}", { a: edge(-b.to) }) : b.end === "high" ? say("Made more than {a}", { a: edge(b.from) })
    : b.to <= 0 ? say("Lost {a} to {b}", { a: edge(-b.to), b: edge(-b.from) }) : say("Made {a} to {b}", { a: edge(b.from), b: edge(b.to) }));
  return (
    <Panel folds icon={Gauge} title={say("What a day can look like")}>
      {rough != null && rough < 0
        ? <p className="text-sm"><Fill text={say("On 19 of 20 trading days, you lost less than {a}.")} parts={{ a: <Lost v={rough} /> }} /></p>
        : <p className="text-sm text-muted-foreground">{rough != null ? say("On 19 of 20 trading days, you did not lose money.") : say("After 20 trading days, this also shows how much a tough day costs you.")}</p>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Tile label={say("A usual winning day")} value={usualGain == null ? "–" : <Amount v={usualGain} />} />
        <Tile label={say("A usual losing day")} value={usualLoss == null ? "–" : <Amount v={usualLoss} />} />
      </div>
      {bins.length > 1 && (<>
        <p className="mt-3 text-xs text-muted-foreground">{say("How many days ended with each result")}</p>
        <div dir="ltr" className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bins} margin={{ top: 16, right: 6, bottom: 0, left: 6 }} barCategoryGap={2}>
              <XAxis dataKey="from" tick={<EdgeTick />} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} minTickGap={16} />
              <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<Bin>(b => <TipBox title={span(b)} lines={[{ name: say("Days"), value: <Ltr>{b.days}</Ltr> }, { name: say("Share of your days"), value: <Ltr>{pct(b.days / days.length)}</Ltr> }]} />)} />
              <Bar dataKey="days" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {bins.map(b => <Cell key={b.from} fill={b.to <= 0 ? "var(--down-500)" : "var(--up-500)"} />)}
                <LabelList dataKey="days" position="top" fontSize={11} fill="hsl(var(--muted-foreground))" formatter={(n: number) => n || ""} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </>)}
    </Panel>
  );
}

// ── wins against losses, streaks, open trades ───────────────────────────────
function Worst({ d, from, to }: { d: View; from: string; to: string }) {
  return (
    <ul className="space-y-1 text-sm">
      {d.worstTrade && d.worstTrade.net < 0 && <li><Sentence k="worstTrade" parts={{ v: <TopTrade way="worst" from={from} to={to}><Amount v={d.worstTrade.net} className="font-semibold" /></TopTrade>, d: day(d.worstTrade.day) }} />
        {d.shares.worstTrade != null && <span className="text-muted-foreground"> <Fill text={say("{p} of your money at that time")} parts={{ p: <Ltr>{share(d.shares.worstTrade)}</Ltr> }} /></span>}</li>}
      {d.worstDay && d.worstDay.net < 0 && <li><Sentence k="worstDay" parts={{ v: <Sourced m="net" name={say("Net P&L")} from={d.worstDay.day} to={d.worstDay.day}><Amount v={d.worstDay.net} className="font-semibold" /></Sourced>, d: day(d.worstDay.day) }} /></li>}
      {d.shares.usualLoss != null && <li className="text-muted-foreground"><Fill text={say("A usual losing trade costs {p} of your money.")} parts={{ p: <Ltr className="font-semibold">{share(d.shares.usualLoss)}</Ltr> }} /></li>}
    </ul>
  );
}

function Balance({ d, from, to }: { d: View; from: string; to: string }) {
  const tx = useRiskText(), { avgWin: w, avgLoss: l, breakEvenWinRate: need } = d;
  return (
    <Panel folds icon={Scale} title={<Explain term="avgWinLoss">{tx("avgTitle")}</Explain>}>
      {w != null && l != null ? (
        <div className="space-y-3">
          <div><ShareBar name={say("Average win")} v={w} most={Math.max(w, -l)} value={<Sourced m="avgWinNet" name={say("Average win")} from={from} to={to}><Amount v={w} /></Sourced>} /></div>
          <div><ShareBar name={say("Average loss")} v={l} most={Math.max(w, -l)} value={<Sourced m="avgLossNet" name={say("Average loss")} from={from} to={to}><Amount v={l} /></Sourced>} /></div>
          {need != null && <p className="text-sm">{-l > w
            ? <Sentence k="avgRatio" parts={{ x: <Ltr className="font-semibold">{times(-l / w)}</Ltr>, need: <Ltr className="font-semibold">{pct(need)}</Ltr>, have: <Ltr className="font-semibold">{pct(d.winRate)}</Ltr> }} />
            : <Sentence k="avgOk" parts={{ need: <Ltr className="font-semibold">{pct(need)}</Ltr>, have: <Ltr className="font-semibold">{pct(d.winRate)}</Ltr> }} />}</p>}
        </div>
      ) : <p className="text-sm text-muted-foreground">{l == null ? say("None of these trades lost money.") : say("None of these trades made money.")}</p>}
      {d.open && <div className="mt-3 border-t border-border pt-2"><Worst d={d} from={from} to={to} /></div>}
    </Panel>
  );
}
const Toughest = (p: { d: View; from: string; to: string }) => <Panel icon={TrendingDown} title={say("Your toughest moments")}>{p.d.worstTrade && p.d.worstTrade.net < 0 ? <Worst {...p} /> : <p className="text-sm text-muted-foreground">{say("None of these trades lost money.")}</p>}</Panel>;

function Streaks({ d }: { d: View }) {
  const s = d.longestLosingStreak, usual = d.usualStreak, most = Math.max(s?.trades ?? 0, usual ?? 0, d.currentLosingStreak);
  return (
    <Panel folds icon={Repeat} title={<Explain term="losingStreak">{say("Losing trades in a row")}</Explain>}>
      <div className="space-y-3">
        {([[say("Your longest"), s?.trades ?? 0], ...(usual ? [[say("Normal at your win rate"), usual]] : []), [say("Right now"), d.currentLosingStreak]] as [string, number][]).map(([name, n], i) => (
          <div key={name}><ShareBar name={name} v={n} most={most} value={<Ltr>{n}</Ltr>} paint={i === 0 ? "var(--series-1)" : "hsl(var(--muted-foreground))"} /></div>
        ))}
        {s && s.trades > 1 && <p className="text-sm text-muted-foreground"><Sentence k="streakText" parts={{ n: <Ltr>{s.trades}</Ltr>, from: day(s.fromDay), to: day(s.toDay), v: <Lost v={s.net} /> }} /></p>}
        {usual && <p className="text-sm">{(s?.trades ?? 0) > usual * 1.5 ? say("That is longer than luck alone usually brings. A break after the third loss can help.") : say("Runs like this are a normal part of trading. They say little about your plan.")}</p>}
        {d.currentLosingStreak >= 3 && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm"><Sentence k="streakNow" parts={{ n: <Ltr className="font-semibold">{d.currentLosingStreak}</Ltr> }} /></p>}
        {!s && <p className="text-sm text-muted-foreground">{say("None of these trades lost money.")}</p>}
      </div>
    </Panel>
  );
}

function OpenNow({ open }: { open: NonNullable<View["open"]> }) {
  return (
    <Panel icon={CircleDot} title={say("Open now")} aside={<Link href="/positions" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">{say("See them")}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" /></Link>}>
      <div className="grid grid-cols-2 gap-2">
        <Tile label={say("Worth when opened")} value={<Ltr>{amt(open.worth)}</Ltr>} note={say("[n|# trade|# trades]", { n: open.trades })} />
        <Tile label={say("Biggest part")} value={<Ltr>{pct(open.biggest.share)}</Ltr>} note={coinOf(open.biggest.symbol)} />
      </div>
      {open.times != null && <p className="mt-3 text-sm">{open.times >= 1.05
        ? <Fill text={say("Together they are {x} times the money you have, because of leverage.")} parts={{ x: <Ltr className="font-semibold">{times(open.times)}</Ltr> }} />
        : <Fill text={say("Together they are {p} of the money you have.")} parts={{ p: <Ltr className="font-semibold">{pct(open.times)}</Ltr> }} />}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{say("These trades are not in the numbers on this page until they close.")}</p>
    </Panel>
  );
}

// ── by size and by leverage ─────────────────────────────────────────────────
function Bands<K extends string>({ store, first, name, rows, from, to, of }: {
  store: string; first: string; name: (k: K) => string; rows: Row<K>[]; from: string; to: string; of: (k: K) => { where?: Where; keep?: (t: SourceTrade) => boolean };
}) {
  const tx = useRiskText(), [sort, setSort] = useSort(store, ["band", "net", "trades", "avg", "rate"] as const, { key: "band", down: false });
  const order = rows.map(r => r.band), value = (r: Row<K>) => ({ band: order.indexOf(r.band), net: r.net, trades: r.trades, avg: r.avgNet, rate: r.winRate })[sort.key];
  const head = (id: typeof sort.key, label: string) => <th aria-sort={ariaSort(sort, id)} className={cn(TH, "px-2", id === "band" ? "text-start" : "text-end")}><SortButton id={id} label={label} sort={sort} onSort={setSort} names={id === "band"} /></th>;
  return (
    <div className="-mx-4 overflow-x-auto">
      <table ref={cards} className="cards w-full text-sm">
        <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">{head("band", first)}{head("net", tx("levNet"))}{head("trades", tx("levTrades"))}{head("avg", tx("levAvg"))}{head("rate", tx("levWin"))}</tr></thead>
        <tbody>
          {sorted(rows, value, sort.down).map(r => (
            <tr key={r.band} className="border-b border-border/60 last:border-0 hover:bg-muted/30" {...hover(() => <TradesTip title={name(r.band)} from={from} to={to} {...of(r.band)} />)}>
              <td className={cn(TD, "px-2")}>{name(r.band)}</td>
              <td className={cn(TD, "card-net px-2 whitespace-nowrap text-end font-semibold")}><Amount v={r.net} /></td>
              <td className={cn(TD, "px-2 text-end")}><Ltr>{r.trades.toLocaleString("en-US")}</Ltr></td>
              <td className={cn(TD, "px-2 whitespace-nowrap text-end")}><Amount v={r.avgNet} /></td>
              <td className={cn(TD, "px-2 text-end")}><Ltr>{pct(r.winRate)}</Ltr></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Sizes({ d, from, to }: { d: View; from: string; to: string }) {
  const tx = useRiskText(), size = d.size;
  const names: Record<Size, string> = { small: say("Up to half your usual size"), usual: say("Your usual size"), large: say("1.5 to 2 times your usual"), double: say("Over twice your usual") };
  return (
    <Panel folds icon={Layers} title={<Explain term="biggestTrades">{say("Result by trade size")}</Explain>} note={size && <Fill text={say("Your usual trade is worth {a}.")} parts={{ a: <Ltr className="font-semibold">{amt(size.usual)}</Ltr> }} />}>
      {size && d.sizes.length ? <>
        <Bands store="tb_risk_sizes" first={say("Trade size")} name={k => names[k]} rows={d.sizes} from={from} to={to}
          of={k => ({ keep: t => { const x = ((t.entry ?? 0) * Math.abs(t.size ?? 0)) / size.usual; return x > SIZES[k][0] && x <= SIZES[k][1]; } })} />
        <p className="mt-3 text-sm text-muted-foreground"><Sentence k="sizeText" parts={{ n: <Ltr>{size.biggest.trades}</Ltr>, x: <Ltr>{times(size.biggest.avgTimes)}</Ltr>, usual: <Ltr>{amt(size.usual)}</Ltr>, v: <Amount v={size.biggest.net} className="font-semibold" /> }} /></p>
      </> : <p className="text-sm text-muted-foreground">{tx("sizeFew", { n: SIZE_MIN_TRADES })}</p>}
    </Panel>
  );
}

function Leverage({ rows, from, to }: { rows: View["leverage"]; from: string; to: string }) {
  const tx = useRiskText(), name = (b: Band) => (b === "1" ? say("None (spot)") : b === "unknown" ? say("Futures, leverage not known") : `${b}×`);
  const weakest = rows.length > 1 ? rows.filter(l => l.trades >= 5 && l.avgNet < 0 && l.band !== "unknown").sort((a, b) => a.avgNet - b.avgNet)[0] : undefined;
  return (
    <Panel folds icon={Gauge} title={tx("levTitle")} note={weakest && <Sentence k="levWorst" parts={{ band: <span className="font-semibold">{name(weakest.band)}</span>, v: <Amount v={weakest.avgNet} /> }} />}>
      {rows.every(r => r.band === "unknown") ? <p className="text-sm text-muted-foreground">{say("Your trades do not say how much leverage you used, so there is nothing to compare here.")}</p> :
      <Bands store="tb_risk_leverage" first={tx("levBand")} name={name} rows={rows} from={from} to={to} of={k => ({ where: LEVERAGE[k] })} />}
    </Panel>
  );
}

// ── for readers who know the ratios ─────────────────────────────────────────
const EXPERT_TERM: Partial<Record<RiskKey, Term>> = { ex_sharpe: "sharpe", ex_sortino: "sortino", ex_var: "var95", ex_cvar: "cvar95", ex_dailySharpe: "sharpe", ex_stdDev: "stdDev" };
function Experts({ data }: { data: Expert }) {
  const { t } = useI18n(), tx = useRiskText(), e = data.ratios;
  const ratio = (n: number | null, places = 2) => <Ltr>{n == null ? "–" : n.toFixed(places)}</Ltr>;
  const rows: { k: RiskKey; label: string; v: ReactNode }[] = e ? [
    { k: "ex_sharpe", label: t("risk.sharpe"), v: ratio(e.sharpeRatio) },
    { k: "ex_sortino", label: t("risk.sortino"), v: ratio(e.sortinoRatio) },
    { k: "ex_var", label: t("risk.var95"), v: <Amount v={e.var95} /> },
    { k: "ex_cvar", label: t("risk.cvar95"), v: <Amount v={e.cvar95} /> },
    { k: "ex_dailySharpe", label: t("risk.dailySharpe"), v: ratio(e.dailySharpe, 3) },
    { k: "ex_stdDev", label: t("risk.stdDev"), v: <Ltr>{amt(e.stdDev)}</Ltr> },
  ] : [];
  return (
    <details open={!isPhone()} className="group rounded-xl border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">{tx("expertsTitle")}<ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" /></summary>
      <div className="space-y-3 px-4 pb-4">
        <p className="text-xs text-muted-foreground">{tx("expertsIntro")}</p>
        {!e && <p className="text-sm">{say("Days with a closed trade in this period: {d}. These numbers need at least {n}, so pick a longer period.", { d: data.days, n: data.neededDays })}</p>}
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(r => (
            <div key={r.k} className="rounded-lg bg-muted/60 p-3" {...hover(() => <TipBox title={r.label} lines={[{ name: say("Worked out from days with a closed trade"), value: <Ltr>{data.days}</Ltr> }, { name: say("Result"), value: r.v, strong: true }]} />)}>
              <dt className="flex items-baseline justify-between gap-3 text-sm"><Explain term={EXPERT_TERM[r.k]!}>{r.label}</Explain><span className="font-semibold">{r.v}</span></dt>
              <dd className="mt-1 text-xs text-muted-foreground">{tx(r.k)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}
