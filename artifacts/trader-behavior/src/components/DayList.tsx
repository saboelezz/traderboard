import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ListOrdered } from "lucide-react";
import { Amount } from "@/components/Amount";
import { hover } from "@/components/FollowTip";
import { Liquidated } from "@/components/MoneyMoves";
import { Panel, TD, TH } from "@/components/Panel";
import { ariaSort, SortButton, useSort } from "@/components/SortHead";
import { TradesTip } from "@/components/Tips";
import { amt, withMinus } from "@/lib/currency";
import { useI18n } from "@/lib/i18n";
import { press } from "@/lib/press";
import { useDayNames, useReviewData, type DayRow, type PatternId } from "@/lib/review-data";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { say } from "@/lib/say";
import { sorted } from "@/lib/sort";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/** The trading days under the calendar, one on each line: the result, the habits that showed and what was noted. */

const Ltr = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;

function NoteText({ day }: { day: DayRow }) {
  const rx = useReviewText(), { t } = useI18n();
  if (!day.noted) return <span className="text-muted-foreground">{rx("noNote")}</span>;
  const parts = [
    day.mood && `${rx("mood")}: ${t(`dayview.${day.mood}`)}`,
    day.sleep && `${rx("sleep")}: ${t(`dayview.${day.sleep}`)}`,
    day.planFollowed != null && `${rx("plan")}: ${rx(day.planFollowed ? "yes" : "no")}`,
  ].filter(Boolean);
  return <span>{parts.join(" · ")}</span>;
}

function HabitBadges({ ids }: { ids: PatternId[] }) {
  const rx = useReviewText();
  if (ids.length === 0) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {ids.map(id => <span key={id} title={rx(id)} className="rounded bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-700 dark:text-amber-300">{rx(`short_${id}` as ReviewKey)}</span>)}
    </span>
  );
}

/** A long period lists some days first; the rest on request. */
const FIRST = 10;
export default function DayList({ from, to }: { from: string; to: string }) {
  const { data } = useReviewData({ from, to });
  const [, go] = useLocation(), rx = useReviewText(), f = useDayNames(), [more, setMore] = useState(false);
  const [sort, setSort] = useSort("tb_review_days", ["date", "net", "trades", "fees", "habits"] as const, { key: "date", down: true });
  if (!data?.days.length) return null;
  const value = (d: DayRow) => ({ date: d.date, net: d.finished > 0 ? d.net : null, trades: d.finished, fees: d.fees, habits: d.patterns.length })[sort.key];
  const all = sorted(data.days, value, sort.down), days = more ? all : all.slice(0, FIRST);
  const head = (id: typeof sort.key, label: string, start?: boolean) => <th aria-sort={ariaSort(sort, id)} className={cn(TH, start ? "text-start" : "text-end")}><SortButton id={id} label={label} sort={sort} onSort={setSort} /></th>;
  return (
    <Panel icon={ListOrdered} title={say("All days")} aside={all.length > FIRST && <button type="button" onClick={() => setMore(!more)} className="text-sm text-primary hover:underline">{more ? say("Show fewer") : say("Show all {n} days", { n: all.length })}</button>}>
      <div className="-mx-4 overflow-x-auto">
        <table ref={cards} className="cards w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              {head("date", rx("colDate"), true)}{head("net", rx("colResult"))}{head("trades", rx("colTrades"))}{head("fees", rx("colFees"))}{head("habits", rx("colStoodOut"), true)}
              <th className={cn(TH, "text-start")}>{rx("colNote")}</th>
            </tr>
          </thead>
          <tbody>
            {days.map(d => (
              <tr key={d.date} className="border-b border-border/60 last:border-0 hover:bg-muted/30" {...hover(() => <TradesTip title={f.full(d.date)} from={d.date} to={d.date} hint={say("Click to open the day")} />)} {...press(() => go(`/day/${d.date}`))}>
                <td className={cn(TD, "card-lead whitespace-nowrap")}><Link href={`/day/${d.date}`} className="font-medium text-primary hover:underline">{f.day(d.date)}</Link></td>
                <td className={cn(TD, "card-net whitespace-nowrap text-end font-semibold")}>{d.finished > 0 ? <Amount v={d.net} /> : "–"}</td>
                <td className={cn(TD, "whitespace-nowrap text-end")}><Ltr>{d.finished}</Ltr><span className="block text-[11px] leading-4 text-muted-foreground">{rx("colWonLost")} <Ltr>{d.wins} / {d.losses}</Ltr>{d.trades > d.finished && <> · {say("Still open: {n}", { n: d.trades - d.finished })}</>}</span></td>
                <td className={cn(TD, "whitespace-nowrap text-end text-muted-foreground")}>{d.patterns.includes("liquidated") && <Liquidated className="me-1" />}<Ltr>{withMinus(-d.fees, amt(Math.abs(d.fees)))}</Ltr></td>
                <td className={cn(TD, "card-wide")}><HabitBadges ids={d.patterns.filter(x => x !== "liquidated")} /></td>
                <td className={cn(TD, "card-wide text-xs")}><NoteText day={d} /></td>
                <td className="card-sub md:hidden">{say("Trades: {n}", { n: d.finished })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
