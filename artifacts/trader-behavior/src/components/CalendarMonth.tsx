import { useMemo, type MouseEvent, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Amount } from "@/components/Amount";
import type { Cash } from "@/components/CashDays";
import { hover } from "@/components/FollowTip";
import { Inside, TipBox, TradeTip, TradesTip, type TipLine } from "@/components/Tips";
import { colourOf, isPlain, pad, shareOf, sumOf, weeksOf, type DayEntry, type Kind, type Show, type Sum } from "@/lib/calendar-days";
import { useCalendarText } from "@/lib/calendar-text";
import { cellAmt, dayAmt, dayFit, inCoins, LEAST } from "@/lib/currency";
import { heat, most } from "@/lib/heat";
import { useI18n } from "@/lib/i18n";
import type { ReportTrade } from "@/lib/report";
import { say, percent as sign } from "@/lib/say";
import { useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/**
 * One month of the calendar, and what its boxes share with the year and the years (pages/Calendar.tsx).
 */

export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const monthEnds = (y: number, m: number) => ({ from: `${y}-${pad(m + 1)}-01`, to: new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10) });
export const Num = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const tone = (n: number) => (Math.abs(n) < LEAST ? "text-muted-foreground" : n > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400");
/** The same two inks where the box behind them has the neutral colour. */
const onHeat = (n: number) => (n > 0 ? "text-[color:var(--up-900)] dark:text-[color:var(--up-200)]" : "text-[color:var(--down-700)] dark:text-[color:var(--down-200)]");
export const many = (n: number) => say("[n|# trade|# trades]", { n });
export const percent = (part: number, all: number) => sign(Math.round((part / all) * 100));

/** The number in each box, the group it comes from, and the money that moved for the second group. */
export interface Look { kind: Kind; show: Show; cash: Cash | null }
/** `money` writes an amount for the room there is. */
export function said({ show }: Look, s: Sum, money: (n: number) => string): string {
  if (show === "trades" || show === "entries") return s.trades.toLocaleString("en-US");
  return show === "winRate" ? percent(s.wins, s.trades) : money(show === "avg" ? s.net / s.trades : s[show]);
}
/** Colours the boxes of one view against each other. */
export function painter({ show }: Look, inView: Sum[]): (s: Sum) => ReturnType<typeof heat> {
  const numbers = inView.map(s => colourOf(show, s)), biggest = most(numbers), share = shareOf(show, numbers);
  return s => (isPlain(show) ? { className: "heat-plain", style: { "--heat": share(colourOf(show, s)).toFixed(3) } as CSSProperties } : heat(colourOf(show, s), biggest));
}
export const inkOf = ({ show }: Look, s: Sum) => (isPlain(show) ? "text-foreground" : tone(colourOf(show, s)));
/** How many trades or entries, or the result where that number is shown large already. `ink` is for a coloured box. */
export const Small = ({ look, sum, ink = tone }: { look: Look; sum: Sum; ink?: (n: number) => string }) =>
  look.show === "trades" || look.show === "entries" ? <Num className={ink(sum.net)}>{cellAmt(sum.net, 10)}</Num> : <>{look.kind === "pnl" ? many(sum.trades) : sum.trades > 0 && say("[n|# entry|# entries]", { n: sum.trades })}</>;
/** Where a click on a day and on a week leads: to its trades, its entries or its balance. */
export const placeOf = ({ kind, show }: Look, from: string, to: string) => kind === "pnl" ? (from === to ? `/day/${from}` : `/reports?from=${from}&to=${to}`)
  : `${show === "made" || show === "change" || show === "end" ? "/assets" : "/payments"}?from=${from}&to=${to}`;
export const hintOf = (look: Look, day: boolean) => (look.kind === "pnl" ? (day ? say("Click to open the day") : say("Click to open its report")) : say("Click to look closer"));

export const top = <T,>(list: T[], of: (x: T) => number, way: 1 | -1): T | null => list.reduce<T | null>((a, x) => (!a || way * of(x) > way * of(a) ? x : a), null);

export function useNames() {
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
export type Names = ReturnType<typeof useNames>;

// ---- What a hover box adds to what is on the page ----

/** The best and the toughest trade, when there are both. */
export function edges(trades: ReportTrade[], coins = false): (TipLine | false)[] {
  const best = top(trades, t => t.net, 1), worst = top(trades, t => t.net, -1), name = (label: string, t: ReportTrade) => (coins ? <>{label} · <bdi dir="ltr">{t.coin}</bdi></> : label);
  return [!!best && best.net > 0 && { name: name(say("Best trade"), best), value: <Amount v={best.net} /> }, !!worst && worst.net < 0 && { name: name(say("Toughest trade"), worst), value: <Amount v={worst.net} /> }];
}
export function TradesDay({ date, names, entry }: { date: string; names: Names; entry?: DayEntry }) {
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
/** A week, a month or a year of trades. `seen`: the figures that stand on the page already. */
export const TradesPeriod = ({ title, from, to, sum, seen, lines = [], hint }: PeriodProps) => (
  <TradesTip title={title} from={from} to={to} hint={hint} skip={["time", "side"]} lines={[
    !seen.includes("net") && { name: say("Net P&L"), value: <Amount v={sum.net} /> }, !seen.includes("trades") && { name: say("Trades"), value: <Num>{sum.trades}</Num> },
    !seen.includes("winRate") && { name: say("Win rate"), value: <Num>{percent(sum.wins, sum.trades)}</Num> },
    { name: say("Winning days"), value: say("{a} of {b}", { a: sum.up, b: sum.days }) }, { name: say("Fees"), value: <Amount v={-sum.fees} /> }, ...lines.filter((l): l is TipLine => !!l)]} />
);
export interface PeriodProps { title: ReactNode; from: string; to: string; sum: Sum; seen: ("net" | "trades" | "winRate")[]; lines?: (TipLine | false | null)[]; hint?: string }

/** A plain link inside the app, whose own hover box takes the place of the one every link to a day has. */
export function useOpen() {
  const [, navigate] = useLocation(), base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (path: string) => ({
    href: `${base}${path}`, "data-own-tip": "",
    onClick: (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); navigate(path); },
  });
}
export interface Shared { byDate: Map<string, DayEntry>; names: Names; today: string; toDay: (d: string) => void; look: Look }
export const inMonth = (byDate: Shared["byDate"], y: number, m: number) => [...byDate.values()].filter(d => d.date.startsWith(`${y}-${pad(m + 1)}`));

/** The characters a day of the year has room for at the usual size. */
export const ROOM = 5;
/** An amount for a box of the month. On a phone, and in Bitcoin or gold, it stands without the currency's sign, which the figures above the calendar carry. */
const boxAmt = (room: number) => (n: number) => (window.innerWidth < 768 || inCoins() ? dayAmt(n, ROOM) : cellAmt(n, room));

/** What a hover box says of a day and of a week. */
export interface BoxTips { day: (date: string) => ReactNode; week: (from: string, to: string, sum: Sum) => ReactNode }
/** A month's days and weeks. A week is never cut: the days it has in the month beside this one stand in it too, paler, and its total counts all seven. */
export function MonthBoxes({ year, month, look, byDate, names, today, tips }: Omit<Shared, "toDay"> & { year: number; month: number; tips: BoxTips }) {
  const tx = useCalendarText(), open = useOpen(), paint = painter(look, inMonth(byDate, year, month).map(d => sumOf([d])));
  const box = "flex h-14 min-w-0 flex-col justify-between rounded-lg border p-1 sm:h-[5.25rem] sm:p-2", head = "-mx-0.5 truncate py-1 text-center text-[10px] font-medium text-muted-foreground sm:text-xs";
  return (
    <div className="@container rounded-xl border border-border bg-card p-1.5 sm:p-3">
      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.5rem] gap-1 @xl:grid-cols-[repeat(7,minmax(0,1fr))_5.75rem]">
        {names.weekShort.map((w, i) => <div key={i} className={head}>{w}</div>)}<div className={head}>{tx("week")}</div>
        {weeksOf(year, month).flatMap(w => {
          const ws = sumOf(w.days.map(d => byDate.get(d))), made = said(look, ws, boxAmt(8));
          const total = (
            <>
              <span className="text-[10px] text-muted-foreground sm:text-xs"><Num>{w.n}</Num></span>
              {ws.days > 0 && <span className="min-w-0"><Num className={cn("block truncate text-[9px] font-bold @xl:text-sm", dayFit(made), inkOf(look, ws))}>{made}</Num><span className="hidden truncate text-[10px] text-muted-foreground @xl:block"><Small look={look} sum={ws} /></span></span>}
            </>
          );
          return [...w.days.map(date => {
            const e = byDate.get(date), other = Number(date.slice(5, 7)) - 1 !== month, pale = other && "opacity-60 hover:opacity-100 focus-visible:opacity-100", hot = e && paint(sumOf([e])), now = date === today, quiet = hot ? "text-foreground/85" : "text-muted-foreground", amount = e ? said(look, sumOf([e]), boxAmt(10)) : "";
            const number = <span className={cn("text-[10px] font-medium sm:text-xs", now ? "font-bold text-primary" : quiet)}>{other ? <><span className="@xl:hidden">{Number(date.slice(8))}</span><span className="hidden @xl:inline">{names.short(date)}</span></> : Number(date.slice(8))}</span>;
            if (date > today && !e) return <div key={date} className={cn(box, "border-transparent bg-muted/30", other && "opacity-50")}>{number}</div>;
            return (
              <a key={date} {...open(placeOf(look, date, date))} {...(e && hover(() => tips.day(date)))} aria-label={`${names.day(date)} · ${tx("openDay")}`} style={hot?.style}
                className={cn(box, "transition hover:ring-2 hover:ring-primary/50", hot ? cn(hot.className, "border-transparent") : "border-border/60 hover:bg-muted/40", now && "ring-2 ring-primary", pale)}>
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
            ? <a key={`w${w.n}`} {...open(placeOf(look, w.from, w.to))} {...hover(() => tips.week(w.from, w.to, ws))}
              className={cn(box, "border-transparent bg-muted/60 transition hover:ring-2 hover:ring-primary/50")}>{total}</a>
            : <div key={`w${w.n}`} className={cn(box, "border-transparent bg-muted/30")}>{total}</div>];
        })}
      </div>
    </div>
  );
}
