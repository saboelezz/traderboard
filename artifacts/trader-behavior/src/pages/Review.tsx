import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, ClipboardList, Lightbulb, Sparkles, ThumbsUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount, MoneyTick } from "@/components/Amount";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { coinPage } from "@/lib/coins";
import DateChooser from "@/components/DateChooser";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { PageHead, Panel, ShareBar, Switch, Tile } from "@/components/Panel";
import ReviewLines, { HELD, type HeldKey } from "@/components/ReviewLines";
import { SourceScope, Sourced } from "@/components/Sourced";
import { BarRows, TipBox, TradesTip, VersusTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { slotName, tick } from "@/lib/chart-names";
import { amt } from "@/lib/currency";
import { LatestTrades } from "@/components/LatestTrades";
import { useReviewSeen } from "@/components/Guide";
import { around, datesOf, datesQuery, named, type DateRange } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { daysWith, useDayNames, useReviewData, type Highlight, type Pattern, type PatternId, type ReviewData } from "@/lib/review-data";
import { spansOf, type Span } from "@/lib/review-parts";
import { useReviewText } from "@/lib/review-text";
import { say, percent } from "@/lib/say";
import { tradesLink, type Where } from "@/lib/source";
import { useDates } from "@/lib/use-dates";

/**
 * Review: "What did I do, how did it go, and what do I do next?" The result first, then what worked, where to improve
 * and one thing for next time, and how the days went. The reasons behind it are one line each (components/ReviewLines.tsx):
 * habits, moods, holding times, weekdays and days are shown in full on Behavior, Trades, Risk and the calendar.
 */

const pct = (r: number | null) => (r == null ? "–" : percent(Math.round(r * 100)));
const count = (n: number) => n.toLocaleString("en-US");
const Ltr = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;
const Money = ({ value, className }: { value: number | null; className?: string }) => (value == null ? <>–</> : <Amount v={value} className={className} />);

// ── Page ─────────────────────────────────────────────────────────────────────────────────────────
export default function Review() {
  const rx = useReviewText();
  const [, go] = useLocation();
  const [dates, setDates] = useDates();
  // Also in the address, so a review can be shared, bookmarked or opened from another page.
  const choose = (r: DateRange) => { setDates(r); go(`/review?${datesQuery(r)}`, { replace: true }); };
  const { data, isLoading, isError, refetch } = useReviewData(dates);
  useReviewSeen(!!data?.totals.finished);

  return (
    <div className="space-y-3 pb-10">
      <PageHead icon={ClipboardList} title={rx("title")} question={say("What you did, how it went, and what to do next.")}>
        <DateChooser value={dates} onChange={choose} />
      </PageHead>

      {isLoading ? (
        <div className="space-y-3"><Skeleton className="h-28 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>
      ) : isError || !data ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 p-4 text-sm">
          <p className="flex-1">{rx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{rx("retry")}</Button>
        </div>
      ) : data.totals.trades === 0 ? (
        <LatestTrades dates={dates} onGo={d => choose(around(dates, d))}>{data.latestTradeDay && <p className="rounded-xl border border-border bg-card p-4 text-sm">{rx("empty")}</p>}</LatestTrades>
      ) : (
        <SourceScope from={dates.from} to={dates.to}>
          <Summary data={data} />
          <div className="grid gap-3 lg:grid-cols-3">
            <Highlights data={data} good />
            <Highlights data={data} />
            <NextTime data={data} />
          </div>
          <DayChart data={data} onDates={choose} />
          <ReviewLines data={data} onAll={dates.preset === "all" ? undefined : () => choose(datesOf("all"))} />
        </SourceScope>
      )}
    </div>
  );
}

// ── the result, beside the period before ────────────────────────────────────
function Summary({ data }: { data: ReviewData }) {
  const rx = useReviewText(), f = useDayNames(), { totals: now, previous: { totals: was } } = data, hadBefore = was.trades > 0;
  const word = rx(data.previous.soFar ? "beforeSoFar" : "before", { v: "" });
  const before = (v: ReactNode) => (hadBefore ? <>{word}{v}</> : undefined);
  const tip = (label: string) => () => (hadBefore ? (
    <VersusTip title={label} sub={say("Compared with {dates}", { dates: f.range(data.previous.from, data.previous.to) })} names={[say("Before"), say("Now")]} rows={[
      [rx("result"), "money", was.net, now.net], [rx("winRate"), "pct", was.winRate, now.winRate], [rx("finished"), "count", was.finished, now.finished], [rx("days"), "count", was.tradingDays, now.tradingDays], [rx("fees"), "money", -was.fees, -now.fees]]} />
  ) : <TradesTip title={label} from={data.from} to={data.to} />);
  const day = (name: string, d: { date: string; net: number } | null) => d && (
    <Tile href={`/day/${d.date}`} label={name} value={<Amount v={d.net} />} note={f.day(d.date)} tip={() => <TradesTip title={f.full(d.date)} from={d.date} to={d.date} hint={say("Click to open the day")} />} />
  );
  return (
    <section className="grid items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div {...hover(tip(rx("result")))}>
        <p className="text-xs text-muted-foreground">{rx("result")}</p>
        <p className="text-3xl font-bold leading-tight"><Sourced m="net" name={rx("result")}><Money value={now.net} /></Sourced></p>
        {hadBefore && <p className="text-xs text-muted-foreground">{word}<Money value={was.net} /></p>}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Tile tip={tip(rx("winRate"))} label={rx("winRate")} value={<Sourced m="winRate" name={rx("winRate")}><Ltr>{pct(now.winRate)}</Ltr></Sourced>} note={before(<Ltr>{pct(was.winRate)}</Ltr>)} />
        <Tile tip={tip(rx("finished"))} label={rx("finished")} value={<Sourced m="trades" name={rx("finished")}><Ltr>{count(now.finished)}</Ltr></Sourced>}
          note={<>{before(<Ltr>{count(was.finished)}</Ltr>)}{now.open > 0 && <>{hadBefore && " · "}{rx("stillOpen", { n: now.open })}</>}</>} />
        <Tile tip={tip(rx("days"))} label={rx("days")} value={<Sourced m="days" name={rx("days")}><Ltr>{now.tradingDays}</Ltr></Sourced>} note={before(<Ltr>{was.tradingDays}</Ltr>)} />
        <Tile tip={tip(rx("fees"))} label={rx("fees")} value={<Sourced m="fees" name={rx("fees")}><Money value={-now.fees} /></Sourced>} note={before(<Ltr>{amt(was.fees)}</Ltr>)} />
        {day(rx("bestDay"), data.bestDay)}
        {day(rx("worstDay"), data.worstDay)}
      </div>
    </section>
  );
}

// ── what worked, where to improve, and one thing to do about it ─────────────
function Highlights({ data, good }: { data: ReviewData; good?: boolean }) {
  const rx = useReviewText(), f = useDayNames(), { t } = useI18n(), rows = good ? data.worked : data.improve;
  const most = Math.max(...rows.map(r => Math.abs(r.net)), 0);
  const line = (r: Highlight) => {
    const noted = r.kind === "mood" || r.kind === "sleep" || r.kind === "plan";
    const name = r.kind === "coin" ? coinOf(r.key) : r.kind === "side" ? (r.key === "long" ? say("Long trades") : say("Short trades")) : r.kind === "held" ? say("Held: {span}", { span: HELD[r.key as HeldKey]() })
      : r.kind === "habit" ? rx(r.key as PatternId) : `${rx(r.kind as "mood")}: ${r.kind === "plan" ? rx(r.key as "yes") : t(`dayview.${r.key}`)}`;
    const where: Where = r.kind === "coin" ? { q: r.key } : r.kind === "side" ? { side: r.key } : r.kind === "held" ? { held: r.key } : { pattern: r.key };
    const bar = <ShareBar v={r.net} most={most} value={<Amount v={r.net} />}
      name={<span className="inline-flex max-w-full items-center gap-1.5">{r.kind === "coin" && <CoinLogo symbol={r.key} size={16} />}<span className="font-medium">{name}</span></span>}
      note={noted ? say("[n|# day|# days]", { n: r.days! }) : say("[n|# trade|# trades]", { n: r.trades! })} />;
    const look = `/behavior?from=${data.from}&to=${data.to}&look=${noted ? "mood" : "habits"}`;
    const href = r.kind === "coin" ? coinPage(name, data.from, data.to) : noted || r.kind === "habit" ? look : tradesLink({ name, measure: "net", from: data.from, to: data.to, where });
    const tip = hover(() => (noted ? (
      <TipBox title={name} hint={say("Click to look closer")} lines={[{ name: rx("colDays"), value: r.days }, { name: say("Net P&L"), value: <Amount v={r.net} />, strong: true }]}>
        <BarRows rows={daysWith(data.days, r.kind as "mood", r.key).map(d => ({ key: d.date, name: f.day(d.date), v: d.net }))} />
      </TipBox>
    ) : <TradesTip title={name} from={data.from} to={data.to} where={where} hint={!href ? undefined : r.kind === "coin" ? say("Click to open this coin's page") : r.kind === "habit" ? say("Click to look closer") : say("Click to see these trades")} />));
    return <li key={r.kind}>{href ? <Link href={href} {...tip} className="-mx-1.5 block rounded-md px-1.5 py-1 hover:bg-muted/60">{bar}</Link> : <div {...tip} className="py-1">{bar}</div>}</li>;
  };
  return (
    <Panel icon={good ? ThumbsUp : Sparkles} title={good ? say("What worked") : say("Where to improve")}>
      {rows.length ? <ul className="space-y-1.5">{rows.map(line)}</ul>
        : <p className="text-sm text-muted-foreground">{good ? say("Nothing stands out yet. This fills in as you finish more trades.") : say("Nothing stands out here. Keep going.")}</p>}
    </Panel>
  );
}

/** One rule to try for each habit, in the trader's own hands and easy to check afterwards. */
const TRY: Record<PatternId, (p: Pattern) => string> = {
  quick_after_loss: () => say("After a loss, take a 30-minute break before your next trade."),
  bigger_after_loss: () => say("After a loss, stay with your usual size."),
  held_losers: () => say("Choose your exit before you open a trade, and close it there."),
  busy_days: p => (p.detail.usualPerDay ? say("Decide how many trades you want before the day starts. Your usual is {n}.", { n: Math.round(p.detail.usualPerDay) }) : say("Decide how many trades you want before the day starts.")),
  late_night: () => say("Leave trades between midnight and 6 am for the morning."),
  chasing: () => say("When a coin has just jumped, give it a day before you buy."),
  lottery: () => say("Keep coins that jump a lot to a small part of your money."),
  liquidated: () => say("Use less leverage, and set your exit well before the liquidation price."),
};
/** Habits the Rule Test page can try out on the trader's own past trades. */
const TESTABLE: PatternId[] = ["quick_after_loss", "bigger_after_loss", "busy_days", "late_night"];

function NextTime({ data }: { data: ReviewData }) {
  const rx = useReviewText();
  const main = data.patterns.find(p => p.id === (data.costliest ?? data.improve.find(r => r.kind === "habit")?.key));
  return (
    <Panel icon={Lightbulb} title={say("One thing for next time")} className="border-primary/50">
      {main ? (
        <div className="space-y-2 text-sm">
          <p className="text-base font-semibold leading-snug">{TRY[main.id](main)}</p>
          <p className="text-muted-foreground">
            {rx(main.id)}: {say("[n|# trade|# trades]", { n: main.trades })} · <Sourced m="net" name={rx(main.id)} where={{ pattern: main.id }}><Amount v={main.net} className="font-semibold" /></Sourced>
            {main.comparable && <> · {say("Average trade")} <Amount v={main.avgNet ?? 0} /> · {say("Other trades")} <Amount v={main.otherAvgNet ?? 0} /></>}
          </p>
          <Link href={TESTABLE.includes(main.id) ? "/backtest" : `/behavior?from=${data.from}&to=${data.to}&look=habits`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            {TESTABLE.includes(main.id) ? say("Try this rule on your past trades") : rx("openReport")}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" />
          </Link>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-base font-semibold leading-snug">{say("No costly habit in these dates. Well done.")}</p>
          <p className="text-muted-foreground">{say("Keep doing what worked, and write a short note on your trading days.")}</p>
        </div>
      )}
    </Panel>
  );
}

// ── day by day ──────────────────────────────────────────────────────────────
function DayChart({ data, onDates }: { data: ReviewData; onDates: (r: DateRange) => void }) {
  const [, go] = useLocation(), rx = useReviewText(), [show, setShow] = useState<"each" | "total">("each");
  const { step, spans } = useMemo(() => spansOf(data.days, data.to), [data]);
  if (spans.filter(s => s.finished).length < 2) return null;
  const each = step === "day" ? say("Each day") : step === "week" ? say("Each week") : step === "month" ? say("Each month") : say("Each quarter");
  const open = (e: { activeTooltipIndex?: number } | null) => { const s = spans[e?.activeTooltipIndex ?? -1]; if (s?.finished) { if (step === "day") go(`/day/${s.from}`); else onDates(named(s.from, s.to)); } };
  const common = { data: spans, margin: { top: 6, right: 6, bottom: 0, left: 0 }, className: "cursor-pointer", onClick: open };
  // An array: the chart looks at its direct children and would not see inside a fragment.
  const frame = [
    <CartesianGrid key="g" vertical={false} stroke="hsl(var(--border))" />,
    <XAxis key="x" dataKey="from" tickFormatter={(d: string) => tick(step, d)} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={24} />,
    <YAxis key="y" width={56} tick={<MoneyTick size={11} />} tickLine={false} axisLine={false} />,
    <ReferenceLine key="0" y={0} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.5} />,
    <Tooltip key="t" isAnimationActive={false} cursor={CURSOR} content={tipOf<Span>(s => (
      <TradesTip title={slotName(step, s)} from={s.from} to={s.to} hint={s.finished ? (step === "day" ? say("Click to open the day") : say("Click to review these dates")) : undefined}
        lines={[{ name: rx("finished"), value: <Ltr>{count(s.finished)}</Ltr> }, { name: rx("result"), value: <Amount v={s.net} /> }, { name: say("Total so far"), value: <Amount v={s.total} />, strong: true }]} />
    ))} />,
  ];
  return (
    <Panel title={rx("daysTitle")} aside={<Switch label={say("Show")} value={show} onChange={k => setShow(k)} options={[["each", each], ["total", say("Running total")]]} />}>
      <div dir="ltr" className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          {show === "each" ? (
            <BarChart {...common}>{frame}<Bar dataKey="net" maxBarSize={26} radius={[3, 3, 0, 0]} isAnimationActive={false}>{spans.map(s => <Cell key={s.from} fill={s.net >= 0 ? "var(--up-500)" : "var(--down-500)"} />)}</Bar></BarChart>
          ) : (
            <LineChart {...common}>{frame}<Line dataKey="total" stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} /></LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
