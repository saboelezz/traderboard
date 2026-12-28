import { useState } from "react";
import { Link } from "wouter";
import { Amount } from "@/components/Amount";
import { LatestTrades } from "@/components/LatestTrades";
import { ShareBar } from "@/components/Panel";
import { Skeleton } from "@/components/ui/skeleton";
import { around, datesOf, daysText } from "@/lib/dates";
import { most } from "@/lib/heat";
import { useI18n } from "@/lib/i18n";
import { useReviewData, type ReviewData } from "@/lib/review-data";
import { useReviewText } from "@/lib/review-text";
import { usePlan } from "@/lib/plan";
import { say } from "@/lib/say";
import { strategyOf } from "@/lib/strategies";
import { mainHabit } from "@/lib/try-rule";
import { cn } from "@/lib/utils";
import { CARD, LiteHead, LoadFailed, More, MoreInAdvanced, OneThing } from "./parts";

/**
 * Behavior in Lite: one thing to work on, what each habit gave or took, and the days that go best. The last 90 days: enough trades to say something,
 * recent enough to act on. Only someone who has not traded since goes back further.
 */
export default function LiteBehavior() {
  const { t } = useI18n(), usual = datesOf("last90"), [older, setOlder] = useState<typeof usual | null>(null), dates = older ?? usual, { data, isError, refetch } = useReviewData(dates);
  return (
    <div className="space-y-4 pb-10">
      <LiteHead title={t("nav.behavior")}><p className="text-[15px] text-muted-foreground">{older ? daysText(older) : say("From your last 90 days")}</p></LiteHead>
      {isError ? <LoadFailed onRetry={() => refetch()} /> : !data ? <Skeleton className="h-96 rounded-2xl" />
        : !data.totals.finished ? <LatestTrades dates={dates} onGo={d => setOlder(around(dates, d))}><p className={CARD}>{t("behavior.noData")}</p></LatestTrades>
        : <><Main data={data} /><div className="grid items-start gap-4 lg:grid-cols-2"><Habits data={data} /><Days data={data} /></div></>}
      <Strategy />
      <MoreInAdvanced>{say("For your score, the research behind it, hours and streaks:")}</MoreInAdvanced>
    </div>
  );
}

/** The customer's own plan, or a way to choose one. */
function Strategy() {
  const { data } = usePlan(), s = strategyOf(data?.plan?.strategy);
  if (!data) return null;
  return (
    <section className={cn(CARD, "flex flex-wrap items-center justify-between gap-x-6 gap-y-2")}>
      <div className="min-w-0"><h2 className="text-lg font-bold">{s ? say("Your strategy: {name}", { name: say(s.name) }) : say("How do you like to trade?")}</h2>
        <p className="mt-0.5 text-[15px] text-muted-foreground">{s ? say(s.line) : say("Choose a strategy, and we remind you kindly when a trade goes past your own rules.")}</p></div>
      <More href="/my-strategy">{s ? say("See how it goes") : say("Choose a strategy")}</More>
    </section>
  );
}

/** The advice, and beside it what an average trade gives with the habit and without it. */
function Main({ data }: { data: ReviewData }) {
  const main = mainHabit(data), both = main?.comparable && main.avgNet != null && main.otherAvgNet != null ? [[say("With this habit"), main.avgNet, main.trades], [say("Your other trades"), main.otherAvgNet, main.others]] as const : null;
  return (
    <section className={cn(CARD, "grid items-center gap-x-10 gap-y-5 border-primary/40", both && "lg:grid-cols-[minmax(0,1fr)_22rem]")}>
      <div><OneThing data={data} big /></div>
      {both && (
        <div className="space-y-4 rounded-xl bg-muted/60 p-4">
          <p className="text-sm text-muted-foreground">{say("What one trade gives you")}</p>
          {both.map(([name, v, n]) => <div key={name}><ShareBar name={<span className="text-[15px] font-medium">{name}</span>} note={say("[n|# trade|# trades]", { n })} v={v} most={most(both.map(x => x[1]))} value={<Amount v={v} className="text-lg" />} /></div>)}
        </div>
      )}
    </section>
  );
}

function Habits({ data }: { data: ReviewData }) {
  const rx = useReviewText(), seen = data.patterns.filter(p => p.trades > 0 && p.id !== "liquidated").sort((a, b) => a.net - b.net), top = most(seen.map(p => p.net)), free = data.patterns.filter(p => !p.trades && p.id !== "liquidated");
  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">{say("What your habits gave or took")}</h2>
      {seen.length ? <ul className="mt-4 space-y-4">{seen.map(p => <li key={p.id}><ShareBar name={<span className="text-[15px] font-medium">{rx(p.id)}</span>} note={say("[n|# trade|# trades]", { n: p.trades })} v={p.net} most={top} value={<Amount v={p.net} className="text-lg" />} /></li>)}</ul>
        : <p className="mt-3 text-[15px] text-muted-foreground">{say("None of the costly habits we look for. Well done.")}</p>}
      {seen.length > 0 && free.length > 0 && <p className="mt-4 text-sm text-muted-foreground"><span className="font-semibold text-emerald-600 dark:text-emerald-400">{say("Not seen, well done:")}</span> {free.map(p => rx(p.id)).join(" · ")}</p>}
    </section>
  );
}

/** An average day with each mood, night's sleep, and with or without the plan. */
function Days({ data }: { data: ReviewData }) {
  const rx = useReviewText(), { t } = useI18n(), f = data.feelings;
  const rows = [...f.mood.map(g => ({ ...g, id: `m-${g.key}`, name: t(`dayview.${g.key}`) })), ...f.sleep.map(g => ({ ...g, id: `s-${g.key}`, name: g.key === "good" ? say("Slept well") : g.key === "average" ? say("Slept so-so") : say("Slept poorly") })),
    ...f.plan.map(g => ({ ...g, id: `p-${g.key}`, name: g.key === "yes" ? say("Kept to your plan") : say("Left your plan") }))].filter(g => g.days >= 2).sort((a, b) => b.avgNet - a.avgNet), top = most(rows.map(r => r.avgNet)), many = rows.length > 6;
  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">{say("Your days, and how they go")}</h2>
      {rows.length ? <>
        <p className="mt-0.5 text-sm text-muted-foreground">{many ? say("Your best and your toughest, by what you noted: an average day of each.") : say("An average day, by what you noted.")}</p>
        <ul className="mt-4 space-y-3.5">{(many ? [...rows.slice(0, 3), ...rows.slice(-3)] : rows).map((r, i) => <li key={r.id} className={cn(many && i === 3 && "border-t border-border pt-3.5")}><ShareBar name={<span className="text-[15px] font-medium">{r.name}</span>} note={say("[n|# day|# days]", { n: r.days })} v={r.avgNet} most={top} value={<Amount v={r.avgNet} className="text-lg" />} /></li>)}</ul>
      </> : <>
        <p className="mt-2 text-[15px] text-muted-foreground">{rx("feelEmpty")}</p>
        <p className="mt-3"><Link href="/?check-in=1" className="text-sm font-semibold text-primary hover:underline">{say("Note how you feel today")}</Link></p>
      </>}
    </section>
  );
}
