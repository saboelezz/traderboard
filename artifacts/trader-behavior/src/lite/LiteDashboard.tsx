import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Amount } from "@/components/Amount";
import { accountName, Money, sumOf, useBalance, useLive, useNow, withMoney } from "@/components/Balance";
import { QuickCheck, useCheckInAsked, useCheckInData } from "@/components/CheckIn";
import { Fill } from "@/components/Fill";
import { LatestTrades } from "@/components/LatestTrades";
import { Skeleton } from "@/components/ui/skeleton";
import { amt } from "@/lib/currency";
import { addDays, around, datesOf, dayCount, step, type DateRange } from "@/lib/dates";
import { inExample, openYear } from "@/lib/example";
import { yearOfDays } from "@/lib/get-json";
import { useGuide } from "@/lib/guide";
import { useI18n } from "@/lib/i18n";
import { later, Meanwhile } from "@/lib/later";
import { useReviewData, type ReviewData } from "@/lib/review-data";
import { listed, say, withoutBalance } from "@/lib/say";
import { useDates } from "@/lib/use-dates";
import { useTrades } from "@/lib/use-trades";
import { Big, CARD, DayBars, Fact, LITE_START, LiteHead, LoadFailed, madeText, More, MoreInAdvanced, OneThing, soonBars, TradeLines } from "./parts";

soonBars();
/** For newcomers only. */
const Guide = later(() => import("@/components/Guide").then(m => ({ default: m.Guide })));
/** Only in an example: what the calendar of Advanced looks like. */
const ExampleMonth = later(() => import("@/components/CalendarMonth").then(m => ({ default: m.ExampleMonth })));

/** The dashboard of Lite: what these dates gave, one thing to work on, and the latest trades. */
export default function LiteDashboard() {
  const { t } = useI18n(), { data: guide, isPending } = useGuide(), asked = useCheckInAsked(), [cameFor] = useState(asked), [dates, setDates] = useDates(LITE_START);
  // All that the page shows is asked for in one go, before the parts that show it are there.
  useReviewData(dates);
  useReviewData(datesOf("last90"));
  useReviewData(beforeOf(dates) ?? dates);
  useBalance(dates.from, dates.to);
  useTrades(dates.from, dates.to);
  useLive();
  useCheckInData();
  if (isPending) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (guide && guide.trades === 0 && !guide.hidden) return <div className="space-y-5 pb-10"><LiteHead title={t("nav.dashboard")} />{(asked || cameFor) && <div className={CARD}><QuickCheck /></div>}<Meanwhile show={<Skeleton className="h-64 rounded-2xl" />}><Guide /></Meanwhile></div>;
  return <Overview dates={dates} setDates={setDates} />;
}

function Overview({ dates, setDates }: { dates: DateRange; setDates: (r: DateRange) => void }) {
  const { t } = useI18n(), { data, isError, refetch } = useReviewData(dates);
  const { data: lately, isPending: reading } = useReviewData(datesOf("last90")), { isPending: counting } = useBalance(dates.from, dates.to);
  return (
    <div className="space-y-4 pb-10">
      <LiteHead title={t("nav.dashboard")} dates={dates} onDates={setDates} />
      {isError ? <LoadFailed onRetry={() => refetch()} />
        : !data ? <Skeleton className="h-96 rounded-2xl" />
        : <>
          {!data.totals.finished && <LatestTrades dates={dates} onGo={d => setDates(around(dates, d))} />}
          <Result data={data} dates={dates} onDates={setDates} />
        </>}
      {inExample && <ExampleCalendar ready={!reading && !counting} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD}>
          {lately ? <OneThing data={lately} /> : <Skeleton className="h-28" />}
          <p className="mt-3"><More href="/behavior">{say("See your habits")}</More></p>
          <div className="mt-5 border-t border-border pt-4"><QuickCheck /></div>
        </section>
        <Latest dates={dates} />
      </div>
      <MoreInAdvanced>{say("For every period, fee, filter and note:")}</MoreInAdvanced>
    </div>
  );
}

/** The month under the result. Its file and its days come once the numbers above are there, so nothing waits for them. */
function ExampleCalendar({ ready }: { ready: boolean }) {
  const [come, setCome] = useState(false), wait = <Skeleton className="h-[27.75rem] rounded-2xl sm:h-[33.5rem]" />;
  if (ready && !come) setCome(true);
  useQuery({ ...yearOfDays(openYear), enabled: come });
  return <div className="py-3">{come ? <Meanwhile show={wait}><ExampleMonth more={<>{say("The calendar is part of Advanced.")} <More href="/settings">{say("Choose Advanced in Settings")}</More></>} /></Meanwhile> : wait}</div>;
}

/** What these dates are compared with, as on the dashboard of Advanced: a month still running with the same days of the month before. */
function beforeOf(r: DateRange): DateRange | null {
  const b = step(r, -1), same = b && addDays(b.from, dayCount(r) - 1);
  return b && r.preset === "month" && same! < b.to ? { ...b, to: same! } : b;
}

function Result({ data, dates, onDates }: { data: ReviewData; dates: DateRange; onDates: (r: DateRange) => void }) {
  const { totals: now } = data, before = beforeOf(dates), { data: earlier } = useReviewData(before ?? dates), was = before ? earlier?.totals : undefined, n = (x: number) => x.toLocaleString("en-US");
  const { data: balance, isPending } = useBalance(dates.from, dates.to), accounts = useNow(balance?.accounts);
  const more = now.net - (was?.net ?? 0), days = { n: before ? dayCount(before) : 0 };
  const versus = !was?.finished || !now.finished ? null : <Fill parts={{ a: <Amount v={more} said className="font-bold" /> }} text={
    dates.preset === "month" ? (more >= 0 ? say("{a} better than the same days last month") : say("{a} less than the same days last month"))
      : dates.preset === "lastMonth" ? (more >= 0 ? say("{a} better than the month before") : say("{a} less than the month before"))
      : more >= 0 ? say("{a} better than the [n|day|# days] before", days) : say("{a} less than the [n|day|# days] before", days)} />;
  const places = [...new Set(withMoney(accounts).map(a => accountName(a).split(" · ")[0]))];
  return (
    <section className={`${CARD} grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1fr)_15.5rem]`}>
      <div className="min-w-0 space-y-4">
        <Big label={madeText(dates, now.net)} note={versus}><Amount v={now.net} /></Big>
        <DayBars data={data} onDates={onDates} />
      </div>
      <div className="grid content-start gap-3 max-sm:grid-cols-2 max-sm:gap-2 max-sm:[&>:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3 lg:grid-cols-1">
        <Fact label={say("Trades won")} value={say("{w} of {n}", { w: n(now.wins), n: n(now.finished) })} note={now.winRate == null ? undefined : say("{n} of every 100", { n: Math.round(now.winRate * 100) })} href="/trades" />
        <Fact label={say("Fees paid")} value={<Amount v={-now.fees} />} note={now.finished ? say("{a} for each trade", { a: `\u2066${amt(now.fees / now.finished)}\u2069` }) : undefined} />
        {accounts.length ? <Fact label={say("Money you have now")} value={<Money v={sumOf(accounts)} />} note={listed(places)} href="/assets" />
          : isPending ? <Skeleton className="h-24 rounded-xl" /> : <Fact label={say("Money you have now")} value="–" note={withoutBalance() ? say("Send your report again to see it") : say("Connect your exchange to see it")} href={withoutBalance() ? "/import?way=mt" : "/import?way=api"} />}
      </div>
    </section>
  );
}

function Latest({ dates }: { dates: DateRange }) {
  const { trades } = useTrades(dates.from, dates.to), last = trades && [...trades].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 5);
  return (
    <section className={CARD}>
      <div className="mb-1 flex items-baseline justify-between gap-3"><h2 className="text-lg font-bold">{say("Latest trades")}</h2><More href="/trades">{say("All trades")}</More></div>
      {!last ? <Skeleton className="h-64" /> : last.length ? <TradeLines trades={last} /> : <p className="py-3 text-[15px] text-muted-foreground">{say("No finished trades in these dates.")}</p>}
    </section>
  );
}
