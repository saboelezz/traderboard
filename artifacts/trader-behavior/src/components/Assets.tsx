import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CircleCheck, Info, Wallet } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount, moneyTone, MoneyTick } from "@/components/Amount";
import { accountName, GoneNote, LiveMark, Money, sumOf, useBalance, useNow, withMoney, type BalanceData, type BalanceDay, type Change, type CoinRow, type Exact } from "@/components/Balance";
import { CoinLogo } from "@/components/CoinLogo";
import { coinPage } from "@/lib/coins";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { MoneyMoves } from "@/components/MoneyMoves";
import { BarRows, TipBox, type TipLine } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { amtSum, LEAST } from "@/lib/currency";
import { addDays, named, startOf, type DateRange } from "@/lib/dates";
import { say, when, percent } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * The Assets page: what the customer owns, day by day, and every reason it changed.
 * Data: GET /api/tba/balance (api-python/traderboard/balance.py and holdings.py), where
 * start + in - out + futures + coin prices + costs + not explained = end, for all dates, each day and each month.
 */
const dayText = (d: string) => when(d + "T12:00:00Z", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDay = (d: string) => when(d.slice(0, 10) + "T12:00:00Z", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const units = (n: number, digits = 6) => <bdi dir="ltr" className="tabular-nums">{Math.abs(n) < 1e-8 ? 0 : n.toLocaleString("en-US", { maximumSignificantDigits: digits })}</bdi>;
export const coinName = (c: string) => (c === "$" ? say("Dollar coins") : c || say("Other coins"));
const Logo = ({ coin, size }: { coin: string; size: number }) => <CoinLogo symbol={coin === "$" ? "USDT" : coin} size={size} className="me-2" />;
const Pct = ({ v, className }: { v: number | null; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", v != null && Math.abs(v) >= 0.00005 && moneyTone(v * 1e6), className)}>{v == null ? "–" : percent((Math.abs(v) * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1))}</bdi>;
const Trend = ({ v, className }: { v: number; className?: string }) => {
  const Icon = v > 0 ? ArrowUpRight : v < 0 ? ArrowDownRight : ArrowRight;
  return <Icon aria-hidden className={cn("h-4 w-4 shrink-0", moneyTone(v) || "text-muted-foreground", className)} />;
};
const heading = "text-[10px] font-semibold uppercase tracking-wide text-primary";
/** One dollar in the currency on screen: in bitcoin or gold a small number is a lot of money. Set by AssetsView. */
let dollar = 1;
const small = (n: number) => Math.abs(n) < LEAST;

/** Why older days are not shown, or why none could be worked out. */
const WHY: Record<string, () => string> = {
  p2p: () => say("Binance lists P2P deals only for the last 6 months. Without them, older days could not be exact, so they are left out."),
  chosen: () => say("You chose to read from this day on."),
  gap: () => say("Something older is missing from the records, so the days before are left out."),
  spot: () => say("Connect Binance Spot as well, and the days before your first reading can be calculated too."),
  futures: () => say("Connect Binance Futures as well, and the days before your first reading can be calculated too."),
  pairs: () => say("Only the pairs you named are read. Let us read all of them, and older days can be calculated too."),
  key: () => say("Your key may not read deposits and withdrawals, so older days can't be calculated."),
  reading: () => say("Older records are still being read. Older days follow by themselves when that is done."),
  prices: () => say("Coin prices can't be read right now, so older days are missing for the moment."),
};
const whyText = (e: Exact) => ((e.built || !["p2p", "chosen", "gap", ""].includes(e.why)) && WHY[e.why]?.()) || say("Exchanges do not share old balances, so the history starts on the day you connected.");

const futuresOf = (c: Change) => c.result + c.fee + c.funding + c.forced;
/** What trading, prices and costs did, with money put in or taken out left aside. */
const gainOf = (d: Pick<BalanceDay, "futures" | "price" | "costs" | "other">) => d.futures + d.price + d.costs + d.other;

/** The reasons in one hover box. */
const reasons = (c: Change): TipLine[] => [
  { name: say("At the start"), value: <Money v={c.start} /> }, { name: say("Money in"), value: <Money v={c.in} /> }, { name: say("Money out"), value: <Money v={c.out} /> },
  { name: say("Futures trades"), value: <Amount v={futuresOf(c)} /> }, { name: say("Coin prices"), value: <Amount v={c.price} /> }, { name: say("Spot fees and swaps"), value: <Amount v={c.cost} /> },
  ...(small(c.other) ? [] : [{ name: say("Not explained"), value: <Amount v={c.other} /> }]), { name: say("At the end"), value: <Money v={c.end} />, strong: true },
];

/** Before the first balance is read: what to do. */
export const NoBalance = ({ connected, onStrategies }: { connected: boolean; onStrategies?: () => void }) => (
  <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-8 text-center">
    <Wallet aria-hidden className="h-8 w-8 text-muted-foreground/50" />
    <h2 className="font-semibold">{connected ? say("Your balance has not been read yet") : say("See your real balance here")}</h2>
    <p className="max-w-md text-sm text-muted-foreground">{connected
      ? say("We read it together with your trades. If it stays empty, make a new read-only key that may also read your account, then connect again.")
      : say("Connect your exchange with a read-only key. A file of trades does not include your balance.")}</p>
    <div className="flex gap-4 text-sm">
      <Link href={connected ? "/import" : "/import?way=api"} className="text-primary hover:underline">{connected ? say("Check your connection") : say("Connect an exchange")}</Link>
      {onStrategies && <button type="button" onClick={onStrategies} className="text-primary hover:underline">{say("See what your trades did")}</button>}
    </div>
  </div>
);

export function AssetsView({ from, to, onDates, onStrategies }: { from: string; to: string; onDates: (r: DateRange) => void; onStrategies: () => void }) {
  const { data, isLoading, isError, refetch } = useBalance(from, to);
  dollar = data?.dollar ?? 1;
  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (isError || !data) return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm">
      <p>{say("The balance could not be loaded.")}</p>
      <Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button>
    </div>
  );
  if (!data.accounts.length) return <div className="space-y-3"><NoBalance connected={data.connected} onStrategies={onStrategies} /><MoneyMoves from={from} to={to} /></div>;
  return (
    <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-3">
        <GoneNote gone={data.gone} />
        <Hero data={data} />
        {data.days.length ? <>
          <DayChart data={data} from={from} />
          {data.change && <Why c={data.change} days={data.days} from={from} to={to} onDates={onDates} />}
          <Coins rows={data.coins} total={data.days[data.days.length - 1].total} from={from} to={to} />
        </> : data.exact && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
            <p>{say("No balance is known for these dates. It starts on {day}.", { day: fullDay(data.exact.since) })}</p>
            <Button size="sm" variant="outline" onClick={() => onDates(named(data.exact!.since, data.accounts.reduce((a, b) => (b.readAt > a ? b.readAt : a), "").slice(0, 10)))}>{say("Show from there")}</Button>
          </div>
        )}
        <MoneyMoves from={from} to={to} />
      </div>
      <aside className="min-w-0 space-y-3 xl:sticky xl:top-14">
        <Accounts data={data} />
        {data.exact && <HowExact data={data} exact={data.exact} />}
      </aside>
    </div>
  );
}

// ── what you own, and the change in one line ────────────────────────────────
function Hero({ data }: { data: BalanceData }) {
  const now = sumOf(useNow(data.accounts)), c = data.change;
  // Against everything that was there to work with, so a loss is never more than all of it.
  const gain = c ? c.change - c.in + c.out : 0, worked = c ? c.start + c.in : 0, rate = worked >= dollar ? gain / worked : null;
  const most = c ? ([["futures", futuresOf(c)], ["price", c.price], ["cost", c.cost]] as const).filter(([, v]) => v * gain > 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0] : undefined;
  const because = !c || small(gain) || !most ? null
    : most === "futures" ? (gain < 0 ? say("Mostly because of losses on futures.") : say("Mostly because of gains on futures."))
    : most === "price" ? (gain < 0 ? say("Mostly because coins you held fell in price.") : say("Mostly because coins you held rose in price."))
    : say("Mostly because of fees.");
  const box = (label: string, v: ReactNode, note: ReactNode, tip: () => ReactNode) => (
    <div className="min-w-0 rounded-lg bg-muted/60 px-3 py-2" {...hover(tip)}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-lg font-bold leading-tight">{v}</p>
      <p className="text-[11px] leading-snug text-muted-foreground">{note}</p>
    </div>
  );
  return (
    <section className="grid items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 md:grid-cols-[auto_minmax(0,1fr)]">
      <div>
        <p className="text-xs text-muted-foreground">{say("You own now")}</p>
        <p className="text-3xl font-bold leading-tight"><Money v={now} /></p>
        <LiveMark />
      </div>
      {c ? (
        <div className="grid gap-2 sm:grid-cols-3">
          {box(say("Change in these dates"), <span className="inline-flex items-center gap-1"><Trend v={c.change} className="h-5 w-5" /><Amount v={c.change} /></span>, say("Since {day}", { day: dayText(c.since.slice(0, 10)) }),
            () => <TipBox title={say("Why it changed")} lines={reasons(c)} />)}
          {box(gain < 0 ? say("Lost by trading and prices") : say("Earned by trading and prices"), <Amount v={gain} />, because ?? say("Money in and out left aside."),
            () => <TipBox title={gain < 0 ? say("Lost by trading and prices") : say("Earned by trading and prices")} lines={[...reasons(c).slice(3, -1), { name: say("Together"), value: <Amount v={gain} />, strong: true }]} />)}
          {box(say("Return on your money"), <Pct v={rate} />, say("Of the {amount} you started with and put in.", { amount: amtSum(worked) }),
            () => <TipBox title={say("Return on your money")} lines={[{ name: say("At the start"), value: <Money v={c.start} /> }, { name: say("Money in"), value: <Money v={c.in} /> }, { name: gain < 0 ? say("Lost by trading and prices") : say("Earned by trading and prices"), value: <Amount v={gain} /> }, { name: say("Result out of that"), value: <Pct v={rate} />, strong: true }]} />)}
        </div>
      ) : <p className="text-sm text-muted-foreground">{say("This is the first reading in these dates. From tomorrow, this page shows how your balance changes and why.")}</p>}
    </section>
  );
}

// ── day by day ──────────────────────────────────────────────────────────────
type Show = "total" | "coins" | "accounts";
const SERIES = 5;
const paint = (i: number, key: string) => (key ? `var(--series-${i + 1})` : "hsl(var(--muted-foreground))");

function DayChart({ data, from }: { data: BalanceData; from: string }) {
  const [, go] = useLocation(), [show, setShow] = useState<Show>("total"), days = data.days;
  const names = new Map(data.accounts.map(a => [a.id, accountName(a)]));
  // The dashed line: the same money, had trading and prices changed nothing.
  const rows = useMemo(() => {
    let still = 0;
    return days.map((d, i) => {
      const moved = d.in - d.out, before = d.total - gainOf(d) - moved;
      // A wallet read for the first time brings its money along; that is no gain either.
      still = i ? still + (before - days[i - 1].total) + moved : before + moved;
      return { ...d, still };
    });
  }, [days]);
  const series = useMemo(() => {
    const of = (d: BalanceDay) => (show === "accounts" ? d.parts : d.coins), most = new Map<string, number>();
    for (const d of days) for (const [k, v] of Object.entries(of(d))) most.set(k, Math.max(most.get(k) ?? 0, v));
    const keys = [...most].filter(([k, v]) => k && v >= dollar).sort((a, b) => b[1] - a[1]).map(([k]) => k), top = keys.slice(0, SERIES);
    const value = (d: BalanceDay, k: string) => (k ? of(d)[k] ?? 0 : Object.entries(of(d)).reduce((a, [x, v]) => a + (top.includes(x) ? 0 : v), 0));
    const all = days.some(d => value(d, "") >= dollar) ? [...top, ""] : top;
    return { keys: all, rows: days.map(d => ({ d, day: d.day, ...Object.fromEntries(all.map((k, i) => ["s" + i, Math.max(0, value(d, k))])) })), value };
  }, [days, show]);
  if (days.length < 2) return null;
  const label = (k: string) => (show === "accounts" ? (k ? names.get(k) ?? k : say("Other accounts")) : coinName(k));
  const open = (e: { activeTooltipIndex?: number } | null) => { const d = days[e?.activeTooltipIndex ?? -1]; if (d) go(`/day/${d.day}`); };
  const axis = { tick: { fontSize: 11, fill: "hsl(var(--muted-foreground))" }, tickLine: false, axisLine: false };
  const high = rows.reduce((a, b) => (b.total > a.total ? b : a)), low = rows.reduce((a, b) => (b.total < a.total ? b : a));
  const top = Math.max(...rows.map(d => Math.max(d.total, d.still)));
  // A few cents below zero (fees of the last trades) are drawn as zero, so the chart leaves no empty room under it.
  const drawn = (v: number) => (v < 0 && v > -top / 1000 ? 0 : v);
  const floor = drawn(Math.min(...rows.map(d => Math.min(d.total, d.still)))), fromZero = floor >= 0 && floor < (top - floor) / 3;
  const best = rows.reduce((a, b) => (gainOf(b) > gainOf(a) ? b : a)), worst = rows.reduce((a, b) => (gainOf(b) < gainOf(a) ? b : a));
  const fact = (name: string, d: BalanceDay, v: ReactNode) => (
    <Link href={`/day/${d.day}`} {...hover(() => dayTip(d, say("Click to open the day")))} className="min-w-0 rounded-lg bg-muted/60 px-3 py-1.5 hover:bg-muted">
      <span className="block text-[11px] text-muted-foreground">{name} · {dayText(d.day)}</span><span className="text-sm font-semibold">{v}</span>
    </Link>
  );
  const dayTip = (d: BalanceDay & { still?: number }, hint?: string) => (
    <TipBox title={fullDay(d.day)} hint={hint} lines={[
      ...(d.in ? [{ name: say("Money in"), value: <Money v={d.in} /> }] : []), ...(d.out ? [{ name: say("Money out"), value: <Money v={d.out} /> }] : []),
      ...([["Futures trades", d.futures], ["Coin prices", d.price], ["Spot fees and swaps", d.costs], ["Not explained", d.other]] as const).filter(([, v]) => !small(v)).map(([n, v]) => ({ name: say(n), value: <Amount v={v} /> })),
      d.still != null && { name: say("Without gains and losses"), value: <Money v={d.still} /> }, { name: say("Worth"), value: <Money v={d.total} />, strong: true }]} />
  );
  const several = Object.keys(days[days.length - 1].parts).length > 1 || days.some(d => Object.values(d.parts).filter(v => Math.abs(v) >= dollar).length > 1);
  return (
    <section className="space-y-2 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{say("Your balance, day by day")}</h3>
        <div className="seg text-xs" role="group" aria-label={say("Show")}>
          {([["total", say("Total")], ["coins", say("By coin")], ...(several ? [["accounts", say("By account")]] : [])] as [Show, string][]).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={cn("px-3 py-1 font-medium", show !== k && "text-muted-foreground")}>{l}</button>
          ))}
        </div>
      </div>
      <div dir="ltr" className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          {show === "total" ? (
            <LineChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: 0 }} className="cursor-pointer" onClick={open}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tickFormatter={dayText} {...axis} minTickGap={24} />
              <YAxis width={56} domain={[fromZero ? 0 : "auto", "auto"]} tick={<MoneyTick size={11} neutral />} tickLine={false} axisLine={false} />
              <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof rows)[number]>(d => dayTip(d, say("Click to open the day")))} />
              <Line dataKey={(d: (typeof rows)[number]) => drawn(d.still)} type="stepAfter" stroke="hsl(var(--muted-foreground))" strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} isAnimationActive={false} />
              <Line dataKey={(d: (typeof rows)[number]) => drawn(d.total)} stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          ) : (
            <AreaChart data={series.rows} margin={{ top: 6, right: 6, bottom: 0, left: 0 }} className="cursor-pointer" onClick={open}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tickFormatter={dayText} {...axis} minTickGap={24} />
              <YAxis width={56} tick={<MoneyTick size={11} neutral />} tickLine={false} axisLine={false} />
              <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<{ d: BalanceDay }>(({ d }) => (
                <TipBox title={fullDay(d.day)} hint={say("Click to open the day")} lines={[
                  ...series.keys.map((k, i) => ({ name: label(k), v: series.value(d, k), mark: <span className="h-2.5 w-2.5 rounded-sm" style={{ background: paint(i, k) }} /> })).filter(l => !small(l.v)).map(l => ({ name: l.name, mark: l.mark, value: <Money v={l.v} className={l.v < 0 ? moneyTone(l.v) : ""} /> })),
                  { name: say("Worth"), value: <Money v={d.total} />, strong: true }]} />
              ))} />
              {series.keys.map((k, i) => <Area key={k} dataKey={"s" + i} stackId="a" stroke="hsl(var(--card))" strokeWidth={1} fill={paint(i, k)} fillOpacity={0.85} isAnimationActive={false} activeDot={false} />)}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {show === "total" ? <>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4" style={{ background: "var(--series-1)" }} />{say("What you had")}</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-4 border-t-2 border-dashed border-muted-foreground" />{say("The same money without gains and losses")}</span>
        </> : series.keys.map((k, i) => <span key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: paint(i, k) }} />{label(k)}</span>)}
      </div>
      <div className="grid grid-cols-2 gap-2 pt-1 lg:grid-cols-4">
        {fact(say("Highest"), high, <Money v={high.total} />)}
        {fact(say("Lowest"), low, <Money v={low.total} />)}
        {gainOf(best) > 0 && fact(say("Best day"), best, <Amount v={gainOf(best)} />)}
        {gainOf(worst) < 0 && fact(say("Toughest day"), worst, <Amount v={gainOf(worst)} />)}
      </div>
      <p className="text-[10px] text-muted-foreground">{show === "total" && !fromZero && floor > 0 && <>{say("The scale does not start at zero, so small changes can be seen.")} </>}{data.exact && from < data.exact.since && days[0].day === data.exact.since && <>{say("Starts on {day}.", { day: fullDay(data.exact.since) })} {whyText(data.exact)}</>}</p>
    </section>
  );
}

// ── why it changed ──────────────────────────────────────────────────────────
interface Span { key: string; start: number; in: number; out: number; futures: number; price: number; costs: number; other: number; end: number }
function monthsOf(days: BalanceDay[]): Span[] {
  const list: Span[] = [];
  days.forEach((d, i) => {
    const key = d.day.slice(0, 7), before = d.total - gainOf(d) - d.in + d.out;
    let m = list[list.length - 1];
    if (m?.key !== key) list.push(m = { key, start: before, in: 0, out: 0, futures: 0, price: 0, costs: 0, other: 0, end: 0 });
    // Money of a wallet that was read for the first time was there before.
    else if (i) m.start += before - days[i - 1].total;
    for (const k of ["in", "out", "futures", "price", "costs", "other"] as const) m[k] += d[k];
    m.end = d.total;
  });
  return list;
}

function Why({ c, days, from, to, onDates }: { c: Change; days: BalanceDay[]; from: string; to: string; onDates: (r: DateRange) => void }) {
  const months = useMemo(() => monthsOf(days), [days]), [by, setBy] = useState<"all" | "month">("all");
  const futures = futuresOf(c), dates = `from=${from}&to=${to}`;
  const steps: { key: string; name: string; v: number; kind: "level" | "move" | "gain"; href?: string; tip: TipLine[]; note?: string }[] = [
    { key: "start", name: say("At the start"), v: c.start, kind: "level", tip: [{ name: say("Since {day}", { day: fullDay(c.since) }), value: <Money v={c.start} /> }] },
    { key: "in", name: say("Money in"), v: c.in, kind: "move", href: "/payments", tip: [{ name: say("Deposits, purchases and payments"), value: <Money v={c.in} /> }] },
    { key: "out", name: say("Money out"), v: -c.out, kind: "move", href: "/payments", tip: [{ name: say("Withdrawals, sales and payments"), value: <Money v={c.out} /> }] },
    { key: "futures", name: say("Futures trades"), v: futures, kind: "gain", href: `/trades?market=futures&${dates}`, tip: [
      { name: say("Price moves"), value: <Amount v={c.result} /> }, { name: say("Trading fees"), value: <Amount v={c.fee} /> }, ...(small(c.funding) ? [] : [{ name: say("Funding fees"), value: <Amount v={c.funding} /> }]),
      ...(small(c.forced) ? [] : [{ name: say("Liquidation clearance fees"), value: <Amount v={c.forced} /> }]), { name: say("Together"), value: <Amount v={futures} />, strong: true }], note: say("Open positions count at the price of the day.") },
    { key: "price", name: say("Coin prices"), v: c.price, kind: "gain", tip: [{ name: say("Coins you held rose or fell"), value: <Amount v={c.price} /> }], note: say("What each coin did is in the table below.") },
    { key: "costs", name: say("Spot fees and swaps"), v: c.cost, kind: "gain", tip: [{ name: say("Fees, and what swaps and conversions cost"), value: <Amount v={c.cost} /> }] },
    ...(small(c.other) ? [] : [{ key: "other", name: say("Not explained"), v: c.other, kind: "gain" as const, tip: [{ name: say("No record explains this part"), value: <Amount v={c.other} /> }] }]),
    { key: "end", name: say("At the end"), v: c.end, kind: "level", tip: reasons(c) },
  ];
  let run = 0;
  const bars = steps.map(s => { const a = s.kind === "level" ? 0 : run, b = s.kind === "level" ? s.v : run + s.v; run = b; return { ...s, a: Math.min(a, b), b: Math.max(a, b) }; });
  const lo = Math.min(0, ...bars.map(b => b.a)), span = Math.max(...bars.map(b => b.b)) - lo || 1;
  const fill = (s: (typeof bars)[number]) => (s.kind === "level" ? "var(--series-1)" : s.kind === "move" ? "hsl(var(--muted-foreground) / .55)" : s.v < 0 ? "var(--down-600)" : "var(--up-600)");
  const cell = "px-2 py-1.5 text-end";
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{say("Why it changed")}</h3>
        {months.length > 1 && (
          <div className="seg text-xs" role="group" aria-label={say("Show")}>
            {([["all", say("Total")], ["month", say("Month by month")]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={cn("px-3 py-1 font-medium", by !== k && "text-muted-foreground")}>{l}</button>)}
          </div>
        )}
      </div>
      {by === "all" || months.length < 2 ? (
        <div>{bars.map(s => {
          const row = <>
            <span className={cn("leading-tight", s.kind === "level" ? "font-semibold" : "text-muted-foreground group-hover:text-foreground")}>{s.name}</span>
            <span aria-hidden className="relative h-4"><span className="absolute inset-y-0 rounded" style={{ insetInlineStart: `${((s.a - lo) / span) * 100}%`, width: `max(2px, ${((s.b - s.a) / span) * 100}%)`, background: fill(s) }} /></span>
            <span className="text-end font-semibold">{s.kind === "gain" ? <Amount v={s.v} /> : <Money v={s.v} />}</span>
          </>, cls = cn("group grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)_minmax(4.5rem,auto)] items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-muted/50", s.key === "end" && "border-t border-border");
          const tip = hover(() => <TipBox title={s.name} lines={s.tip} hint={s.href ? say("Click to see them") : undefined}>{s.note && <p className="max-w-64 text-muted-foreground">{s.note}</p>}</TipBox>);
          return s.href ? <Link key={s.key} href={s.href} className={cls} {...tip}>{row}</Link> : <div key={s.key} className={cls} {...tip}>{row}</div>;
        })}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-border text-muted-foreground"><tr>
              <th className="px-2 py-1.5 text-start font-medium">{say("Month")}</th>
              {[say("At the start"), say("Money in"), say("Money out"), say("Futures trades"), say("Coin prices"), say("Spot fees and swaps"), say("At the end")].map(h => <th key={h} className="px-2 py-1.5 text-end font-medium">{h}</th>)}
            </tr></thead>
            <tbody>{[...months].reverse().map(m => {
              const first = m.key + "-01", last = addDays(startOf("month", first, 1), -1), gain = gainOf(m);
              const pick = () => onDates(named(first, last < to ? last : to));
              return (
                <tr key={m.key} tabIndex={0} onClick={pick} onKeyDown={e => { if (e.key === "Enter") pick(); }} className="cursor-pointer border-b border-border/50 last:border-0 hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none"
                  {...hover(() => <TipBox title={when(first + "T12:00:00", { month: "long", year: "numeric" })} hint={say("Click to look at this month only")} lines={[{ name: gain < 0 ? say("Lost by trading and prices") : say("Earned by trading and prices"), value: <Amount v={gain} /> }, ...(small(m.other) ? [] : [{ name: say("Not explained"), value: <Amount v={m.other} /> }]), { name: say("Change"), value: <Amount v={m.end - m.start} />, strong: true }]} />)}>
                  <td className="whitespace-nowrap px-2 py-1.5 font-semibold">{when(first + "T12:00:00", { month: "short", year: "numeric" })}</td>
                  <td className={cell}><Money v={m.start} /></td><td className={cell}>{m.in ? <Money v={m.in} /> : "–"}</td><td className={cell}>{m.out ? <Money v={m.out} /> : "–"}</td>
                  {[m.futures, m.price, m.costs].map((v, i) => <td key={i} className={cell}>{small(v) ? "–" : <Amount v={v} />}</td>)}
                  <td className={cn(cell, "font-semibold")}><Money v={m.end} /></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ── every coin ──────────────────────────────────────────────────────────────
type Col = "worth" | "price" | "futures" | "together";
const FEW = 10;
function Coins({ rows, total, from, to }: { rows: CoinRow[]; total: number; from: string; to: string }) {
  const [, go] = useLocation(), [sort, setSort] = useState<Col>("worth"), [all, setAll] = useState(false);
  const val = (r: CoinRow, c: Col) => (c === "worth" ? r.end.usd : c === "price" ? r.price : c === "futures" ? r.futures : r.price + r.futures);
  const list = rows.filter(r => Math.abs(r.end.usd) >= 0.01 * dollar || Math.abs(r.price) >= 0.5 * dollar || Math.abs(r.futures) >= 0.5 * dollar).sort((a, b) => Math.abs(val(b, sort)) - Math.abs(val(a, sort)) || Math.abs(val(b, "together")) - Math.abs(val(a, "together")));
  if (!list.length) return null;
  const th = (c: Col, label: string, cls = "") => (
    <th className={cn("px-2 py-2 text-end font-medium", cls)} aria-sort={sort === c ? "descending" : undefined}><button type="button" onClick={() => setSort(c)} className="hover:text-foreground">{label}{sort === c ? " ↓" : ""}</button></th>
  );
  const shown = all ? list : list.slice(0, FEW);
  return (
    <section className="space-y-2 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold">{say("Your coins, and what each one did")}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-border text-muted-foreground"><tr>
            <th className="px-2 py-2 text-start font-medium">{say("Coin")}</th><th className="px-2 py-2 text-end font-medium">{say("Held")}</th>{th("worth", say("Worth"))}
            <th className="w-28 px-2 py-2 text-start font-medium">{say("Share of total")}</th>{th("price", say("From its price"))}{th("futures", say("From futures"))}{th("together", say("Together"))}
          </tr></thead>
          <tbody>{shown.map(r => {
            const share = total > 0 ? Math.max(0, Math.min(1, r.end.usd / total)) : 0, sum = r.price + r.futures, href = r.coin === "$" || !r.coin ? null : coinPage(r.coin, from, to);
            const moved: [string, number, boolean?][] = [[say("Money in"), r.in], [say("Money out"), r.out], [say("Bought"), r.bought], [say("Sold"), r.sold], [say("From its price"), r.price, true], [say("From futures"), r.futures, true], [say("Not explained"), r.other, true]];
            return (
              <tr key={r.coin} onClick={href ? () => go(href) : undefined} className={cn("border-b border-border/50 last:border-0 hover:bg-muted/40", href && "cursor-pointer")}
                {...hover(() => <TipBox title={coinName(r.coin)} hint={href ? say("Click to open this coin's page") : undefined} lines={[
                  { name: say("Held at the start"), value: r.coin === "$" ? <Money v={r.start.usd} /> : <>{units(r.start.amount)} <span className="text-muted-foreground">· <Money v={r.start.usd} /></span></> },
                  ...moved.filter(([, v]) => !small(v)).map(([name, v, tinted]) => ({ name, value: tinted ? <Amount v={v} /> : <Money v={v} /> })),
                  { name: say("Held at the end"), value: r.coin === "$" ? <Money v={r.end.usd} /> : <>{units(r.end.amount)} <span className="font-normal text-muted-foreground">· <Money v={r.end.usd} /></span></>, strong: true }]} />)}>
                <td className="whitespace-nowrap px-2 py-1.5 font-semibold"><Logo coin={r.coin} size={18} />{href ? <Link href={href} className="hover:underline">{coinName(r.coin)}</Link> : coinName(r.coin)}</td>
                <td className="px-2 py-1.5 text-end text-muted-foreground">{r.coin === "$" ? "–" : units(r.end.amount, 5)}</td>
                <td className="px-2 py-1.5 text-end font-medium"><Money v={r.end.usd} className={r.end.usd < -0.005 ? moneyTone(r.end.usd) : ""} /></td>
                <td className="px-2 py-1.5"><span className="flex items-center gap-2"><span aria-hidden className="h-1.5 flex-1 rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: "var(--series-1)" }} /></span><bdi dir="ltr" className="w-8 text-end tabular-nums text-muted-foreground">{percent(Math.round(share * 100))}</bdi></span></td>
                {[r.price, r.futures].map((v, i) => <td key={i} className="px-2 py-1.5 text-end">{small(v) ? <span className="text-muted-foreground">–</span> : <Amount v={v} />}</td>)}
                <td className="px-2 py-1.5 text-end font-semibold">{small(sum) ? <span className="text-muted-foreground">–</span> : <Amount v={sum} />}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      {list.length > FEW && <button type="button" onClick={() => setAll(!all)} className="text-xs font-semibold text-primary hover:underline">{all ? say("Show fewer") : say("Show all {n}", { n: list.length })}</button>}
      <p className="text-[10px] text-muted-foreground">{say("Dollar coins are USDT, USDC and the like, counted as dollars. From its price: what the coins you held gained or lost while you held them. From futures: what your futures on that coin gave or took, before fees.")}</p>
    </section>
  );
}

// ── the side: accounts, and how exact it is ─────────────────────────────────
function Accounts({ data }: { data: BalanceData }) {
  const accounts = useNow(data.accounts), unpriced = [...new Set(accounts.flatMap(a => a.unpriced))], has = (...names: string[]) => accounts.some(a => names.includes(a.exchange));
  return (
    <div className="space-y-1 rounded-xl border border-border bg-card p-3">
      <p className={heading}>{say("Where it is")}</p>
      {withMoney(accounts).sort((a, b) => b.total - a.total).map(a => (
        <div key={a.id} className="flex items-baseline justify-between gap-3 rounded py-1 text-xs hover:bg-muted/50" {...hover(() => (
          <TipBox title={accountName(a)} lines={[{ name: say("Coins"), value: a.coins.length }, { name: say("Worth now"), value: <Money v={a.total} />, strong: true }]}>
            <BarRows most={6} paint="var(--series-1)" show={v => <Money v={v} />} rows={a.coins.filter(c => Math.abs(c.usd) >= 0.01 * dollar).sort((x, y) => y.usd - x.usd).map(c => ({ key: c.coin, name: c.coin, coin: c.coin, v: c.usd }))} />
          </TipBox>
        ))}>
          <span className="min-w-0"><span className="block truncate font-medium">{accountName(a)}</span><span className="text-[10px] text-muted-foreground">{say("Read {time}", { time: when(a.readAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</span></span>
          <Money v={a.total} className="font-semibold" />
        </div>
      ))}
      {unpriced.length > 0 && <p className="text-[10px] text-muted-foreground">{say("No price found, so not counted: {coins}", { coins: unpriced.slice(0, 8).join(", ") })}</p>}
      {has("bybit", "bitget") && <p className="text-[10px] text-muted-foreground">{say("For Bybit and Bitget, money in funding or savings wallets is not included.")}</p>}
      {has("okx", "kucoin") && <p className="text-[10px] text-muted-foreground">{say("For OKX and KuCoin, money in Earn is not included.")}</p>}
    </div>
  );
}

/** What was checked, in plain words, so the customer can trust the numbers and see what is missing. */
function HowExact({ data, exact: e }: { data: BalanceData; exact: Exact }) {
  const c = data.change, moved = c ? c.in + c.out + Math.abs(futuresOf(c)) + Math.abs(c.price) + Math.abs(c.cost) + Math.abs(c.other) : 0;
  const part = c && moved >= dollar ? Math.abs(c.other) / moved : 0;
  const check = (good: boolean | null, title: string, text: ReactNode, tip?: TipLine[]) => (
    <div className="flex gap-2 text-xs" {...(tip ? hover(() => <TipBox title={title} lines={tip} />) : {})}>
      {good ? <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : good === null ? <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> : <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
      <span><b className="font-semibold">{title}</b><span className="block text-muted-foreground">{text}</span></span>
    </div>
  );
  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
      <p className={heading}>{say("How exact is this?")}</p>
      {e.built ? check(true, say("Every day since {day}", { day: fullDay(e.built) }), say("Worked out from your own trades, fees, funding, deposits and withdrawals, and from today's balance on Binance."))
        : check(true, say("Read since {day}", { day: fullDay(e.since) }), say("Each day is the balance your exchange gave us."))}
      {c && (part < 0.005 ? check(true, say("Everything is explained"), say("The reasons add up to the change, with nothing left over in these dates."))
        : check(false, say("Not explained: {amount}", { amount: amtSum(Math.abs(c.other)) }), data.accounts.some(a => a.exchange === "bybit" || a.exchange === "bitget") ? say("Deposits and withdrawals on Bybit and Bitget are not read, so they show up here.") : say("No record explains this part. It is shown on its own, never hidden in the other reasons.")))}
      {e.proof && check(e.proof.percent >= 99, say("Futures match Binance: {n}%", { n: e.proof.percent }), say("The total of all your futures records since {day}, against the balance Binance shows.", { day: fullDay(e.proof.since) }),
        [{ name: say("Moved in all"), value: <Money v={e.proof.moved} /> }, { name: say("Difference"), value: <Money v={e.proof.off} />, strong: true }])}
      {check(null, e.built ? say("Older days are left out") : say("Before that day"), whyText(e))}
      <Link href="/health" className="block text-xs font-semibold text-primary hover:underline">{say("See everything that was read")}</Link>
    </div>
  );
}
