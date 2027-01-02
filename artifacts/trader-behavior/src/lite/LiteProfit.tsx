import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Amount } from "@/components/Amount";
import { hover } from "@/components/FollowTip";
import { LatestTrades } from "@/components/LatestTrades";
import { ShareBar } from "@/components/Panel";
import { TradesTip } from "@/components/Tips";
import { Skeleton } from "@/components/ui/skeleton";
import { fit } from "@/lib/add-up";
import { coinPage, perCoin } from "@/lib/coins";
import { cellAmt, dayAmt, dayFit, moneyDec } from "@/lib/currency";
import { addDays, around, localDay, startOf, type DateRange } from "@/lib/dates";
import { heat, most } from "@/lib/heat";
import { useI18n } from "@/lib/i18n";
import type { ReportTrade } from "@/lib/report";
import { useDayNames, useReviewData } from "@/lib/review-data";
import { say, when } from "@/lib/say";
import { MEASURES } from "@/lib/source";
import { useDates } from "@/lib/use-dates";
import { useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";
import { Big, CARD, CoinLabel, LITE_START, LiteHead, LoadFailed, madeText, MoreInAdvanced } from "./parts";

/** Profit & Loss in Lite, for both of its addresses: what came in, what went out, what is left, and a month of days. */
export default function LiteProfit() {
  const { t } = useI18n(), [dates, setDates] = useDates(LITE_START), { trades, isError, refetch } = useTrades(dates.from, dates.to);
  return (
    <div className="space-y-4 pb-10">
      <LiteHead title={t("nav.pnl")} dates={dates} onDates={setDates} />
      {isError ? <LoadFailed onRetry={() => refetch()} /> : !trades ? <Skeleton className="h-72 rounded-2xl" />
        : !trades.length ? <LatestTrades dates={dates} onGo={d => setDates(around(dates, d))}><p className={CARD}>{say("No finished trades in these dates.")}</p></LatestTrades>
        : <div className="grid gap-4 lg:grid-cols-2"><Sum trades={trades} dates={dates} /><Coins trades={trades} dates={dates} /></div>}
      <Month day={dates.to} />
      <MoreInAdvanced>{say("For every line of the statement, and for weeks and years:")}</MoreInAdvanced>
    </div>
  );
}

/** The lines add up as they are shown: the fees are rounded as on the dashboard, and the two above them fit around that. */
function Sum({ trades, dates }: { trades: ReportTrade[]; dates: DateRange }) {
  const of = (m: "won" | "lost" | "fees" | "net") => MEASURES[m].of(MEASURES[m].only?.(trades) ?? trades) ?? 0;
  const k = 10 ** moneyDec(), net = of("net"), fees = Math.round(of("fees") * k) / k, [won, lost] = fit([of("won") * k, of("lost") * k], Math.round(net * k) - Math.round(fees * k)).map(v => v / k);
  const rows: [string, number][] = [[say("Winning trades brought"), won], [say("Losing trades took"), lost], [say("Fees took"), fees]];
  const top = most(rows.map(([, v]) => v));
  return (
    <section className={cn(CARD, "space-y-5")}>
      <Big label={madeText(dates, net)}><Amount whole v={net} /></Big>
      <ul className="space-y-3.5">{rows.map(([name, v]) => <li key={name}><ShareBar name={<span className="text-[15px]">{name}</span>} v={v} most={top} value={<Amount whole v={v} className="text-lg" />} /></li>)}</ul>
      <p className="flex items-baseline justify-between gap-3 border-t border-border pt-3 text-[15px] font-semibold">{net < 0 ? say("Result after fees") : say("What you keep")}<Amount whole v={net} className="text-xl font-bold" /></p>
    </section>
  );
}

const FEW = 6;
function Coins({ trades, dates }: { trades: ReportTrade[]; dates: DateRange }) {
  const [all, setAll] = useState(false);
  const rows = useMemo(() => perCoin(trades, coin => ({ coin, net: 0, n: 0 }), (a, x) => { a.net += x.net; a.n++; }).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)), [trades]), top = most(rows.map(r => r.net));
  return (
    <section className={CARD}>
      <h2 className="mb-3 text-lg font-bold">{say("Which coins made it")}</h2>
      <ul className="space-y-1">
        {(all ? rows : rows.slice(0, FEW)).map(r => (
          <li key={r.coin}>
            <Link href={coinPage(r.coin, dates.from, dates.to)} className="-mx-2 block rounded-lg px-2 py-1.5 hover:bg-muted/50">
              <ShareBar v={r.net} most={top} value={<Amount whole v={r.net} className="text-base" />} note={say("[n|# trade|# trades]", { n: r.n })}
                name={<CoinLabel coin={r.coin} />} />
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > FEW && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm font-semibold text-primary hover:underline">{all ? say("Show fewer") : say("Show all {n}", { n: rows.length })}</button>}
    </section>
  );
}

/** One month, a square for each day. It starts with the month the chosen dates end in. A week is never cut: its days in the month beside this one stand in it too, paler. */
function Month({ day }: { day: string }) {
  const [first, setFirst] = useState(startOf("month", day)), f = useDayNames(), today = localDay();
  useEffect(() => setFirst(startOf("month", day)), [day]);
  const last = addDays(startOf("month", first, 1), -1), start = startOf("week", first), cells = Array.from({ length: Math.ceil((Date.parse(last) - Date.parse(start) + 86_400_000) / (7 * 86_400_000)) * 7 }, (_, i) => addDays(start, i)), end = cells[cells.length - 1];
  const { data, isError, refetch } = useReviewData({ from: start, to: end > today ? today : end }), other = (d: string) => d < first || d > last;
  const by = new Map(data?.days.filter(d => d.finished).map(d => [d.date, d])), own = [...by.values()].filter(d => !other(d.date)), top = most(own.map(d => d.net)), total = own.reduce((a, d) => a + d.net, 0);
  const arrow = (by: 1 | -1) => {
    const to = startOf("month", first, by), Icon = by < 0 ? ChevronLeft : ChevronRight, label = by < 0 ? say("Previous month") : say("Next month");
    return <button type="button" onClick={() => setFirst(to)} disabled={to > today} aria-label={label} title={label} className="btn btn-outline grid h-9 w-9 place-items-center rounded-full disabled:opacity-35"><Icon aria-hidden className="h-4 w-4 rtl:rotate-180" /></button>;
  };
  return (
    <section className={CARD}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{when(`${first}T12:00:00`, { month: "long", year: "numeric" })}{own.length > 0 && <span className="ms-3"><Amount whole v={total} /></span>}</h2>
        <div className="flex gap-1.5">{arrow(-1)}{arrow(1)}</div>
      </div>
      {isError ? <LoadFailed onRetry={() => refetch()} /> : (
        <div className={cn("grid grid-cols-7 gap-1.5 max-md:gap-1 transition-opacity", !data && "opacity-50")}>
          {[0, 1, 2, 3, 4, 5, 6].map(i => <span key={i} className="truncate pb-1 text-center text-[13px] max-[420px]:text-[11px] text-muted-foreground">{when(new Date(2023, 0, 1 + i), { weekday: "short" })}</span>)}
          {cells.map(d => {
            const e = by.get(d), hot = e && heat(e.net, top), box = "flex h-16 min-w-0 flex-col justify-between rounded-lg p-2 max-md:px-1 max-md:py-1.5 text-[13px]", number = <span className={cn(d === today && "font-bold text-primary", !hot && d !== today && "text-muted-foreground")}>{other(d) ? <><span className="md:hidden">{Number(d.slice(8))}</span><span className="hidden md:inline">{when(`${d}T12:00:00`, { day: "numeric", month: "short" })}</span></> : Number(d.slice(8))}</span>;
            if (!e) return <span key={d} className={cn(box, "bg-muted/40", other(d) && "opacity-50")}>{number}</span>;
            const amount = window.innerWidth < 768 ? dayAmt(e.net, 5) : cellAmt(e.net, 11);
            return (
              <Link key={d} href={`/day/${d}`} aria-label={f.full(d)} style={hot?.style} {...hover(() => <TradesTip title={f.full(d)} from={d} to={d} hint={say("Click to open the day")} />)}
                className={cn(box, "transition hover:ring-2 hover:ring-primary/50", hot ? hot.className : "bg-muted/40", other(d) && "opacity-60 hover:opacity-100 focus-visible:opacity-100")}>{number}<bdi dir="ltr" className={cn("truncate max-md:overflow-visible text-end text-[15px] max-md:text-xs max-[23.75rem]:text-[11px] font-bold leading-tight tabular-nums", amount.length > 5 && dayFit(amount))}>{amount}</bdi></Link>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted-foreground">{say("Every day shows its result. A minus is a day that lost some. Click a day to open it.")}</p>
    </section>
  );
}
