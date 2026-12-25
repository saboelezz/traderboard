import { useEffect, useMemo, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronLeft, ChevronRight, Coins, Scale } from "lucide-react";
import { Amount } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import DayList from "@/components/DayList";
import { hover } from "@/components/FollowTip";
import { Figure, Panel, Switch } from "@/components/Panel";
import { ProfitLossHead } from "@/components/ProfitLoss";
import { SortButton, ariaSort, useSort } from "@/components/SortHead";
import { SourceScope, Sourced } from "@/components/Sourced";
import { LatestTrades } from "@/components/LatestTrades";
import { Fig, Inside, TipBox, TradeTip, TradesTip, type TipLine } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { address, leave, leftAt, type Place, type View } from "@/lib/calendar-place";
import { useCalendarText } from "@/lib/calendar-text";
import { coinPage } from "@/lib/coins";
import { cellAmt, LEAST, tintedShort } from "@/lib/currency";
import { sumsBy } from "@/lib/explore";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import type { ReportTrade } from "@/lib/report";
import { say, percent as sign } from "@/lib/say";
import { sorted } from "@/lib/sort";
import type { Unit } from "@/lib/source";
import { useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/**
 * Profit & Loss, as a calendar: how each day, week, month and year went. One colour rule in every view: green made money, red lost it,
 * and the stronger the colour the bigger the result against the biggest one in view.
 * The figures of the whole time stand above the calendar, its coins and its winning and losing days beside it, and under
 * a month or a year its days one by one, with their habits and notes. A hover
 * box tells only what is not on the page already: fees, the best and the toughest trade, the coins behind a result.
 * Every view reads the same days (GET /api/tba/calendar-year), so the totals always agree. The view is in the address
 * and kept on this device (lib/calendar-place.ts), so the page comes back the way it was left.
 */
interface DayEntry { date: string; netPnl: number; fees?: number; tradeCount: number; winCount: number; volume?: number }
interface YearData { days: DayEntry[] }

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const ms = (d: string) => Date.parse(d + "T00:00:00Z");
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** Week of the year, counting the (possibly partial) week of 1 January as week 1. Weeks start on Sunday. */
const weekNo = (d: string) => {
  const jan1 = Date.UTC(Number(d.slice(0, 4)), 0, 1);
  return Math.floor(((ms(d) - jan1) / DAY_MS + new Date(jan1).getUTCDay()) / 7) + 1;
};
const monthEnds = (y: number, m: number) => ({ from: `${y}-${pad(m + 1)}-01`, to: iso(Date.UTC(y, m + 1, 0)) });
const Num = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const tone = (n: number) => (Math.abs(n) < LEAST ? "text-muted-foreground" : n > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400");
const many = (n: number) => say("[n|# trade|# trades]", { n });
const percent = (part: number, all: number) => sign(Math.round((part / all) * 100));

/** `up` and `down` count the days that made and lost money. */
interface Sum { net: number; fees: number; trades: number; wins: number; days: number; up: number; down: number }
function sumOf(days: (DayEntry | undefined)[]): Sum {
  const s: Sum = { net: 0, fees: 0, trades: 0, wins: 0, days: 0, up: 0, down: 0 };
  for (const d of days) {
    if (!d?.tradeCount) continue;
    s.net += d.netPnl; s.fees += d.fees ?? 0; s.trades += d.tradeCount; s.wins += d.winCount; s.days++;
    if (d.netPnl > 0) s.up++; else if (d.netPnl < 0) s.down++;
  }
  return s;
}
/** The colour of a result. The root lets small results show beside one very big day. */
function heat(net: number, most: number): { className: string; style: CSSProperties } | null {
  if (Math.abs(net) < LEAST) return null;
  return { className: net > 0 ? "heat-up" : "heat-down", style: { "--heat": Math.min(1, Math.sqrt(Math.abs(net) / (most || 1))).toFixed(3) } as CSSProperties };
}
const most = (nets: number[]) => nets.reduce((a, n) => Math.max(a, Math.abs(n)), 0);
const top = <T,>(list: T[], of: (x: T) => number, way: 1 | -1): T | null => list.reduce<T | null>((a, x) => (!a || way * of(x) > way * of(a) ? x : a), null);

/** A month's weeks, Sunday first, as rows of 7 day numbers (null outside the month). `from` and `to` stay inside the month, so the weeks add up to it. */
function weeksOf(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay(), count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => {
    const days = cells.slice(i * 7, i * 7 + 7), own = days.filter((d): d is number => d != null).map(d => `${year}-${pad(month + 1)}-${pad(d)}`);
    return { days, own, from: own[0], to: own[own.length - 1], n: weekNo(own[0]) };
  });
}

function useNames() {
  const { lang } = useI18n();
  return useMemo(() => {
    const loc = `${lang}-u-nu-latn`;
    const of = (options: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat(loc, { ...options, timeZone: "UTC" }); return (d: string) => f.format(new Date(d + "T12:00:00Z")); };
    const months = (month: "long" | "short") => Array.from({ length: 12 }, (_, i) => of({ month })(`2026-${pad(i + 1)}-15`));
    const week = (weekday: "short" | "narrow") => Array.from({ length: 7 }, (_, i) => of({ weekday })(`2023-01-0${1 + i}`));
    const short = of({ day: "numeric", month: "short" });
    return {
      monthLong: months("long"), monthShort: months("short"), weekShort: week("short"), weekNarrow: week("narrow"),
      day: of({ weekday: "long", day: "numeric", month: "long" }), short, range: (a: string, b: string) => (a === b ? short(a) : `${short(a)} – ${short(b)}`),
    };
  }, [lang]);
}
type Names = ReturnType<typeof useNames>;

export default function Calendar() {
  const tx = useCalendarText(), names = useNames(), [, navigate] = useLocation();
  const search = new URLSearchParams(useSearch()), today = localToday(), thisYear = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1;
  const asked = search.get("view"), y = Number(search.get("y")), m = Number(search.get("m")), week = search.get("d");
  // An address says what to show. Without one, the calendar is as it was left.
  const left = asked ? null : leftAt(today);
  // There was a view of one week once: its links open the month.
  const old = asked === "week" && week && /^\d{4}-\d\d-\d\d$/.test(week) ? week : null;
  const { view, y: year, m: month }: Place = left ?? {
    view: asked === "years" || asked === "year" ? asked : "month",
    y: old ? Number(old.slice(0, 4)) : Number.isInteger(y) && y >= 2009 && y <= thisYear + 1 ? y : thisYear,
    m: old ? Number(old.slice(5, 7)) - 1 : Number.isInteger(m) && m >= 1 && m <= 12 ? m - 1 : thisMonth,
  };
  useEffect(() => leave({ view, y: year, m: month }, today), [view, year, month, today]);

  const go = (v: View, toYear = year, toMonth = month) => navigate(address({ view: v, y: toYear, m: toMonth }), { replace: true });
  const step = (dir: 1 | -1) => { if (view === "year") return go(view, year + dir); const at = year * 12 + month + dir; go(view, Math.floor(at / 12), at % 12); };

  // The all-years view reads from the first year with trades, at least the last three, so there is something to compare.
  const first = useQuery<{ year: number | null }>({ queryKey: ["tba-first-year"], queryFn: () => getJson("/api/tba/first-year") });
  const firstYear = Math.max(2009, Math.min(first.data?.year ?? thisYear, thisYear - 2));
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
  const needed = view !== "years" ? [year] : first.data ? years : [];
  const results = useQueries({ queries: needed.map(n => ({ queryKey: ["tba-calendar-year", n], queryFn: (): Promise<YearData> => getJson(`/api/tba/calendar-year?year=${n}`) })) });
  const isLoading = results.some(r => r.isLoading) || (view === "years" && first.isLoading), isError = results.some(r => r.isError) || (view === "years" && first.isError);
  const have = results.map(r => r.dataUpdatedAt).join() + needed.join();
  const byDate = useMemo(() => new Map(results.flatMap(r => r.data?.days ?? []).filter(d => d.tradeCount > 0).map(d => [d.date, d])), [have]); // eslint-disable-line react-hooks/exhaustive-deps

  const choice = "cursor-pointer rounded bg-transparent px-1 py-1 text-sm font-semibold tabular-nums hover:bg-muted";
  const shared = { byDate, names, today, toDay: (d: string) => go(view, Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1) };
  return (
    <div className="space-y-4 pb-10">
      <ProfitLossHead question={tx("question")}>
        <div className="flex flex-wrap items-center gap-2">
          <Switch value={view} onChange={v => go(v)} label={say("What the calendar shows")} options={[["month", tx("month")], ["year", tx("year")], ["years", say("All years")]]} />
          {view !== "years" && (
            <>
              <div className="flex items-center gap-1 rounded-full border border-border bg-card p-0.5">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => step(-1)} aria-label={tx("prev")}><ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /></Button>
                {view === "month" && <select aria-label={tx("pickMonth")} value={month} onChange={e => go(view, year, Number(e.target.value))} className={choice}>{names.monthLong.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>}
                <select aria-label={tx("pickYear")} value={year} onChange={e => go(view, Number(e.target.value))} className={choice}>
                  {[...new Set([thisYear + 1, ...years, year])].filter(n => n <= thisYear || n === year).sort((a, b) => b - a).map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => step(1)} disabled={view === "year" ? year > thisYear : year > thisYear && month === 11} aria-label={tx("next")}><ChevronRight className="h-4 w-4 rtl:-scale-x-100" /></Button>
              </div>
              <Button variant="outline" size="sm" className="h-8" disabled={year === thisYear && (view === "year" || month === thisMonth)} onClick={() => go(view, thisYear, thisMonth)}>{view === "year" ? say("This year") : say("This month")}</Button>
            </>
          )}
        </div>
      </ProfitLossHead>

      {isLoading ? <Skeleton className="h-96 rounded-xl" /> : isError ? (
        <div className="space-y-3 rounded-xl border border-border p-6 text-sm">
          <p>{tx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => { if (first.isError) void first.refetch(); results.forEach(r => void r.refetch()); }}>{tx("retry")}</Button>
        </div>
      ) : view === "years" ? <YearsView {...shared} years={years} onYear={n => go("year", n)} onMonth={(n, i) => go("month", n, i)} />
        : view === "year" ? <YearView {...shared} year={year} onMonth={i => go("month", year, i)} /> : <MonthView {...shared} year={year} month={month} />}
    </div>
  );
}

// ---- The parts every view has ----

/** A day, month or year that stands out. */
interface Peak { name: string; net: number; href: string; tip: () => ReactNode }
/** One step of the view (a day, a month or a year) and what is averaged under it. */
interface Averages { each: string; v: number; part: string; w: number }

function Whole({ from, to, days, averages, best, worst, bestName, worstName, empty, toDay, list, children }: {
  /** The days one by one under the calendar. */ list?: boolean; from: string; to: string; days: DayEntry[]; averages: Averages; best: Peak | null; worst: Peak | null; bestName: string; worstName: string; empty: string; toDay: Shared["toDay"]; children: ReactNode;
}) {
  const sum = sumOf(days);
  const peak = (label: string, p: Peak | null) => <Figure label={label} value={p ? <Amount v={p.net} /> : "–"} sub={p?.name ?? "\u00a0"} href={p?.href} tip={p?.tip} />;
  return (
    <SourceScope from={from} to={to}>
      {sum.trades > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          <Figure label={say("Net P&L")} term="netPnl" value={<Sourced m="net" name={say("Net P&L")}><Amount v={sum.net} /></Sourced>} sub={<>{say("Fees")}: <Amount v={-sum.fees} /></>} />
          <Figure label={say("Winning days")} value={<Num>{sum.up}</Num>} sub={say("of [n|# trading day|# trading days]", { n: sum.days })} />
          <Figure label={averages.each} value={<Amount v={averages.v} />} sub={<>{averages.part}: <Amount v={averages.w} /></>} />
          <Figure label={say("Win rate")} term="winRate" value={<Sourced m="winRate" name={say("Win rate")}><Num>{percent(sum.wins, sum.trades)}</Num></Sourced>} sub={say("{a} of [b|# trade|# trades]", { a: sum.wins, b: sum.trades })} />
          {peak(bestName, best)}{peak(worstName, worst)}
        </div>
      ) : <LatestTrades dates={{ from, to }} onGo={toDay}><p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">{empty}</p></LatestTrades>}
      <div className={cn("grid items-start gap-4", sum.trades > 0 && "xl:grid-cols-[minmax(0,1fr)_19rem]")}>
        <div className="min-w-0 space-y-3">{children}<Legend />{list && sum.trades > 0 && <DayList key={from} from={from} to={to} />}</div>
        {sum.trades > 0 && <Aside from={from} to={to} days={days} />}
      </div>
    </SourceScope>
  );
}

function Legend() {
  const tx = useCalendarText(), box = (way: "heat-up" | "heat-down") => (at: number) => <span key={at} className={cn("h-3 w-3 rounded-sm", way, "heat-solid")} style={{ "--heat": at } as CSSProperties} />;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1">{tx("loss")} {[1, 0.5, 0.1].map(box("heat-down"))}<span className="h-3 w-3 rounded-sm bg-muted" />{[0.1, 0.5, 1].map(box("heat-up"))} {tx("profit")}</span>
      <span>{tx("legendStrength")} {tx("afterFees")} {say("The percentages are win rates.")}</span>
    </div>
  );
}

const COLUMNS = ["coin", "trades", "net"] as const;
function Aside({ from, to, days }: { from: string; to: string; days: DayEntry[] }) {
  const { trades, from: since, isError, refetch } = useTrades(from, to);
  const [sort, setSort] = useSort<(typeof COLUMNS)[number]>("tb_sort_calendar", COLUMNS, { key: "net", down: true });
  const rows = useMemo(() => [...sumsBy(trades ?? [], t => t.coin)].map(([coin, s]) => ({ coin, ...s })), [trades]);
  const list = sorted(rows, sort.key === "coin" ? r => r.coin : r => r[sort.key as "trades" | "net"], sort.down), biggest = most(rows.map(r => r.net));
  const head = (key: (typeof COLUMNS)[number], label: string) => <th className={cn("px-1 pb-1 font-medium", key === "coin" ? "text-start" : "text-end")} aria-sort={ariaSort(sort, key)}><SortButton id={key} label={label} sort={sort} onSort={setSort} names={key === "coin"} /></th>;
  return (
    <aside className="min-w-0 space-y-3">
      <Panel icon={Coins} title={say("Coins")} aside={<Link href={`/reports?from=${from}&to=${to}`} className="inline-flex items-center gap-0.5 text-xs text-primary hover:underline">{say("Open the report")}<ArrowUpRight className="h-3 w-3 rtl:-scale-x-100" /></Link>}>
        {isError ? <div className="space-y-2 text-sm"><p>{say("The coins could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{say("Try again")}</Button></div> : !trades ? <Skeleton className="h-40 rounded-lg" /> : (
          <div className="max-h-[22rem] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-card text-[11px] text-muted-foreground"><tr>{head("coin", say("Coin"))}{head("trades", say("Trades"))}{head("net", say("Net P&L"))}</tr></thead>
              <tbody>
                {list.map(r => { const tip = hover(() => <CoinTip coin={r.coin} from={from} to={to} trades={trades.filter(t => t.coin === r.coin)} />); return (
                  <tr key={r.coin} {...tip}>
                    <td className="border-t border-border/60 px-1 py-1.5"><Link href={coinPage(r.coin, from, to)} {...tip} className="inline-flex max-w-full items-center gap-1.5 font-medium hover:text-primary hover:underline"><CoinLogo symbol={r.coin} size={18} /><bdi dir="ltr" className="truncate">{r.coin}</bdi></Link></td>
                    <td className="border-t border-border/60 px-1 py-1.5 text-end text-muted-foreground"><Num>{r.trades}</Num></td>
                    <td className="border-t border-border/60 px-1 py-1.5 text-end">
                      <Amount v={r.net} className="font-semibold" />
                      <span aria-hidden className="mt-0.5 flex h-1 justify-end"><span className="h-full rounded-full" style={{ width: `${biggest ? Math.max(3, (Math.abs(r.net) / biggest) * 100) : 0}%`, background: r.net >= 0 ? "var(--up-500)" : "var(--down-500)" }} /></span>
                    </td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
        )}
        {since > from && !!trades && <p className="mt-2 text-xs text-muted-foreground">{say("The coins cover the last ten years.")}</p>}
      </Panel>
      <TwoKinds days={days} trades={trades} />
    </aside>
  );
}
/** What a coin's row does not show. */
const CoinTip = ({ coin, from, to, trades }: { coin: string; from: string; to: string; trades: ReportTrade[] }) => {
  const net = trades.reduce((a, t) => a + t.net, 0), wins = trades.filter(t => t.net > 0).length;
  return trades.length === 1 ? <TradeTip t={trades[0]} hint={say("Click to open this coin's page")} /> : (
    <TipBox title={<span className="flex items-center gap-1.5"><CoinLogo symbol={coin} size={16} /><bdi>{coin}</bdi></span>} hint={say("Click to open this coin's page")} lines={[
      { name: say("Win rate"), value: <Num>{percent(wins, trades.length)}</Num> }, { name: say("Average trade"), value: <Amount v={net / trades.length} /> }, { name: say("Fees"), value: <Amount v={-trades.reduce((a, t) => a + t.fees, 0)} /> }, ...edges(trades)]}>
      {from !== to && <Inside trades={trades} skip={["coin"]} />}
    </TipBox>
  );
};
/** The best and the toughest trade, when there are both. */
function edges(trades: ReportTrade[], coins = false): (TipLine | false)[] {
  const best = top(trades, t => t.net, 1), worst = top(trades, t => t.net, -1), name = (label: string, t: ReportTrade) => (coins ? <>{label} · <bdi dir="ltr">{t.coin}</bdi></> : label);
  return [!!best && best.net > 0 && { name: name(say("Best trade"), best), value: <Amount v={best.net} /> }, !!worst && worst.net < 0 && { name: name(say("Toughest trade"), worst), value: <Amount v={worst.net} /> }];
}

/** The days that made money beside those that lost it: the same trader, and what was different. */
const ENOUGH = 5, APART = 1.25;
function TwoKinds({ days, trades }: { days: DayEntry[]; trades: ReportTrade[] | null }) {
  const kinds = useMemo(() => [days.filter(d => d.netPnl > 0), days.filter(d => d.netPnl < 0)].map(list => {
    const dates = new Set(list.map(d => d.date)), mine = trades?.filter(t => dates.has(t.day)), s = sumOf(list);
    return { ...s, volume: list.reduce((a, d) => a + (d.volume ?? 0), 0), habits: mine?.length ? mine.filter(t => t.habit).length / mine.length : null };
  }), [days, trades]);
  const [up, down] = kinds;
  if (!up.days || !down.days) return null;
  const rows: [string, Unit, (k: typeof up) => number | null][] = [
    [say("Days"), "count", k => k.days], [say("Average day"), "money", k => k.net / k.days], [say("Trades a day"), "ratio", k => k.trades / k.days],
    [say("Win rate"), "pct", k => k.wins / k.trades], [say("Fees a day"), "money", k => -k.fees / k.days], [say("With a habit"), "pct", k => k.habits],
  ];
  const calm = up.trades / up.days, busy = down.trades / down.days, one = (n: number) => n.toFixed(1);
  // What sets the good days apart most, once there are enough days of both kinds.
  const more = [{ by: down.habits != null && up.habits != null && down.habits >= 0.1 ? down.habits / Math.max(up.habits, 0.01) : 0, text: () => say("Your winning days are the disciplined ones: a habit shows in {a} of their trades, against {b} on losing days.", { a: percent(up.habits!, 1), b: percent(down.habits!, 1) }) },
    { by: busy / calm, text: () => say("Your winning days are calmer: {a} trades a day, against {b} on losing days.", { a: one(calm), b: one(busy) }) }].sort((a, b) => b.by - a.by)[0];
  const cell = "border-t border-border/60 px-1 py-1.5 text-end font-medium";
  return (
    <Panel icon={Scale} title={say("Winning and losing days")}>
      <table className="w-full text-sm">
        <thead className="text-[11px] text-muted-foreground"><tr><th /><th className="px-1 pb-1 text-end font-medium">{say("Winning")}</th><th className="px-1 pb-1 text-end font-medium">{say("Losing")}</th></tr></thead>
        <tbody>{rows.map(([name, u, of]) => (
          <tr key={name}><td className="border-t border-border/60 px-1 py-1.5 text-muted-foreground">{name}</td>{kinds.map((k, i) => <td key={i} className={cell}>{u === "ratio" ? <Num>{one(of(k)!)}</Num> : <Fig u={u} v={of(k)} />}</td>)}</tr>
        ))}</tbody>
      </table>
      {up.days >= ENOUGH && down.days >= ENOUGH && more.by >= APART && <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">{more.text()}</p>}
    </Panel>
  );
}

// ---- What a hover box adds to what is on the page ----

function DayTip({ date, names, entry }: { date: string; names: Names; entry?: DayEntry }) {
  const { trades } = useTrades(date, date), hint = say("Click to open the day"), habits = trades?.filter(t => t.habit) ?? [];
  if (trades?.length === 1) return <TradeTip t={trades[0]} hint={hint} />;
  return (
    <TipBox title={names.day(date)} hint={hint} lines={[
      // A square without a number says its result first.
      ...(entry ? [{ name: say("Net P&L"), value: <Amount v={entry.netPnl} /> }, { name: say("Trades"), value: <Num>{entry.tradeCount}</Num> }, { name: say("Win rate"), value: <Num>{percent(entry.winCount, entry.tradeCount)}</Num> }] : []),
      !!trades && { name: say("Fees"), value: <Amount v={-trades.reduce((a, t) => a + t.fees, 0)} /> }, ...edges(trades ?? [], true),
      habits.length > 0 && { name: say("With a habit"), value: <Num>{habits.length}</Num> }]}>
      {trades && <Inside trades={trades} skip={["time", "side"]} />}
    </TipBox>
  );
}
/** `seen`: the figures that stand on the page already. */
function PeriodTip({ title, from, to, sum, seen, lines = [], hint }: { title: ReactNode; from: string; to: string; sum: Sum; seen: ("net" | "trades" | "winRate")[]; lines?: (TipLine | false | null)[]; hint?: string }) {
  return (
    <TradesTip title={title} from={from} to={to} hint={hint} skip={["time", "side"]} lines={[
      !seen.includes("net") && { name: say("Net P&L"), value: <Amount v={sum.net} /> }, !seen.includes("trades") && { name: say("Trades"), value: <Num>{sum.trades}</Num> },
      !seen.includes("winRate") && { name: say("Win rate"), value: <Num>{percent(sum.wins, sum.trades)}</Num> },
      { name: say("Winning days"), value: say("{a} of {b}", { a: sum.up, b: sum.days }) }, { name: say("Fees"), value: <Amount v={-sum.fees} /> }, ...lines.filter((l): l is TipLine => !!l)]} />
  );
}
const peaks = (names: [string, string], list: { name: string; net: number }[]): TipLine[] => {
  const best = top(list, x => x.net, 1), worst = top(list, x => x.net, -1);
  return best && worst && best !== worst ? [{ name: <>{names[0]} · {best.name}</>, value: <Amount v={best.net} /> }, { name: <>{names[1]} · {worst.name}</>, value: <Amount v={worst.net} /> }] : [];
};

/** A plain link inside the app, whose own hover box takes the place of the one every link to a day has. */
function useOpen() {
  const [, navigate] = useLocation(), base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (path: string) => ({
    href: `${base}${path}`, "data-own-tip": "",
    onClick: (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); navigate(path); },
  });
}
interface Shared { byDate: Map<string, DayEntry>; names: Names; today: string; toDay: (d: string) => void }
const inMonth = (byDate: Shared["byDate"], y: number, m: number) => [...byDate.values()].filter(d => d.date.startsWith(`${y}-${pad(m + 1)}`));

function MonthView({ year, month, toDay, byDate, names, today }: Shared & { year: number; month: number }) {
  const tx = useCalendarText(), open = useOpen(), { from, to } = monthEnds(year, month);
  const days = useMemo(() => inMonth(byDate, year, month), [byDate, year, month]), sum = sumOf(days), biggest = most(days.map(d => d.netPnl));
  const peak = (d: DayEntry | null): Peak | null => d && { name: names.short(d.date), net: d.netPnl, href: `/day/${d.date}`, tip: () => <DayTip date={d.date} names={names} /> };
  const best = top(days, d => d.netPnl, 1), worst = top(days, d => d.netPnl, -1);
  const box = "flex h-14 min-w-0 flex-col justify-between rounded-lg border p-1 sm:h-[5.25rem] sm:p-2", head = "truncate py-1 text-center text-[10px] font-medium text-muted-foreground sm:text-xs";
  return (
    <Whole list toDay={toDay} from={from} to={to} days={days} averages={{ each: say("Average day"), v: sum.net / sum.days, part: say("Average trade"), w: sum.net / sum.trades }}
      bestName={tx("bestDay")} worstName={tx("worstDay")} best={peak(best)} worst={worst === best ? null : peak(worst)} empty={tx("noTradesMonth")}>
      <div className="@container rounded-xl border border-border bg-card p-1.5 sm:p-3">
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.5rem] gap-1 @xl:grid-cols-[repeat(7,minmax(0,1fr))_5.75rem]">
          {names.weekShort.map((w, i) => <div key={i} className={head}>{w}</div>)}<div className={head}>{tx("week")}</div>
          {weeksOf(year, month).flatMap(w => {
            const ws = sumOf(w.own.map(d => byDate.get(d)));
            const total = (
              <>
                <span className="text-[10px] text-muted-foreground sm:text-xs"><Num>{w.n}</Num></span>
                {ws.trades > 0 && <span className="min-w-0"><Num className={cn("block truncate text-[9px] font-bold @xl:text-sm", tone(ws.net))}>{cellAmt(ws.net, 8)}</Num><span className="hidden truncate text-[10px] text-muted-foreground @xl:block">{many(ws.trades)}</span></span>}
              </>
            );
            return [...w.days.map((d, i) => {
              if (d == null) return <div key={`${w.n}-${i}`} />;
              const date = `${from.slice(0, 8)}${pad(d)}`, e = byDate.get(date), hot = e && heat(e.netPnl, biggest), now = date === today, quiet = hot ? "text-foreground/85" : "text-muted-foreground";
              const number = <span className={cn("text-[10px] font-medium sm:text-xs", now ? "font-bold text-primary" : quiet)}>{d}</span>;
              if (date > today && !e) return <div key={date} className={cn(box, "border-transparent bg-muted/30")}>{number}</div>;
              return (
                <a key={date} {...open(`/day/${date}`)} {...(e && hover(() => <DayTip date={date} names={names} />))} aria-label={`${names.day(date)} · ${tx("openDay")}`} style={hot?.style}
                  className={cn(box, "transition hover:ring-2 hover:ring-primary/50", hot ? cn(hot.className, "border-transparent") : "border-border/60 hover:bg-muted/40", now && "ring-2 ring-primary")}>
                  <span className="flex items-baseline justify-between gap-1">{number}{e && e.tradeCount > 1 && <Num className={cn("hidden text-[10px] @2xl:inline", quiet)}>{percent(e.winCount, e.tradeCount)}</Num>}</span>
                  {e && (
                    <span className="min-w-0">
                      <Num className="block truncate text-[9px] font-bold leading-tight @lg:text-[11px] @3xl:text-sm">{cellAmt(e.netPnl, 10)}</Num>
                      <span className={cn("hidden truncate text-[10px] @2xl:block", quiet)}>{many(e.tradeCount)}</span>
                    </span>
                  )}
                </a>
              );
            }), ws.trades > 0
              ? <a key={`w${w.n}`} {...open(`/reports?from=${w.from}&to=${w.to}`)} {...hover(() => <PeriodTip title={names.range(w.from, w.to)} from={w.from} to={w.to} sum={ws} seen={["net", "trades"]} hint={say("Click to open its report")} />)}
                className={cn(box, "border-transparent bg-muted/60 transition hover:ring-2 hover:ring-primary/50")}>{total}</a>
              : <div key={`w${w.n}`} className={cn(box, "border-transparent bg-muted/30")}>{total}</div>];
          })}
        </div>
      </div>
    </Whole>
  );
}

function YearView({ year, toDay, byDate, names, today, onMonth }: Shared & { year: number; onMonth: (m: number) => void }) {
  const tx = useCalendarText(), open = useOpen();
  const days = useMemo(() => [...byDate.values()].filter(d => d.date.startsWith(`${year}-`)), [byDate, year]), sum = sumOf(days), biggest = most(days.map(d => d.netPnl));
  const months = names.monthLong.map((name, m) => { const own = inMonth(byDate, year, m); return { m, name, own, sum: sumOf(own), ...monthEnds(year, m) }; }), traded = months.filter(x => x.sum.trades);
  const tip = (x: (typeof months)[number]) => () => <PeriodTip title={`${x.name} ${year}`} from={x.from} to={x.to} sum={x.sum} seen={["net", "trades", "winRate"]} hint={tx("openMonth", { m: x.name })} lines={peaks([tx("bestDay"), tx("worstDay")], x.own.map(d => ({ name: names.short(d.date), net: d.netPnl })))} />;
  const peak = (x: (typeof months)[number] | null): Peak | null => x && { name: x.name, net: x.sum.net, href: address({ view: "month", y: year, m: x.m }), tip: tip(x) };
  const best = top(traded, x => x.sum.net, 1), worst = top(traded, x => x.sum.net, -1), tiny = "text-center text-[8px] text-muted-foreground";
  return (
    <Whole list toDay={toDay} from={`${year}-01-01`} to={`${year}-12-31`} days={days} averages={{ each: say("Average month"), v: sum.net / traded.length, part: say("Average day"), w: sum.net / sum.days }}
      bestName={tx("bestMonth")} worstName={tx("worstMonth")} best={peak(best)} worst={worst === best ? null : peak(worst)} empty={tx("noTradesYear", { y: year })}>
      <div className="@container">
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-4">
          {months.map(x => (
            <div key={x.m} className="space-y-1 rounded-xl border border-border bg-card p-2">
              <button type="button" onClick={() => onMonth(x.m)} aria-label={tx("openMonth", { m: x.name })} {...(x.sum.trades ? hover(tip(x)) : {})}
                className="flex w-full items-baseline justify-between gap-1 rounded px-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="truncate text-sm font-semibold hover:text-primary">{x.name}</span>
                {x.sum.trades > 0 && <Num className={cn("text-xs font-semibold", tone(x.sum.net))}>{tintedShort(x.sum.net)}</Num>}
              </button>
              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_1.35rem] gap-[2px]">
                {names.weekNarrow.map((w, i) => <span key={i} className={tiny}>{w}</span>)}<span className={cn(tiny, "self-end")}>{tx("wk")}</span>
                {weeksOf(year, x.m).flatMap(w => {
                  const ws = sumOf(w.own.map(d => byDate.get(d)));
                  return [...w.days.map((d, i) => {
                    if (d == null) return <span key={`${w.n}-${i}`} className="aspect-square" />;
                    const date = `${x.from.slice(0, 8)}${pad(d)}`, e = byDate.get(date), hot = e && heat(e.netPnl, biggest), look = "block aspect-square rounded-[3px]";
                    if (date > today && !e) return <span key={date} className={cn(look, "bg-muted/30")} />;
                    return (
                      // On a phone the squares are too small to hit one by one, so a tap opens the month.
                      <a key={date} {...open(`/day/${date}`)} {...(e && hover(() => <DayTip date={date} names={names} entry={e} />))} aria-label={names.day(date)} style={hot?.style}
                        onClickCapture={ev => { if (window.innerWidth < 768) { ev.preventDefault(); ev.stopPropagation(); onMonth(x.m); } }}
                        className={cn(look, "hover:ring-2 hover:ring-primary/60", hot ? cn(hot.className, "heat-solid") : e ? "bg-muted-foreground/40" : "bg-muted/70", date === today && "ring-2 ring-primary")} />
                    );
                  }), ws.trades > 0
                    ? <a key={`w${w.n}`} {...open(`/reports?from=${w.from}&to=${w.to}`)} {...hover(() => <PeriodTip title={`${tx("weekN", { n: w.n })} · ${names.range(w.from, w.to)}`} from={w.from} to={w.to} sum={ws} seen={[]} hint={say("Click to open its report")} />)}
                      data-dense="" className={cn("flex items-center justify-center rounded-[3px] text-[8px] font-bold leading-none tabular-nums hover:ring-1 hover:ring-primary", tone(ws.net))}>{w.n}</a>
                    : <span key={`w${w.n}`} className="flex items-center justify-center text-[8px] leading-none tabular-nums text-muted-foreground">{w.n}</span>];
                })}
              </div>
              <p className="flex items-center justify-between gap-1 px-1 text-[10px] text-muted-foreground">
                <span className="truncate">{x.sum.trades ? many(x.sum.trades) : tx("none")}</span>{x.sum.trades > 0 && <Num>{percent(x.sum.wins, x.sum.trades)}</Num>}
              </p>
            </div>
          ))}
        </div>
      </div>
    </Whole>
  );
}

/** Every year as one card of twelve months, coloured the same way as days. */
function YearsView({ years, toDay, byDate, names, today, onYear, onMonth }: Shared & { years: number[]; onYear: (y: number) => void; onMonth: (y: number, m: number) => void }) {
  const tx = useCalendarText(), days = useMemo(() => [...byDate.values()], [byDate]), sum = sumOf(days);
  const cards = years.map(y => ({ y, sum: sumOf(days.filter(d => d.date.startsWith(`${y}-`))), months: names.monthLong.map((_, m) => sumOf(inMonth(byDate, y, m))) }));
  const biggest = most(cards.flatMap(c => c.months.map(s => s.net))), traded = cards.filter(c => c.sum.trades), months = cards.reduce((a, c) => a + c.months.filter(s => s.trades).length, 0);
  const tip = (c: (typeof cards)[number]) => () => <PeriodTip title={<Num>{c.y}</Num>} from={`${c.y}-01-01`} to={`${c.y}-12-31`} sum={c.sum} seen={["net", "trades", "winRate"]} hint={say("Click to open it")} lines={peaks([tx("bestMonth"), tx("worstMonth")], c.months.flatMap((s, m) => (s.trades ? [{ name: names.monthLong[m], net: s.net }] : [])))} />;
  const peak = (c: (typeof cards)[number] | null): Peak | null => c && { name: String(c.y), net: c.sum.net, href: address({ view: "year", y: c.y, m: 0 }), tip: tip(c) };
  const best = top(traded, c => c.sum.net, 1), worst = top(traded, c => c.sum.net, -1), several = traded.length > 1;
  // One year of trades has nothing to stand out from: its months do.
  const own = traded.flatMap(c => c.months.flatMap((s, m) => (s.trades ? [{ y: c.y, m, s }] : []))), good = top(own, x => x.s.net, 1), hard = top(own, x => x.s.net, -1);
  const month = (x: (typeof own)[number] | null): Peak | null => x && { name: `${names.monthLong[x.m]} ${x.y}`, net: x.s.net, href: address({ view: "month", y: x.y, m: x.m }), tip: () => <PeriodTip title={`${names.monthLong[x.m]} ${x.y}`} {...monthEnds(x.y, x.m)} sum={x.s} seen={["net"]} hint={say("Click to open it")} /> };
  return (
    <Whole toDay={toDay} from={`${years[years.length - 1]}-01-01`} to={`${years[0]}-12-31`} days={days} empty={say("No trades yet.")}
      averages={several ? { each: say("Average year"), v: sum.net / traded.length, part: say("Average month"), w: sum.net / months } : { each: say("Average month"), v: sum.net / months, part: say("Average day"), w: sum.net / sum.days }}
      bestName={several ? say("Best year") : tx("bestMonth")} worstName={several ? say("Toughest year") : tx("worstMonth")} best={several ? peak(best) : month(good)} worst={several ? (worst === best ? null : peak(worst)) : hard === good ? null : month(hard)}>
      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
          {cards.map(c => (
            <div key={c.y} className="space-y-2 rounded-xl border border-border bg-card p-3">
              <button type="button" onClick={() => onYear(c.y)} aria-label={say("Open {x}", { x: c.y })} {...(c.sum.trades ? hover(tip(c)) : {})}
                className="flex w-full items-baseline justify-between gap-2 rounded px-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Num className="text-lg font-bold hover:text-primary">{c.y}</Num>{c.sum.trades > 0 && <Num className={cn("text-sm font-semibold", tone(c.sum.net))}>{tintedShort(c.sum.net)}</Num>}
              </button>
              <div className="grid grid-cols-4 gap-1">
                {c.months.map((s, m) => {
                  const hot = heat(s.net, biggest), ends = monthEnds(c.y, m), name = `${names.monthLong[m]} ${c.y}`;
                  return (
                    <button key={m} type="button" onClick={() => onMonth(c.y, m)} aria-label={tx("openMonth", { m: name })} style={hot?.style}
                      {...(s.trades ? hover(() => <PeriodTip title={name} {...ends} sum={s} seen={["net"]} hint={say("Click to open it")} />) : {})}
                      className={cn("min-w-0 rounded-md px-1 py-1.5 text-center hover:ring-2 hover:ring-primary/60", hot ? hot.className : "bg-muted/50", today.startsWith(ends.from.slice(0, 7)) && "ring-2 ring-primary")}>
                      <span className={cn("block truncate text-[10px]", hot ? "text-foreground/85" : "text-muted-foreground")}>{names.monthShort[m]}</span>
                      <Num className="block truncate text-[11px] font-semibold">{s.trades ? cellAmt(s.net, 8) : "\u00a0"}</Num>
                    </button>
                  );
                })}
              </div>
              <p className="flex items-center justify-between gap-1 px-1 text-[11px] text-muted-foreground">
                <span>{c.sum.trades ? many(c.sum.trades) : tx("none")}</span>{c.sum.trades > 0 && <Num>{percent(c.sum.wins, c.sum.trades)}</Num>}
              </p>
            </div>
          ))}
        </div>
      </div>
    </Whole>
  );
}
