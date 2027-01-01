import { useEffect, useMemo, type MouseEvent, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { BringBalance } from "@/components/Balance";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Coins, Scale } from "lucide-react";
import { Amount } from "@/components/Amount";
import { BoxPicker } from "@/components/BoxPicker";
import { CashAside, CashFigures, CashTip, tradedIn, useCash, type Cash } from "@/components/CashDays";
import { CoinLogo } from "@/components/CoinLogo";
import DayList from "@/components/DayList";
import { hover } from "@/components/FollowTip";
import { Figure, PageHead, Panel, Switch } from "@/components/Panel";
import { SortButton, ariaSort, useSort } from "@/components/SortHead";
import { SourceScope, Sourced } from "@/components/Sourced";
import { LatestTrades } from "@/components/LatestTrades";
import { Fig, Inside, TipBox, TradeTip, TradesTip, type TipLine } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { KINDS, colourOf, isPlain, says, shareOf, sumOf, type Box, type DayEntry, type Kind, type Show, type Sum } from "@/lib/calendar-days";
import { address, leave, leftAt, type Place, type View } from "@/lib/calendar-place";
import { useCalendarBox } from "@/lib/results-options";
import { useCalendarText } from "@/lib/calendar-text";
import { coinPage } from "@/lib/coins";
import { cellAmt, dayAmt, dayFit, inCoins, LEAST, tintedShort } from "@/lib/currency";
import { sumsBy } from "@/lib/explore";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import type { ReportTrade } from "@/lib/report";
import { say, percent as sign, withoutBalance } from "@/lib/say";
import { sorted } from "@/lib/sort";
import { oneOf } from "@/lib/use-kept";
import type { Unit } from "@/lib/source";
import { heat, most } from "@/lib/heat";
import { useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/**
 * The calendar: how each day, week, month and year went. One picker sets the number in every box, from the trades or from the money
 * that came in and went out (lib/calendar-days.ts), and the colour always belongs to that number: green made money or brought it in,
 * red lost, paid or took it out, one neutral colour for what is neither good nor bad. The stronger the colour, the more against the rest in view.
 * It opens on the year, every day with its result. The figures of the whole time stand above the calendar, its coins and its winning
 * and losing days beside it (under a year, which takes the whole width), and under
 * a month or a year its days one by one, with their habits and notes. A hover
 * box tells only what is not on the page already: fees, the best and the toughest trade, the coins behind a result.
 * Every view reads the same days (GET /api/tba/calendar-year, or components/CashDays.tsx), so the totals always agree. The view is in the address
 * and kept on this device (lib/calendar-place.ts), so the page comes back the way it was left.
 */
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
/** The same two inks where the box behind them has the neutral colour. */
const onHeat = (n: number) => (n > 0 ? "text-[color:var(--up-900)] dark:text-[color:var(--up-200)]" : "text-[color:var(--down-700)] dark:text-[color:var(--down-200)]");
const many = (n: number) => say("[n|# trade|# trades]", { n });
const percent = (part: number, all: number) => sign(Math.round((part / all) * 100));

/** The number in each box, the group it comes from, and the money that moved for the second group. */
interface Look { kind: Kind; show: Show; cash: Cash | null }
/** `money` writes an amount for the room there is. */
function said({ show }: Look, s: Sum, money: (n: number) => string): string {
  if (show === "trades" || show === "entries") return s.trades.toLocaleString("en-US");
  return show === "winRate" ? percent(s.wins, s.trades) : money(show === "avg" ? s.net / s.trades : s[show]);
}
/** Colours the boxes of one view against each other. */
function painter({ show }: Look, inView: Sum[]): (s: Sum) => ReturnType<typeof heat> {
  const numbers = inView.map(s => colourOf(show, s)), biggest = most(numbers), share = shareOf(show, numbers);
  return s => (isPlain(show) ? { className: "heat-plain", style: { "--heat": share(colourOf(show, s)).toFixed(3) } as CSSProperties } : heat(colourOf(show, s), biggest));
}
const inkOf = ({ show }: Look, s: Sum) => (isPlain(show) ? "text-foreground" : tone(colourOf(show, s)));
/** How many trades or entries, or the result where that number is shown large already. `ink` is for a coloured box. */
const Small = ({ look, sum, ink = tone }: { look: Look; sum: Sum; ink?: (n: number) => string }) =>
  look.show === "trades" || look.show === "entries" ? <Num className={ink(sum.net)}>{cellAmt(sum.net, 10)}</Num> : <>{look.kind === "pnl" ? many(sum.trades) : sum.trades > 0 && say("[n|# entry|# entries]", { n: sum.trades })}</>;
/** The small notes of a month or a year: its trades and win rate, and the result in the place of the one that is shown large already. */
const Notes = ({ look, sum, className }: { look: Look; sum: Sum; className: string }) => (
  <p className={className}><span className="truncate"><Small look={look} sum={sum} />{"\u00a0"}</span>{look.kind === "pnl" && (look.show === "winRate" ? <Amount v={sum.net} className="font-medium" /> : <Num>{percent(sum.wins, sum.trades)}</Num>)}</p>
);
/** Where a click on a day and on a week leads: to its trades, its entries or its balance. */
const placeOf = ({ kind, show }: Look, from: string, to: string) => kind === "pnl" ? (from === to ? `/day/${from}` : `/reports?from=${from}&to=${to}`)
  : `${show === "made" || show === "change" || show === "end" ? "/assets" : "/payments"}?from=${from}&to=${to}`;
/** Said of a month or a year without cash flow. */
const nothing = ({ kind, show }: Look) => (kind === "pnl" ? null : show === "made" || show === "change" || show === "end" ? say("Not known yet") : say("Nothing moved"));
const hintOf = (look: Look, day: boolean) => (look.kind === "pnl" ? (day ? say("Click to open the day") : say("Click to open its report")) : say("Click to look closer"));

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
  const { t } = useI18n(), tx = useCalendarText(), names = useNames(), [, navigate] = useLocation();
  const search = new URLSearchParams(useSearch()), today = localToday(), thisYear = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1;
  const asked = search.get("view"), y = Number(search.get("y")), m = Number(search.get("m")), week = search.get("d");
  // An address says what to show. Without one, the calendar is as it was left.
  const left = asked ? null : leftAt(today) ?? { view: "year" as const, y: thisYear, m: thisMonth };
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

  // A link to one of the groups, as the ones in Review have, shows its result unless another number of it was chosen.
  const [kept, setBox] = useCalendarBox(), of = oneOf(KINDS)(search.get("of")), box: Box = of && !kept.startsWith(of) ? `${of}:net` : kept;
  useEffect(() => setBox(box), [box, setBox]);
  const choose = (b: Box) => { setBox(b); if (of) go(view); };
  const [kind, show] = box.split(":") as [Kind, Show];

  // The all-years view reads from the first year with trades, at least the last three, so there is something to compare.
  const first = useQuery<{ year: number | null }>({ queryKey: ["tba-first-year"], queryFn: () => getJson("/api/tba/first-year") });
  const money = useCash(kind === "cash", thisYear);
  const firstYear = Math.max(2009, Math.min(first.data?.year ?? thisYear, thisYear - 2, Number(money.cash?.days[0]?.date.slice(0, 4) ?? thisYear)));
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
  const needed = view !== "years" ? [year] : first.data ? years : [];
  const results = useQueries({ queries: needed.map(n => ({ queryKey: ["tba-calendar-year", n], queryFn: (): Promise<YearData> => getJson(`/api/tba/calendar-year?year=${n}`) })) });
  const isError = (kind === "cash" && money.isError) || results.some(r => r.isError) || (view === "years" && first.isError);
  const isLoading = !isError && ((kind === "cash" && !money.cash) || results.some(r => r.isLoading) || (view === "years" && first.isLoading));
  const have = results.map(r => r.dataUpdatedAt).join() + needed.join();
  const cash = useMemo<Cash | null>(() => money.cash && { ...money.cash, traded: results.flatMap(r => r.data?.days ?? []) }, [have, money.cash]); // eslint-disable-line react-hooks/exhaustive-deps
  const look: Look = { kind, show, cash };
  /** The days that have something to say in their box. */
  const byDate = useMemo(() => new Map((kind === "cash" ? cash?.days ?? [] : results.flatMap(r => r.data?.days ?? [])).filter(d => says(kind, show, d)).map(d => [d.date, d])), [have, kind, show, cash]); // eslint-disable-line react-hooks/exhaustive-deps

  const choice = "cursor-pointer rounded bg-transparent px-1 py-1 text-sm font-semibold tabular-nums hover:bg-muted";
  const shared = { byDate, names, today, look, toDay: (d: string) => go(view, Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1) };
  return (
    <div className="space-y-4 pb-10">
      <PageHead icon={CalendarDays} title={t("nav.calendar")} question={tx("question")} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 max-w-full max-sm:flex-wrap items-center gap-x-2 gap-y-1 text-sm"><span aria-hidden className="font-medium">{say("Show in each box")}</span><BoxPicker value={box} onChange={choose} /></div>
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
      </div>

      {isLoading ? <Skeleton className="h-96 rounded-xl" /> : isError ? (
        <div className="space-y-3 rounded-xl border border-border p-6 text-sm">
          <p>{tx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => { if (first.isError) void first.refetch(); if (kind === "cash") money.refetch(); results.forEach(r => void r.refetch()); }}>{tx("retry")}</Button>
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

function Whole({ from, to, days, averages, best, worst, bestName, worstName, empty, toDay, look, list, wide, children }: Pick<Shared, "toDay" | "look"> & {
  /** The days one by one under the calendar. */ list?: boolean; /** The calendar takes the whole width. */ wide?: boolean; from: string; to: string; days: DayEntry[]; averages: Averages; best: Peak | null; worst: Peak | null; bestName: string; worstName: string; empty: string; children: ReactNode;
}) {
  const { kind, cash } = look, moved = useMemo(() => cash?.days.filter(d => d.date >= from && d.date <= to) ?? [], [cash, from, to]);
  if (kind === "cash" && cash) {
    const traded = tradedIn(cash, from, to), beside = !wide && cash.entries.some(e => e.day >= from && e.day <= to);
    return (
      <>
        {moved.length || traded.trades ? <CashFigures sum={sumOf(moved)} traded={traded} from={from} to={to} since={cash.days.find(d => d.cash!.end != null)?.date} />
          : <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">{cash.days.length ? say("Nothing came in or went out in this time.") : <>{withoutBalance() ?? say("Connect your exchange to see how your money moves.")} <BringBalance /></>}</p>}
        <div className={cn("grid items-start gap-4", beside && "xl:grid-cols-[minmax(0,1fr)_19rem]")}>
          <div className="min-w-0 space-y-3">{children}<Legend look={look} />{wide && <div className="grid items-start gap-3 lg:grid-cols-2"><CashAside cash={cash} from={from} to={to} /></div>}</div>
          {beside && <aside className="min-w-0 space-y-3"><CashAside cash={cash} from={from} to={to} /></aside>}
        </div>
      </>
    );
  }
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
      <div className={cn("grid items-start gap-4", sum.trades > 0 && !wide && "xl:grid-cols-[minmax(0,1fr)_19rem]")}>
        <div className="min-w-0 space-y-3">
          {children}<Legend look={look} />{wide && sum.trades > 0 && <Aside wide from={from} to={to} days={days} />}{list && sum.trades > 0 && <DayList key={from} from={from} to={to} />}
        </div>
        {sum.trades > 0 && !wide && <Aside from={from} to={to} days={days} />}
      </div>
    </SourceScope>
  );
}

/** What the colours of the chosen number stand for, from its low end to its high end. */
function Legend({ look: { kind, show } }: { look: Look }) {
  const tx = useCalendarText(), box = (way: string) => (at: number) => <span key={at} className={cn("h-3 w-3 rounded-sm", way, "heat-solid")} style={{ "--heat": at } as CSSProperties} />;
  const paid = show === "fees" || show === "out", twoWays = !isPlain(show) && !paid && show !== "in";
  const [low, high] = show === "winRate" ? [percent(0, 1), percent(1, 1)] : show === "end" ? [say("Lowest"), say("Highest")] : !twoWays ? [say("Less"), say("More")]
    : show === "change" ? [say("Went down"), say("Went up")] : kind === "cash" && show === "net" ? [say("More went out"), say("More came in")] : [tx("loss"), tx("profit")];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1">{low} {twoWays && <>{[1, 0.5, 0.1].map(box("heat-down"))}<span className="h-3 w-3 rounded-sm bg-muted" /></>}{[0.1, 0.5, 1].map(box(isPlain(show) ? "heat-plain" : paid ? "heat-down" : "heat-up"))} {high}</span>
      <span>{twoWays && <>{kind === "pnl" ? tx("legendStrength") : say("Stronger color = bigger amount.")} </>}{kind === "pnl" && <>{show === "net" || show === "avg" ? tx("afterFees") : say("By the day each trade was opened.")}{show !== "winRate" && <> {say("The percentages are win rates.")}</>}</>}</span>
    </div>
  );
}

const COLUMNS = ["coin", "trades", "net"] as const;
function Aside({ from, to, days, wide }: { from: string; to: string; days: DayEntry[]; wide?: boolean }) {
  const { trades, from: since, isError, refetch } = useTrades(from, to);
  const [sort, setSort] = useSort<(typeof COLUMNS)[number]>("tb_sort_calendar", COLUMNS, { key: "net", down: true });
  const rows = useMemo(() => [...sumsBy(trades ?? [], t => t.coin)].map(([coin, s]) => ({ coin, ...s })), [trades]);
  const list = sorted(rows, sort.key === "coin" ? r => r.coin : r => r[sort.key as "trades" | "net"], sort.down), biggest = most(rows.map(r => r.net));
  const head = (key: (typeof COLUMNS)[number], label: string) => <th className={cn("px-1 pb-1 font-medium", key === "coin" ? "text-start" : "text-end")} aria-sort={ariaSort(sort, key)}><SortButton id={key} label={label} sort={sort} onSort={setSort} names={key === "coin"} /></th>;
  return (
    <aside className={cn("min-w-0", wide ? "grid items-start gap-3 lg:grid-cols-2" : "space-y-3")}>
      <Panel folds icon={Coins} title={say("Coins")} aside={<Link href={`/reports?from=${from}&to=${to}`} className="inline-flex items-center gap-0.5 text-xs text-primary hover:underline">{say("Open the report")}<ArrowUpRight className="h-3 w-3 rtl:-scale-x-100" /></Link>}>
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
    <Panel folds icon={Scale} title={say("Winning and losing days")}>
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

function DayTip({ date, names, entry, look }: { date: string; names: Names; entry?: DayEntry; look: Look }) {
  return look.cash && look.kind === "cash" ? <CashTip title={names.day(date)} cash={look.cash} from={date} to={date} sum={sumOf(look.cash.days.filter(d => d.date === date))} hint={hintOf(look, true)} /> : <TradesDay {...{ date, names, entry }} />;
}
function TradesDay({ date, names, entry }: { date: string; names: Names; entry?: DayEntry }) {
  const { trades } = useTrades(date, date), hint = say("Click to open the day"), habits = trades?.filter(t => t.habit) ?? [];
  if (trades?.length === 1) return <TradeTip t={trades[0]} hint={hint} />;
  return (
    <TipBox title={names.day(date)} hint={hint} lines={[
      // A square of the year has room for a short amount only, or for none.
      ...(entry ? [{ name: say("Net P&L"), value: <Amount v={entry.netPnl} /> }, { name: say("Trades"), value: <Num>{entry.tradeCount}</Num> }, { name: say("Win rate"), value: <Num>{percent(entry.winCount, entry.tradeCount)}</Num> }] : []),
      !!trades && { name: say("Fees"), value: <Amount v={-trades.reduce((a, t) => a + t.fees, 0)} /> }, ...edges(trades ?? [], true),
      habits.length > 0 && { name: say("With a habit"), value: <Num>{habits.length}</Num> }]}>
      {trades && <Inside trades={trades} skip={["time", "side"]} />}
    </TipBox>
  );
}
/** `seen`: the figures that stand on the page already. */
function PeriodTip({ look, title, from, to, sum, seen, lines = [], hint }: { look: Look; title: ReactNode; from: string; to: string; sum: Sum; seen: ("net" | "trades" | "winRate")[]; lines?: (TipLine | false | null)[]; hint?: string }) {
  if (look.kind === "cash") return look.cash && <CashTip title={title} cash={look.cash} from={from} to={to} sum={sumOf(look.cash.days.filter(d => d.date >= from && d.date <= to))} hint={hint} />;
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
interface Shared { byDate: Map<string, DayEntry>; names: Names; today: string; toDay: (d: string) => void; look: Look }
const inMonth = (byDate: Shared["byDate"], y: number, m: number) => [...byDate.values()].filter(d => d.date.startsWith(`${y}-${pad(m + 1)}`));

/** An amount for a box of the month. On a phone, and in Bitcoin or gold, it stands without the currency's sign, which the figures above the calendar carry. */
const boxAmt = (room: number) => (n: number) => (window.innerWidth < 768 || inCoins() ? dayAmt(n, ROOM) : cellAmt(n, room));

function MonthView({ year, month, toDay, look, byDate, names, today }: Shared & { year: number; month: number }) {
  const tx = useCalendarText(), open = useOpen(), { from, to } = monthEnds(year, month);
  const days = useMemo(() => inMonth(byDate, year, month), [byDate, year, month]), sum = sumOf(days), paint = painter(look, days.map(d => sumOf([d])));
  const peak = (d: DayEntry | null): Peak | null => d && { name: names.short(d.date), net: d.netPnl, href: `/day/${d.date}`, tip: () => <DayTip look={look} date={d.date} names={names} /> };
  const best = top(days, d => d.netPnl, 1), worst = top(days, d => d.netPnl, -1);
  const box = "flex h-14 min-w-0 flex-col justify-between rounded-lg border p-1 sm:h-[5.25rem] sm:p-2", head = "-mx-0.5 truncate py-1 text-center text-[10px] font-medium text-muted-foreground sm:text-xs";
  return (
    <Whole list {...{ toDay, look }} from={from} to={to} days={days} averages={{ each: say("Average day"), v: sum.net / sum.days, part: say("Average trade"), w: sum.net / sum.trades }}
      bestName={tx("bestDay")} worstName={tx("worstDay")} best={peak(best)} worst={worst === best ? null : peak(worst)} empty={tx("noTradesMonth")}>
      <div className="@container rounded-xl border border-border bg-card p-1.5 sm:p-3">
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.5rem] gap-1 @xl:grid-cols-[repeat(7,minmax(0,1fr))_5.75rem]">
          {names.weekShort.map((w, i) => <div key={i} className={head}>{w}</div>)}<div className={head}>{tx("week")}</div>
          {weeksOf(year, month).flatMap(w => {
            const ws = sumOf(w.own.map(d => byDate.get(d))), made = said(look, ws, boxAmt(8));
            const total = (
              <>
                <span className="text-[10px] text-muted-foreground sm:text-xs"><Num>{w.n}</Num></span>
                {ws.days > 0 && <span className="min-w-0"><Num className={cn("block truncate text-[9px] font-bold @xl:text-sm", dayFit(made), inkOf(look, ws))}>{made}</Num><span className="hidden truncate text-[10px] text-muted-foreground @xl:block"><Small look={look} sum={ws} /></span></span>}
              </>
            );
            return [...w.days.map((d, i) => {
              if (d == null) return <div key={`${w.n}-${i}`} />;
              const date = `${from.slice(0, 8)}${pad(d)}`, e = byDate.get(date), hot = e && paint(sumOf([e])), now = date === today, quiet = hot ? "text-foreground/85" : "text-muted-foreground", amount = e ? said(look, sumOf([e]), boxAmt(10)) : "";
              const number = <span className={cn("text-[10px] font-medium sm:text-xs", now ? "font-bold text-primary" : quiet)}>{d}</span>;
              if (date > today && !e) return <div key={date} className={cn(box, "border-transparent bg-muted/30")}>{number}</div>;
              return (
                <a key={date} {...open(placeOf(look, date, date))} {...(e && hover(() => <DayTip look={look} date={date} names={names} />))} aria-label={`${names.day(date)} · ${tx("openDay")}`} style={hot?.style}
                  className={cn(box, "transition hover:ring-2 hover:ring-primary/50", hot ? cn(hot.className, "border-transparent") : "border-border/60 hover:bg-muted/40", now && "ring-2 ring-primary")}>
                  <span className="flex items-baseline justify-between gap-1">{number}{e && look.kind === "pnl" && e.tradeCount > 1 && look.show !== "winRate" && <Num className={cn("hidden text-[10px] @2xl:inline", quiet)}>{percent(e.winCount, e.tradeCount)}</Num>}</span>
                  {e && (
                    <span className="min-w-0">
                      <Num className={cn("block truncate text-[9px] font-bold leading-tight @lg:text-[11px] @3xl:text-sm", dayFit(amount))}>{amount}</Num>
                      <span className={cn("hidden truncate text-[10px] @2xl:block", look.show !== "trades" && look.show !== "entries" && quiet)}><Small look={look} sum={sumOf([e])} ink={onHeat} /></span>
                    </span>
                  )}
                </a>
              );
            }), ws.days > 0
              ? <a key={`w${w.n}`} {...open(placeOf(look, w.from, w.to))} {...hover(() => <PeriodTip look={look} title={names.range(w.from, w.to)} from={w.from} to={w.to} sum={ws} seen={["net", "trades"]} hint={hintOf(look, false)} />)}
                className={cn(box, "border-transparent bg-muted/60 transition hover:ring-2 hover:ring-primary/50")}>{total}</a>
              : <div key={`w${w.n}`} className={cn(box, "border-transparent bg-muted/30")}>{total}</div>];
          })}
        </div>
      </div>
    </Whole>
  );
}

/** The characters a day of the year has room for at the usual size. */
const ROOM = 5;
function YearView({ year, toDay, look, byDate, names, today, onMonth }: Shared & { year: number; onMonth: (m: number) => void }) {
  const tx = useCalendarText(), open = useOpen();
  const days = useMemo(() => [...byDate.values()].filter(d => d.date.startsWith(`${year}-`)), [byDate, year]), sum = sumOf(days), paint = painter(look, days.map(d => sumOf([d])));
  const months = names.monthLong.map((name, m) => { const own = inMonth(byDate, year, m); return { m, name, own, sum: sumOf(own), ...monthEnds(year, m) }; }), traded = months.filter(x => x.sum.days);
  const tip = (x: (typeof months)[number]) => () => <PeriodTip look={look} title={`${x.name} ${year}`} from={x.from} to={x.to} sum={x.sum} seen={["net", "trades", "winRate"]} hint={tx("openMonth", { m: x.name })} lines={peaks([tx("bestDay"), tx("worstDay")], x.own.map(d => ({ name: names.short(d.date), net: d.netPnl })))} />;
  const peak = (x: (typeof months)[number] | null): Peak | null => x && { name: x.name, net: x.sum.net, href: address({ view: "month", y: year, m: x.m }), tip: tip(x) };
  const best = top(traded, x => x.sum.net, 1), worst = top(traded, x => x.sum.net, -1), tiny = "whitespace-nowrap text-center text-[8px] text-muted-foreground @[18rem]:text-[10px]";
  // A day and a week are the same small box: its number, and what it made or lost when the card has room for that.
  const box = "flex min-w-0 aspect-square flex-col justify-between overflow-hidden rounded-[3px] @[18rem]:aspect-[7/6] @[18rem]:rounded-md @[18rem]:p-[3px]";
  const inside = (n: number, sum?: Sum, quiet?: string) => {
    const amount = sum ? said(look, sum, v => dayAmt(v, ROOM)) : "";
    return <>
      <span className={cn("hidden text-[9px] leading-none @[18rem]:block", quiet)}>{n}</span>
      {amount && <Num className={cn("hidden whitespace-nowrap text-center font-bold leading-none tracking-tight @[18rem]:block",
        amount.length > ROOM ? "-mx-[3px] text-[8px] max-md:text-[9px]! @[20rem]:text-[9px] @[26rem]:text-[11px]" : "text-[10px] @[20rem]:text-[11px] @[21rem]:text-xs @[21rem]:leading-none")}>{amount}</Num>}
    </>;
  };
  return (
    <Whole list wide {...{ toDay, look }} from={`${year}-01-01`} to={`${year}-12-31`} days={days} averages={{ each: say("Average month"), v: sum.net / traded.length, part: say("Average day"), w: sum.net / sum.days }}
      bestName={tx("bestMonth")} worstName={tx("worstMonth")} best={peak(best)} worst={worst === best ? null : peak(worst)} empty={tx("noTradesYear", { y: year })}>
      <div className="@container">
        <div className="grid grid-cols-2 gap-2 @4xl:grid-cols-3 @4xl:gap-3 @[92rem]:grid-cols-4">
          {months.map(x => (
            <div key={x.m} className="@container space-y-1 rounded-xl border border-border bg-card p-2">
              <button type="button" onClick={() => onMonth(x.m)} aria-label={tx("openMonth", { m: x.name })} {...(x.sum.days ? hover(tip(x)) : {})}
                className="flex w-full flex-wrap items-baseline justify-between gap-x-1 rounded px-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="truncate text-sm font-semibold hover:text-primary">{x.name}</span>
                {x.sum.days > 0 && <Num className={cn("ms-auto text-xs font-semibold @[18rem]:text-sm", inkOf(look, x.sum))}>{said(look, x.sum, tintedShort)}</Num>}
              </button>
              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_1.35rem] gap-[2px] @[18rem]:grid-cols-8 @[18rem]:gap-[3px]">
                {names.weekNarrow.map((w, i) => <span key={i} className={tiny}>{w}</span>)}<span className={cn(tiny, "self-end")}>{tx("wk")}</span>
                {weeksOf(year, x.m).flatMap(w => {
                  const ws = sumOf(w.own.map(d => byDate.get(d)));
                  return [...w.days.map((d, i) => {
                    if (d == null) return <span key={`${w.n}-${i}`} />;
                    const date = `${x.from.slice(0, 8)}${pad(d)}`, e = byDate.get(date), hot = e && paint(sumOf([e])), now = date === today, quiet = now ? "font-bold text-primary" : hot ? "text-foreground/85" : "text-muted-foreground";
                    if (date > today && !e) return <span key={date} className={cn(box, "bg-muted/30")}>{inside(d, undefined, quiet)}</span>;
                    return (
                      // On a phone the squares are too small to hit one by one, so a tap opens the month.
                      <a key={date} {...open(placeOf(look, date, date))} {...(e && hover(() => <DayTip look={look} date={date} names={names} entry={e} />))} aria-label={names.day(date)} style={hot?.style}
                        onClickCapture={ev => { if (window.innerWidth < 768) { ev.preventDefault(); ev.stopPropagation(); onMonth(x.m); } }}
                        className={cn(box, "hover:ring-2 hover:ring-primary/60", hot ? cn(hot.className, "heat-day") : e ? "bg-muted-foreground/25" : "bg-muted/70", now && "ring-2 ring-primary")}>{inside(d, e && sumOf([e]), quiet)}</a>
                    );
                  }), ws.days > 0
                    ? <a key={`w${w.n}`} {...open(placeOf(look, w.from, w.to))} {...hover(() => <PeriodTip look={look} title={`${tx("weekN", { n: w.n })} · ${names.range(w.from, w.to)}`} from={w.from} to={w.to} sum={ws} seen={[]} hint={hintOf(look, false)} />)}
                      data-dense="" className={cn(box, "aspect-auto items-center justify-center tabular-nums hover:ring-1 hover:ring-primary @[18rem]:items-stretch @[18rem]:justify-between @[18rem]:border @[18rem]:border-border @[18rem]:p-[2px]", inkOf(look, ws))}>
                        <span className="text-[8px] font-bold leading-none @[18rem]:hidden">{w.n}</span>{inside(w.n, ws, "text-muted-foreground")}</a>
                    : <span key={`w${w.n}`} className={cn(box, "aspect-auto items-center justify-center tabular-nums text-muted-foreground @[18rem]:items-start @[18rem]:justify-between")}><span className="text-[8px] leading-none @[18rem]:text-[9px]">{w.n}</span></span>];
                })}
              </div>
              {x.sum.days > 0 ? <Notes look={look} sum={x.sum} className="flex items-center justify-between gap-1 px-1 text-[10px] text-muted-foreground" /> : <p className="px-1 text-[10px] text-muted-foreground">{nothing(look) ?? tx("none")}</p>}
            </div>
          ))}
        </div>
      </div>
    </Whole>
  );
}

/** Every year as one card of twelve months, coloured the same way as days. */
function YearsView({ years, toDay, look, byDate, names, today, onYear, onMonth }: Shared & { years: number[]; onYear: (y: number) => void; onMonth: (y: number, m: number) => void }) {
  const tx = useCalendarText(), days = useMemo(() => [...byDate.values()], [byDate]), sum = sumOf(days);
  const cards = years.map(y => ({ y, sum: sumOf(days.filter(d => d.date.startsWith(`${y}-`))), months: names.monthLong.map((_, m) => sumOf(inMonth(byDate, y, m))) }));
  const paint = painter(look, cards.flatMap(c => c.months.filter(s => s.days))), traded = cards.filter(c => c.sum.days), months = cards.reduce((a, c) => a + c.months.filter(s => s.days).length, 0);
  const tip = (c: (typeof cards)[number]) => () => <PeriodTip look={look} title={<Num>{c.y}</Num>} from={`${c.y}-01-01`} to={`${c.y}-12-31`} sum={c.sum} seen={["net", "trades", "winRate"]} hint={say("Click to open it")} lines={peaks([tx("bestMonth"), tx("worstMonth")], c.months.flatMap((s, m) => (s.trades ? [{ name: names.monthLong[m], net: s.net }] : [])))} />;
  const peak = (c: (typeof cards)[number] | null): Peak | null => c && { name: String(c.y), net: c.sum.net, href: address({ view: "year", y: c.y, m: 0 }), tip: tip(c) };
  const best = top(traded, c => c.sum.net, 1), worst = top(traded, c => c.sum.net, -1), several = traded.length > 1;
  // One year of trades has nothing to stand out from: its months do.
  const own = traded.flatMap(c => c.months.flatMap((s, m) => (s.trades ? [{ y: c.y, m, s }] : []))), good = top(own, x => x.s.net, 1), hard = top(own, x => x.s.net, -1);
  const month = (x: (typeof own)[number] | null): Peak | null => x && { name: `${names.monthLong[x.m]} ${x.y}`, net: x.s.net, href: address({ view: "month", y: x.y, m: x.m }), tip: () => <PeriodTip look={look} title={`${names.monthLong[x.m]} ${x.y}`} {...monthEnds(x.y, x.m)} sum={x.s} seen={["net"]} hint={say("Click to open it")} /> };
  return (
    <Whole {...{ toDay, look }} from={`${years[years.length - 1]}-01-01`} to={`${years[0]}-12-31`} days={days} empty={say("No trades yet.")}
      averages={several ? { each: say("Average year"), v: sum.net / traded.length, part: say("Average month"), w: sum.net / months } : { each: say("Average month"), v: sum.net / months, part: say("Average day"), w: sum.net / sum.days }}
      bestName={several ? say("Best year") : tx("bestMonth")} worstName={several ? say("Toughest year") : tx("worstMonth")} best={several ? peak(best) : month(good)} worst={several ? (worst === best ? null : peak(worst)) : hard === good ? null : month(hard)}>
      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
          {cards.map(c => (
            <div key={c.y} className="space-y-2 rounded-xl border border-border bg-card p-3">
              <button type="button" onClick={() => onYear(c.y)} aria-label={say("Open {x}", { x: c.y })} {...(c.sum.days ? hover(tip(c)) : {})}
                className="flex w-full items-baseline justify-between gap-2 rounded px-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Num className="text-lg font-bold hover:text-primary">{c.y}</Num>{c.sum.days > 0 && <Num className={cn("text-sm font-semibold", inkOf(look, c.sum))}>{said(look, c.sum, tintedShort)}</Num>}
              </button>
              <div className="grid grid-cols-4 gap-1">
                {c.months.map((s, m) => {
                  const hot = s.days > 0 && paint(s), ends = monthEnds(c.y, m), name = `${names.monthLong[m]} ${c.y}`;
                  return (
                    <button key={m} type="button" onClick={() => onMonth(c.y, m)} aria-label={tx("openMonth", { m: name })} style={hot ? hot.style : undefined}
                      {...(s.days ? hover(() => <PeriodTip look={look} title={name} {...ends} sum={s} seen={["net"]} hint={say("Click to open it")} />) : {})}
                      className={cn("min-w-0 rounded-md px-1 py-1.5 text-center hover:ring-2 hover:ring-primary/60", hot ? hot.className : "bg-muted/50", today.startsWith(ends.from.slice(0, 7)) && "ring-2 ring-primary")}>
                      <span className={cn("block truncate text-[10px]", hot ? "text-foreground/85" : "text-muted-foreground")}>{names.monthShort[m]}</span>
                      <Num className="block truncate text-[11px] font-semibold">{s.days ? said(look, s, n => cellAmt(n, 8)) : "\u00a0"}</Num>
                    </button>
                  );
                })}
              </div>
              {c.sum.days > 0 ? <Notes look={look} sum={c.sum} className="flex items-center justify-between gap-1 px-1 text-[11px] text-muted-foreground" /> : <p className="px-1 text-[11px] text-muted-foreground">{nothing(look) ?? tx("none")}</p>}
            </div>
          ))}
        </div>
      </div>
    </Whole>
  );
}
