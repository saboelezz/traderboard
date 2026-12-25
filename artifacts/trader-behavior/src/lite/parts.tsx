import { useMemo, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight } from "lucide-react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Amount } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import DateChooser from "@/components/DateChooser";
import { Fill } from "@/components/Fill";
import { CURSOR, tipOf } from "@/components/FollowTip";
import { useSetView } from "@/components/layout/ViewSwitch";
import { TipBox } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { slotName, tick } from "@/lib/chart-names";
import { coinTitle } from "@/lib/coin-names";
import { datesOf, named, type DateKey, type DateRange } from "@/lib/dates";
import type { ReportTrade } from "@/lib/report";
import type { ReviewData } from "@/lib/review-data";
import { spansOf, type Span } from "@/lib/review-parts";
import { useReviewText } from "@/lib/review-text";
import { say, when } from "@/lib/say";
import { mainHabit, TRY } from "@/lib/try-rule";
import { cn } from "@/lib/utils";

/**
 * What the pages of Lite are made of (lib/view.ts). They show the same numbers as Advanced, from the same addresses,
 * but one big number, one simple chart and plain words: no ranges, ratios or trading terms.
 */
export const CARD = "min-w-0 rounded-2xl border border-border bg-card p-5 md:p-6";
export const LINK = "inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline";
export const More = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className={LINK}>{children}<ArrowRight aria-hidden className="h-4 w-4 rtl:rotate-180" /></Link>;

/** The dates every page of Lite starts with. */
export const LITE_START: DateKey = "month";
const QUICK = [["today", "Today"], ["last7", "7 days"], ["month", "This month"], ["lastMonth", "Last month"]] as const satisfies readonly (readonly [DateKey, string])[];
/** The page's name, and its dates: four to choose at once, any others from the calendar. */
export function LiteHead({ title, dates, onDates, children }: { title: string; dates?: DateRange; onDates?: (r: DateRange) => void; children?: ReactNode }) {
  const other = !!dates && !QUICK.some(([k]) => k === dates.preset);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
      <div className="flex flex-wrap items-center gap-2">
        {dates && onDates && <>
          <div className="seg text-sm" role="group" aria-label={say("Dates")}>
            {QUICK.map(([k, name]) => <button key={k} type="button" aria-pressed={dates.preset === k} onClick={() => onDates(datesOf(k))} className={cn("px-4 py-1.5 font-semibold", dates.preset !== k && "text-muted-foreground")}>{say(name)}</button>)}
          </div>
          <DateChooser value={dates} onChange={onDates} arrows={false} name={other ? undefined : say("Other dates")} />
        </>}
        {children}
      </div>
    </div>
  );
}

/** The start of a sentence about these dates. */
export const inDates = (r: DateRange): string => (r.preset === "today" ? say("Today") : r.preset === "last7" ? say("In the last 7 days") : r.preset === "month" ? say("This month") : r.preset === "lastMonth" ? say("Last month") : say("In these dates"));
/** What the dates gave, as the words above the big number. */
export const madeText = (r: DateRange, net: number): string => (net < 0 ? say("{when} you are down, after fees", { when: inDates(r) }) : say("{when} you made, after fees", { when: inDates(r) }));

/** The one number a page is about. */
export const Big = ({ label, children, note }: { label: ReactNode; children: ReactNode; note?: ReactNode }) => (
  <div className="min-w-0">
    <p className="text-[15px] text-muted-foreground">{label}</p>
    <p className="mt-0.5 text-[clamp(2.25rem,4.2vw,3.5rem)] font-bold leading-[1.1] [overflow-wrap:anywhere]">{children}</p>
    {note && <p className="mt-1.5 text-base">{note}</p>}
  </div>
);
export function Fact({ label, value, note, href }: { label: string; value: ReactNode; note?: ReactNode; href?: string }) {
  const box = "block min-w-0 rounded-xl bg-muted/60 px-4 py-3.5", inside = (
    <>
      <span className="block text-sm text-muted-foreground">{label}</span>
      <span className="mt-0.5 block text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{value}</span>
      {note && <span className="mt-0.5 block text-[13px] text-muted-foreground">{note}</span>}
    </>
  );
  return href ? <Link href={href} className={cn(box, "transition-colors hover:bg-muted")}>{inside}</Link> : <div className={box}>{inside}</div>;
}

/** How the days went: one bar each, up for a gain and down for a loss. Longer dates are drawn in weeks or months. A click opens the day, or those dates. */
export function DayBars({ data, onDates }: { data: ReviewData; onDates: (r: DateRange) => void }) {
  const [, go] = useLocation(), { step, spans } = useMemo(() => spansOf(data.days, data.to), [data]);
  if (spans.length < 2) return null;
  const open = (e: { activeTooltipIndex?: number } | null) => { const s = spans[e?.activeTooltipIndex ?? -1]; if (s?.finished) { if (step === "day") go(`/day/${s.from}`); else onDates(named(s.from, s.to)); } };
  return (
    <div dir="ltr" className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={spans} margin={{ top: 4, right: 4, bottom: 0, left: 4 }} className="cursor-pointer" onClick={open}>
          <XAxis dataKey="from" tickFormatter={(d: string) => tick(step, d)} tick={{ fontSize: 13, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={36} />
          <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.6} />
          <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<Span>(s => (
            <TipBox title={slotName(step, s)} hint={!s.finished ? undefined : step === "day" ? say("Click to open the day") : say("Click to see these dates")}
              lines={s.finished ? [{ name: say("Trades"), value: s.finished }, { name: say("Result after fees"), value: <Amount v={s.net} />, strong: true }] : [{ name: say("Trades"), value: 0 }]} />
          ))} />
          <Bar dataKey="net" maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false}>{spans.map(s => <Cell key={s.from} fill={s.net >= 0 ? "var(--up-600)" : "var(--down-600)"} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Trades as anyone would say them: the coin, when, and what it gave. */
export const TradeLines = ({ trades }: { trades: ReportTrade[] }) => (
  <ul className="divide-y divide-border/70">
    {trades.map(t => (
      <li key={t.id}>
        <Link href={`/trade/${t.id}`} className="-mx-3 flex items-center gap-3.5 rounded-lg px-3 py-3 hover:bg-muted/50">
          <CoinLogo symbol={t.symbol} size={32} />
          <span className="min-w-0 flex-1">
            <bdi className="block truncate font-semibold">{coinTitle(t.coin)}</bdi>
            <span className="block text-[13px] text-muted-foreground">{when(t.at, { month: "short", day: "numeric", ...(t.day.slice(0, 4) !== String(new Date().getFullYear()) && { year: "numeric" }), hour: "2-digit", minute: "2-digit" })}</span>
          </span>
          <Amount v={t.net} className="shrink-0 text-lg font-bold" />
        </Link>
      </li>
    ))}
  </ul>
);

/**
 * The habit with the most to gain, as a rule to try. `data`: the last 90 days, so the advice is about now and has enough trades behind it.
 * `big`: on its own page, with the money the habit took as the big number.
 */
export function OneThing({ data, big = false }: { data: ReviewData; big?: boolean }) {
  const rx = useReviewText(), main = mainHabit(data);
  if (!main) return (
    <div>
      <p className="text-sm text-muted-foreground">{say("Your habits")}</p>
      <h2 className="mt-1 text-xl font-bold leading-snug">{say("No costly habit in the last 90 days. Well done.")}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{say("Keep doing what worked, and write a short note on your trading days.")}</p>
    </div>
  );
  return (
    <div>
      <p className="text-sm text-muted-foreground">{say("One thing to work on")}</p>
      <h2 className={cn("mt-1 font-bold leading-snug", big ? "text-2xl" : "text-xl")}>{TRY[main.id](main)}</h2>
      {big && main.net < 0 && <p className="mt-4 text-[clamp(2.25rem,4.2vw,3.5rem)] font-bold leading-[1.1]"><Amount v={main.net} /></p>}
      <p className={cn("text-[15px] leading-relaxed", big ? "mt-1" : "mt-2")}>{main.net < 0
        ? big ? say("{habit} took this in the last 90 days, over [n|# trade|# trades].", { habit: rx(main.id), n: main.trades })
        : <Fill text={say("{habit} took {a} in the last 90 days, over [n|# trade|# trades].", { n: main.trades })} parts={{ habit: rx(main.id), a: <Amount v={main.net} className="font-bold" /> }} />
        : <>{rx(main.id)}: {say("[n|# trade|# trades]", { n: main.trades })}</>}</p>
    </div>
  );
}

/** A coin with its logo, as the name of a ShareBar. The logo stands beside the line, so the name and its note share one baseline. */
export const CoinLabel = ({ coin, name = coinTitle(coin) }: { coin: string; name?: string }) => <span className="relative inline-block ps-[30px]"><CoinLogo symbol={coin} size={22} className="absolute start-0 top-1/2 -translate-y-1/2" /><bdi className="text-[15px] font-semibold">{name}</bdi></span>;

/** At the end of every page of Lite: the way to everything else. */
export function MoreInAdvanced({ children }: { children: ReactNode }) {
  const set = useSetView();
  return (
    <p className="pt-1 text-center text-sm text-muted-foreground">{children}{" "}
      <button type="button" onClick={() => { set("advanced"); window.scrollTo({ top: 0 }); }} className={cn(LINK, "whitespace-nowrap")}>{say("Open this page in Advanced")}<ArrowRight aria-hidden className="h-4 w-4 rtl:rotate-180" /></button>
    </p>
  );
}

export const LoadFailed = ({ onRetry }: { onRetry: () => void }) => (
  <div role="alert" className={cn(CARD, "flex flex-wrap items-center gap-3 text-[15px]")}><p className="flex-1">{say("This could not be loaded.")}</p><Button size="sm" variant="outline" onClick={onRetry}>{say("Try again")}</Button></div>
);
