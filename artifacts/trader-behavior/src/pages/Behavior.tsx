import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "wouter";
import { BrainCircuit, GraduationCap, HeartPulse, Sparkles, TrendingUp } from "lucide-react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount, MoneyTick } from "@/components/Amount";
import { firstOf, HabitDetail, HabitList, HabitScore, Studies, useHabits, Why, type Evidence } from "@/components/BehaviorEvidence";
import DateChooser from "@/components/DateChooser";
import { Fill } from "@/components/Fill";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import HabitResults from "@/components/HabitResults";
import { Label as Explain } from "@/components/Info";
import { LatestTrades } from "@/components/LatestTrades";
import type { Liquidations } from "@/components/LiquidationHabit";
import { PageHead, Panel, ShareBar, Switch, Tile } from "@/components/Panel";
import { unfold } from "@/lib/cards";
import { BarRows, TipBox, TradesTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBuyHabitText } from "@/lib/buy-habits-text";
import { tintedShort } from "@/lib/currency";
import { around, datesQuery } from "@/lib/dates";
import { effectsOf, type Group } from "@/lib/effects";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { useResearchText } from "@/lib/research-text";
import { daysWith, useDayNames, useReviewData, type ReviewData } from "@/lib/review-data";
import { useReviewText } from "@/lib/review-text";
import { say, when, percent } from "@/lib/say";
import type { Where } from "@/lib/source";
import { openSource } from "@/lib/source-view";
import { useDates } from "@/lib/use-dates";
import { oneOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * Behavior: "Which of my habits help me, and which one should I work on?" The score and one sentence first, then what helps
 * and where to improve in money, each habit on one line with its details beside the list, and the rest behind five tabs;
 * a link can ask for one of them (?look=habits). Other pages show one line of what is here.
 * Numbers: GET /api/tba/behavior and /api/tba/behavior/deep (api-python/traderboard/behavior.py), GET /api/review for each habit in money.
 */

interface Results { avgPnl: number; totalPnl: number; tradeCount: number; winRate: number }
type HourlySlot = Results & { hour: number };
interface BehaviorData {
  evidence: Evidence; liquidations: Liquidations;
  metrics: { avgHoldingWinnerHours: number | null; avgHoldingLoserHours: number | null };
  hourlyBreakdown?: HourlySlot[];
}
/** The next trade after two or more wins (or losses) in a row. */
interface AfterStreak { count: number; avgPnl: number; winRate: number }
interface DeepBehaviorData {
  streakAnalysis: {
    longestWinStreak: number; longestLossStreak: number; avgWinStreakLength: number; avgLossStreakLength: number;
    pnlByStreakPosition: { position: number; avgPnl: number; count: number }[];
    afterWins: AfterStreak | null; afterLosses: AfterStreak | null; totalStreaks: number;
  };
  emotionalCorrelation: {
    byEmotion: (Results & { state: string })[]; bySleep: (Results & { quality: string })[]; byPlanAdherence: (Results & { adherence: string })[];
    journaledDays: number; coverage: number;
  };
  heatmap: { day: number; hour: number; avgPnl: number; winRate: number; tradeCount: number }[];
}

const LOOKS = ["habits", "time", "runs", "mood", "luck"] as const;
type Look = (typeof LOOKS)[number];
const pct = (r: number) => percent(Math.round(r * 100));
const dayName = (d: number, weekday: "long" | "short") => when(new Date(2023, 0, 1 + d), { weekday });
const formatHour = (h: number) => when(new Date(2026, 0, 1, h), { hour: "numeric", minute: "2-digit" });
const capital = (s: string) => s.replace(/^./, c => c.toUpperCase());
/** The figures behind an average. */
const averages = (name: string, x: { avgPnl: number; totalPnl?: number; tradeCount: number; winRate: number }, more?: ReactNode) => (
  <TipBox title={capital(name)} lines={[{ name: say("Average trade"), value: <Amount v={x.avgPnl} /> }, { name: say("Trades"), value: x.tradeCount }, { name: say("Win rate"), value: pct(x.winRate) },
    { name: say("Net P&L"), value: <Amount v={x.totalPnl ?? x.avgPnl * x.tradeCount} />, strong: true }]}>{more}</TipBox>
);

export default function Behavior() {
  const [range, setRange] = useDates("last365"), { t } = useI18n(), research = useResearchText(), q = datesQuery(range);
  const [picked, setPicked] = useState<string | null>(null), [look, setLook] = useKept<Look>("tb_behavior_look", "habits", oneOf(LOOKS)), closer = useRef<HTMLDivElement>(null);
  const { data, isLoading, isError, refetch } = useQuery<BehaviorData>({
    queryKey: ["behavior", q], queryFn: () => getJson(`/api/tba/behavior?${q}&tzOffset=${-new Date().getTimezoneOffset()}`),
  });
  const { data: deep } = useQuery<DeepBehaviorData>({ queryKey: ["behavior-deep", q], queryFn: () => getJson(`/api/tba/behavior/deep?${q}`) });
  const habits = useHabits(data?.evidence, data?.liquidations), first = firstOf(habits), chosen = habits.find(h => h.id === picked) ?? first;
  // A line on another page opens the part it tells of.
  const asked = oneOf(LOOKS)(new URLSearchParams(useSearch()).get("look")), ready = !!data && !!deep;
  useEffect(() => { if (!asked || !ready) return; setLook(asked); unfold(closer.current?.firstElementChild); closer.current?.scrollIntoView({ block: "start" }); }, [asked, ready, setLook]);
  const open = (to: Look | { habit: string }) => {
    if (typeof to !== "string") return setPicked(to.habit);
    setLook(to);
    unfold(closer.current?.firstElementChild);
    closer.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-3 pb-10">
      <PageHead icon={BrainCircuit} title={t("nav.behavior")} question={<>{say("Which of your habits help you, and which one to work on.")} <Link href="/research" className="inline-flex items-center gap-1 text-primary hover:underline"><GraduationCap aria-hidden className="h-3.5 w-3.5" />{research.whyLink}</Link></>}>
        <DateChooser value={range} onChange={setRange} />
      </PageHead>
      {isLoading ? <><Skeleton className="h-32 rounded-xl" /><Skeleton className="h-48 rounded-xl" /><Skeleton className="h-80 rounded-xl" /></>
        : isError || !data ? (
          <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{say("This could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>
        ) : data.evidence.result.closedTrades === 0 ? (
          <LatestTrades dates={range} onGo={d => setRange(around(range, d))}>
            <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{t("behavior.noData")}</p><Link href="/import" className="text-primary hover:underline">{t("nav.import")}</Link></div>
          </LatestTrades>
        ) : (
          <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="min-w-0 space-y-3">
              <HabitScore evidence={data.evidence} />
              {deep && <Effects data={data} deep={deep} onOpen={open} />}
              <HabitList habits={habits} chosen={chosen?.id} onPick={setPicked} />
              <div ref={closer} className="scroll-mt-16">
                <Panel folds title={say("Look closer")} aside={<Switch<Look> value={look} onChange={k => setLook(k)} label={say("Look closer")}
                  options={[["habits", say("Each habit in money")], ["time", say("When you trade")], ["runs", say("After wins and losses")], ["mood", say("Mood, sleep and plan")], ["luck", say("Skill or luck")]]} />}>
                  {look === "habits" ? <HabitResults from={range.from} to={range.to} /> : look === "luck" ? <Luck result={data.evidence.result} /> : !deep ? <Skeleton className="h-48 rounded-lg" />
                    : look === "time" ? <WhenYouTrade data={deep.heatmap} hourly={data.hourlyBreakdown ?? []} from={range.from} to={range.to} />
                    : look === "runs" ? <Runs s={deep.streakAnalysis} usual={data.evidence.result.net / data.evidence.result.closedTrades} />
                    : <Feelings data={deep.emotionalCorrelation} from={range.from} to={range.to} />}
                </Panel>
              </div>
            </div>
            {chosen && <aside className="min-w-0 xl:sticky xl:top-14"><HabitDetail habit={chosen} first={chosen === first} held={{ winner: data.metrics.avgHoldingWinnerHours, loser: data.metrics.avgHoldingLoserHours }} range={q} /></aside>}
          </div>
        )}
    </div>
  );
}

// ── what helps, and where to improve ────────────────────────────────────────
interface Effect extends Group { name: string; note?: string; to: Look | { habit: string }; tip: () => ReactNode }
const PARTS: [string, number][] = [["Night", 0], ["Morning", 6], ["Afternoon", 12], ["Evening", 18]];

/** The same trades grouped by mood, sleep, plan, the trades before them, weekday and time of day: which groups did better or worse than usual. */
function Effects({ data, deep, onOpen }: { data: BehaviorData; deep: DeepBehaviorData; onOpen: (to: Look | { habit: string }) => void }) {
  const bx = useBuyHabitText(), { result, buyHabits = [] } = data.evidence, usual = result.net / result.closedTrades;
  const of = (key: string, name: string, x: Omit<Results, "totalPnl">, to: Effect["to"], note?: string): Effect => ({ key, name, note, n: x.tradeCount, avg: x.avgPnl, to, tip: () => averages(name, x) });
  const added = (cells: Omit<Results, "totalPnl">[]) => {
    const n = cells.reduce((a, c) => a + c.tradeCount, 0), sum = (pick: (c: Omit<Results, "totalPnl">) => number) => cells.reduce((a, c) => a + pick(c) * c.tradeCount, 0) / (n || 1);
    return { tradeCount: n, avgPnl: sum(c => c.avgPnl), winRate: sum(c => c.winRate) };
  };
  const e = deep.emotionalCorrelation, s = deep.streakAnalysis, hourly = data.hourlyBreakdown ?? [];
  const { helps, improve, least } = effectsOf<Effect>([
    ...e.byEmotion.map(x => of(`mood-${x.state}`, say("Mood: {mood}", { mood: say(x.state) }), x, "mood")),
    ...e.bySleep.map(x => of(`sleep-${x.quality}`, say("Sleep: {sleep}", { sleep: say(x.quality) }), x, "mood")),
    ...e.byPlanAdherence.map(x => of(`plan-${x.adherence}`, x.adherence === "followed" ? say("Following your plan") : say("Off your plan"), x, "mood")),
    ...(s.afterWins ? [of("after-wins", say("After 2 or more wins"), { ...s.afterWins, tradeCount: s.afterWins.count }, "runs")] : []),
    ...(s.afterLosses ? [of("after-losses", say("After 2 or more losses"), { ...s.afterLosses, tradeCount: s.afterLosses.count }, "runs")] : []),
    ...Array.from({ length: 7 }, (_, d) => of(`day-${d}`, capital(dayName(d, "long")), added(deep.heatmap.filter(c => c.day === d)), "time")),
    ...PARTS.map(([name, from]) => of(`part-${from}`, say(name), added(hourly.filter(h => h.hour >= from && h.hour < from + 6)), "time", `${from}:00–${from + 6}:00`)),
    ...buyHabits.flatMap(b => (b.avgNet == null ? [] : [{ key: b.id, name: bx(b.id), n: b.trades, avg: b.avgNet, to: { habit: b.id },
      tip: () => <TipBox title={bx(b.id)} lines={[{ name: say("Average trade"), value: <Amount v={b.avgNet!} /> }, { name: say("Trades"), value: b.trades }, { name: say("Net P&L"), value: <Amount v={b.net} />, strong: true }]} /> }])),
  ], usual, result.closedTrades);
  const most = Math.max(...[...helps, ...improve].map(x => Math.abs(x.diff)), 0);
  const list = (rows: (Effect & { diff: number })[], none: string) => (!rows.length ? <p className="text-sm text-muted-foreground">{none}</p> : (
    <ul className="-mx-2 space-y-0.5">{rows.map(x => (
      <li key={x.key}><button type="button" onClick={() => onOpen(x.to)} {...hover(x.tip)} className="block w-full rounded-lg px-2 py-1.5 text-start hover:bg-muted/50">
        <ShareBar name={x.name} note={<>{x.note && <><bdi dir="ltr">{x.note}</bdi> · </>}{say("Trades: {n}", { n: x.n.toLocaleString("en-US") })}</>} v={x.diff} most={most} value={<Amount v={x.diff} />} />
      </button></li>
    ))}</ul>
  ));
  return (
    <section className="space-y-2">
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel icon={Sparkles} title={say("What helps you")}>{list(helps, say("Nothing stands out yet. More trades will show it."))}</Panel>
        <Panel icon={TrendingUp} title={say("Where to improve")}>{list(improve, say("Nothing stands out. Well done."))}</Panel>
      </div>
      <p className="px-1 text-xs text-muted-foreground"><Fill text={say("How much better or worse an average trade went than your usual trade ({a}). Only groups with enough trades (at least {n}); a small group can still be chance.")} parts={{ a: <Amount v={usual} />, n: least }} /></p>
    </section>
  );
}

// ── the closer looks ───────────────────────────────────────────────────
/** How the next trade goes after wins and losses in a row, and how long such runs get. */
function Runs({ s, usual }: { s: DeepBehaviorData["streakAnalysis"]; usual: number }) {
  const rows = s.pnlByStreakPosition.map(p => ({ ...p, pos: String(p.position) }));
  const next = (term: "afterWinStreak" | "afterLossStreak", a: AfterStreak | null) => (
    <Tile label={<Explain wrap term={term}>{term === "afterWinStreak" ? say("After 2 or more wins") : say("After 2 or more losses")}</Explain>} value={a ? <Amount v={a.avgPnl} /> : "–"}
      note={a ? <>{say("Trades: {n}", { n: a.count })} · {say("{pct} won", { pct: pct(a.winRate) })}</> : say("It has not happened yet.")} />
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {next("afterWinStreak", s.afterWins)}{next("afterLossStreak", s.afterLosses)}
        <Tile label={say("Your usual trade")} value={<Amount v={usual} />} note={say("the average of all")} />
        <Tile label={<Explain wrap term="winStreak">{say("Most wins in a row")}</Explain>} value={s.longestWinStreak} note={say("usually {n}", { n: s.avgWinStreakLength.toFixed(1) })} />
        <Tile label={<Explain wrap term="losingStreak">{say("Most losses in a row")}</Explain>} value={s.longestLossStreak} note={say("usually {n}", { n: s.avgLossStreakLength.toFixed(1) })} />
      </div>
      {rows.length > 1 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground"><Explain wrap term="streakPosition">{say("Average result of the 1st, 2nd, 3rd trade and so on in a run of wins or losses")}</Explain></p>
          <div dir="ltr"><ResponsiveContainer width="100%" height={150}>
            <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <XAxis dataKey="pos" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} />
              <YAxis tick={<MoneyTick />} tickLine={false} axisLine={false} width={48} />
              <ReferenceLine y={0} stroke="hsl(var(--border))" />
              <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof rows)[number]>(d => (
                <TipBox title={say("Trade {n} in streak", { n: d.pos })} lines={[{ name: say("Avg P&L"), value: <Amount v={d.avgPnl} /> }, { name: say("Trades"), value: d.count }]} />
              ))} />
              <Bar dataKey="avgPnl" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>{rows.map(r => <Cell key={r.pos} fill={r.avgPnl >= 0 ? "var(--up-600)" : "var(--down-600)"} />)}</Bar>
            </BarChart>
          </ResponsiveContainer></div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{say("The next trade counts whether it wins or loses.")}</p>
    </div>
  );
}

/** Results beside what the trader wrote about the day: mood, sleep and whether the plan was followed. */
function Feelings({ data, from, to }: { data: DeepBehaviorData["emotionalCorrelation"]; from: string; to: string }) {
  const { t } = useI18n(), rx = useReviewText(), f = useDayNames(), { data: review } = useReviewData({ from, to });
  const groups: { kind: "mood" | "sleep" | "plan"; name: string; rows: (Results & { key: string; name: string })[] }[] = [
    { kind: "mood", name: t("behavior.emotion"), rows: data.byEmotion.map(x => ({ ...x, key: x.state, name: say(x.state) })) },
    { kind: "sleep", name: t("behavior.sleep"), rows: data.bySleep.map(x => ({ ...x, key: x.quality, name: say(x.quality) })) },
    { kind: "plan", name: say("Your plan"), rows: data.byPlanAdherence.map(x => ({ ...x, key: x.adherence, name: x.adherence === "followed" ? t("behavior.followed") : t("behavior.deviated") })) },
  ];
  const most = Math.max(...groups.flatMap(g => g.rows.map(r => Math.abs(r.avgPnl))), 0);
  const checkIn = <Link href="/check-in" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"><HeartPulse aria-hidden className="h-4 w-4" />{say("Answer today's two questions")}</Link>;
  if (!groups.some(g => g.rows.length)) return <div className="space-y-2"><p className="text-sm text-muted-foreground">{say("Say how you feel and how you slept before you trade, and this will show which days suit you best.")}</p>{checkIn}</div>;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground"><Explain wrap term="moodResults">{say("Average result of a trade on days with each answer.")}</Explain> <Explain wrap term="journalCoverage">{say("Days noted: {d}. They cover {pct} of these trades.", { d: data.journaledDays, pct: pct(data.coverage) })}</Explain></p>
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-3">
        {groups.map(g => (
          <div key={g.name} className="min-w-0 space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground">{g.name}</h3>
            {!g.rows.length ? <p className="text-sm text-muted-foreground">{say("Nothing noted in these dates.")}</p> : g.rows.map(r => (
              <div key={r.key} {...hover(() => averages(r.name, r, review && daysBehind(review, rx("fewDays"), f.day, g.kind, g.kind !== "plan" ? r.key : r.key === "followed" ? "yes" : "no")))}><ShareBar name={capital(r.name)} note={r.tradeCount} v={r.avgPnl} most={most} value={<Amount v={r.avgPnl} />} /></div>
            ))}
          </div>
        ))}
      </div>
      {checkIn}
    </div>
  );
}

/** The days a mood, a night's sleep or keeping to the plan was noted on: how many, how they went on average, and the biggest of them. */
function daysBehind(review: ReviewData, few: string, name: (d: string) => string, kind: "mood" | "sleep" | "plan", key: string): ReactNode {
  const g = review.feelings[kind].find(x => x.key === key);
  return g && <>
    <p className="flex justify-between gap-4 border-t border-border pt-1.5"><span className="text-muted-foreground">{say("Average day")} · {say("[n|# day|# days]", { n: g.days })}</span><Amount v={g.avgNet} className="font-medium" /></p>
    <BarRows most={5} rows={daysWith(review.days, kind, key).map(d => ({ key: d.date, name: name(d.date), v: d.net }))} />
    {g.days < 5 && <p className="text-muted-foreground">{few}</p>}
  </>;
}

/** Whether the result is bigger than chance would explain. */
function Luck({ result }: { result: Evidence["result"] }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <p className="text-lg font-semibold leading-snug"><Explain wrap term="skillOrLuck">{t(`evidence.result.${result.verdict}`)}</Explain></p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t("evidence.result.perTrade")} value={result.meanNetPerTrade == null ? "–" : <Amount v={result.meanNetPerTrade} />} note={result.meanRange && <>{t("evidence.likelyRange")}: <Amount v={result.meanRange[0]} /> – <Amount v={result.meanRange[1]} /></>} />
        <Tile label={say("Finished trades")} value={result.closedTrades.toLocaleString("en-US")} />
        <Tile label={say("Before fees")} value={<Amount v={result.gross} />} />
        <Tile label={say("Net P&L")} value={<Amount v={result.net} />} note={<Fill text={say("after {a} in fees")} parts={{ a: <Amount v={-result.fees} /> }} />} />
      </div>
      {result.feesErasedProfit && <p className="text-sm">{t("evidence.result.fees")}</p>}
      <Why><p>{t("evidence.result.study")}</p><Studies id="result" /></Why>
    </div>
  );
}

/** Weekdays by hours. The bars along the top are the same trades added up by hour. */
function WhenYouTrade({ data, hourly, from, to }: { data: DeepBehaviorData["heatmap"]; hourly: HourlySlot[]; from: string; to: string }) {
  if (data.length === 0) return null;
  const dayNames = Array.from({ length: 7 }, (_, i) => dayName(i, "short"));
  const maxAbsPnl = Math.max(...data.map(d => Math.abs(d.avgPnl)), 1);
  const shade = (v: number, max: number) =>
    `color-mix(in srgb, var(${v >= 0 ? "--up-500" : "--down-500"}) ${Math.round((0.15 + Math.min(Math.abs(v) / max, 1) * 0.6) * 100)}%, transparent)`;
  const hours = Array.from({ length: 24 }, (_, h) => hourly.find(x => x.hour === h));
  const maxHour = Math.max(...hours.map(x => Math.abs(x?.avgPnl ?? 0)), 1);
  const days = dayNames.map((_, di) => {
    const cells = data.filter(d => d.day === di);
    const n = cells.reduce((a, c) => a + c.tradeCount, 0);
    return { n, total: cells.reduce((a, c) => a + c.avgPnl * c.tradeCount, 0) };
  });
  const sign = (v: number) => tintedShort(v);
  /** A square, a column or a weekday: its trades on hover, and more of them on a click. */
  const square = (name: string, where: Where) => ({ type: "button" as const, "aria-label": name, onClick: () => openSource({ name: say("Average trade"), about: name, measure: "avg", from, to, where }),
    ...hover(() => <TradesTip title={name} from={from} to={to} where={where} hint={say("Click to look closer")} />) });
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{say("Average result per trade by weekday and hour (your time). Top row: each hour in total. Right: each weekday in total.")}</p>
      <div className="overflow-x-auto">
        <div className="min-w-[640px] grid grid-cols-[34px_repeat(24,minmax(0,1fr))_64px] gap-0.5 items-center">
          <div />
          {hours.map((x, h) => (
            <div key={h} className="h-7 flex items-end justify-center">
              {x && <button {...square(formatHour(h), { hour: h })} className="w-full rounded-sm hover:ring-1 hover:ring-primary" style={{ height: `${Math.max(12, (Math.abs(x.avgPnl) / maxHour) * 100)}%`, backgroundColor: shade(x.avgPnl, maxHour) }} />}
            </div>
          ))}
          <div />
          <div />
          {hours.map((_, h) => <div key={h} className="text-[9px] text-muted-foreground text-center">{h % 3 === 0 ? `${h}:00` : ""}</div>)}
          <div className="text-[9px] text-muted-foreground text-end">{say("Total")}</div>
          {dayNames.map((day, di) => (
            <Fragment key={di}>
              <div className="text-[10px] text-muted-foreground font-medium">{day}</div>
              {Array.from({ length: 24 }, (_, h) => {
                const cell = data.find(d => d.day === di && d.hour === h);
                return cell ? <button key={h} {...square(`${day} ${formatHour(h)}`, { weekday: di, hour: h })} className="h-5 rounded-sm hover:ring-1 hover:ring-primary" style={{ backgroundColor: shade(cell.avgPnl, maxAbsPnl) }} />
                  : <div key={h} className="h-5 rounded-sm" style={{ backgroundColor: "hsl(var(--muted) / 0.25)" }} />;
              })}
              <div className={cn("text-[10px] text-end tabular-nums font-semibold", days[di].total >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")} dir="ltr">
                {days[di].n ? <button {...square(day, { weekday: di })} className="hover:underline">{sign(days[di].total)}</button> : "—"}
              </div>
            </Fragment>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: shade(-1, 1) }} />{say("Loss")}</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: shade(1, 1) }} />{say("Profit")}</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "hsl(var(--muted) / 0.25)" }} />{say("No trades")}</span>
        <span>{say("Stronger color = bigger average.")}</span>
      </div>
    </div>
  );
}
