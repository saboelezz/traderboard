import { useEffect, useMemo, useRef } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { BookOpen, Bitcoin, ArrowUpRight, BrainCircuit, GraduationCap, Info, Clock, LibraryBig, Sparkles } from "lucide-react";
import { Amount } from "@/components/Amount";
import DateChooser from "@/components/DateChooser";
import { PageHead, Panel } from "@/components/Panel";
import { ResearchTabs } from "@/components/ResearchTabs";
import { useBehaviorLines } from "@/components/ReviewLines";
import { Sourced } from "@/components/Sourced";
import { Skeleton } from "@/components/ui/skeleton";
import { isPhone } from "@/lib/cards";
import type { DateRange } from "@/lib/dates";
import { say } from "@/lib/say";
import { useI18n } from "@/lib/i18n";
import { GROUPS, HABIT, habitAt, HABITS, HELPED, type Habit, type Market, type TopicId } from "@/lib/habits";
import { useResearchText } from "@/lib/research-text";
import { useReviewData, type Pattern, type PatternId } from "@/lib/review-data";
import { useReviewText } from "@/lib/review-text";
import { spanDates } from "@/lib/span";
import { useDates } from "@/lib/use-dates";
import { oneOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * Research: "Why does TraderBoard look at these habits?" A list of habits with the trader's own result beside each, and
 * for the one opened: how it did in their trades, what studies found, and the studies (lib/habits.ts). Visitors have the same habits at /habits (pages/Habits.tsx).
 */

const MARKET_STYLE: Record<Market, string> = {
  S: "border-sky-500/40 text-sky-400",
  F: "border-violet-500/40 text-violet-400",
  C: "border-amber-500/40 text-amber-400",
  L: "border-emerald-500/40 text-emerald-400",
  R: "border-border text-muted-foreground",
  T: "border-border text-muted-foreground",
};

// ── the list, and one habit at a time ────────────────────────────────────────

const topicId = oneOf(HABITS.map(x => x.id));
/** The habits measured in the trader's own trades that a topic is about. The first is shown in the list. */
const MEASURED: Partial<Record<TopicId, PatternId[]>> = {
  held_losers: ["held_losers"], bigger_after_loss: ["bigger_after_loss"], quick_after_loss: ["quick_after_loss"], busy_days: ["busy_days"], late_night: ["late_night"], chasing: ["chasing", "lottery"], pumps: ["lottery"],
};
/** Topics that lean on another one's measure: told on opening them, not in the list, where it would look like a second result. */
const CLOSEST: Partial<Record<TopicId, PatternId[]>> = { thrill: ["busy_days"], easy_apps: ["busy_days"] };
/** What a link asks for. The address of a habit's open page leads a member to this one (Members.tsx). */
const topicOf = (name: string | null | undefined): TopicId | null => habitAt(name)?.id ?? null;

function TopicList({ chosen, onPick, seen }: { chosen: TopicId; onPick: (id: TopicId) => void; seen: Map<string, Pattern> }) {
  const tx = useResearchText();
  return (
    <nav aria-label={say("Habits")} className="space-y-3">
      {GROUPS.map(g => (
        <div key={g.ids[0]}>
          <h3 className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{say(g.name)}</h3>
          <ul>
            {g.ids.map(id => {
              const p = seen.get(MEASURED[id]?.[0] ?? "");
              return (
                <li key={id}>
                  <button type="button" aria-current={chosen === id ? "true" : undefined} onClick={() => onPick(id)}
                    className={cn("flex w-full items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-sm", chosen === id ? "bg-primary/10 font-semibold" : "hover:bg-muted/50")}>
                    <span className="min-w-0">{tx.topics[id].name}</span>
                    {p && p.trades > 0 && <span className="shrink-0 text-xs font-semibold"><Amount v={p.net} /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** What this habit did in the trader's own trades, next to their other trades. */
function InYourTrades({ p, name, range }: { p: Pattern; name?: string; range: DateRange }) {
  const rx = useReviewText();
  if (p.trades === 0) return <p className="text-sm font-medium">{name && <>{name}: </>}{p.detail.checked === 0 ? say("Not checked: no coin prices for these dates.") : say("Not seen in your trades in these dates. Well done.")}</p>;
  return (
    <div>
      {name && <p className="text-xs text-muted-foreground">{name}</p>}
      <p className="flex flex-wrap items-baseline gap-x-2"><Sourced m="net" name={rx(p.id)} from={range.from} to={range.to} where={{ pattern: p.id }}><Amount v={p.net} className="text-2xl font-bold" /></Sourced><span className="text-sm text-muted-foreground">{say("[n|# trade|# trades]", { n: p.trades })}</span></p>
      {p.comparable && p.avgNet != null && p.otherAvgNet != null && (
        <p className="text-xs text-muted-foreground">{say("Average trade")}: <Amount v={p.avgNet} /> · {say("Other trades")}: <Amount v={p.otherAvgNet} /></p>
      )}
    </div>
  );
}

function TopicDetail({ topic, seen, range }: { topic: Habit; seen: Map<string, Pattern>; range: DateRange }) {
  const { t } = useI18n(), tx = useResearchText(), rx = useReviewText(), text = tx.topics[topic.id];
  const mine = (MEASURED[topic.id] ?? CLOSEST[topic.id] ?? []).map(id => seen.get(id)).filter((p): p is Pattern => !!p);
  const dated = (href: string) => (/^\/(behavior|review|risk)/.test(href) ? `${href}${href.includes("?") ? "&" : "?"}from=${range.from}&to=${range.to}` : href);
  return (
    <article className="space-y-4">
      <header>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold leading-snug">{text.name}</h2>
          {topic.pages.length === 0 && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"><Clock aria-hidden className="h-3 w-3" />{tx.notYet}</span>}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{text.what}</p>
      </header>

      <section className="space-y-2 rounded-lg border-s-2 border-primary bg-muted/40 p-3">
        <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><span>{tx.howTitle}</span>{mine.length > 0 && <span className="font-normal normal-case tracking-normal">{spanDates(range.from, range.to)}</span>}</h3>
        {mine.map(p => <InYourTrades key={p.id} p={p} name={mine.length > 1 || CLOSEST[topic.id] ? rx(p.id) : undefined} range={range} />)}
        <p className="text-sm leading-relaxed">{text.how}</p>
        {topic.pages.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {topic.pages.map(p => <Link key={p.href} href={dated(p.href)} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{t(p.nav)}<ArrowUpRight aria-hidden className="h-3.5 w-3.5 rtl:-scale-x-100" /></Link>)}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tx.foundTitle}</h3>
        <p className="leading-relaxed">{text.found}</p>
        <ul className="divide-y divide-border/60 border-y border-border/60">
          {topic.studies.map(s => (
            <li key={s.cite} className="flex items-start gap-3 py-2">
              <BookOpen aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <a href={s.url} target="_blank" rel="noreferrer" dir="ltr" className="group min-w-0 flex-1 text-start"><span className="block text-sm font-medium leading-5 group-hover:text-primary group-hover:underline">{s.title}</span><span className="block text-xs text-muted-foreground">{s.cite}</span></a>
              <span className={cn("shrink-0 rounded-full border px-2 text-xs leading-5", MARKET_STYLE[s.market])}>{tx.markets[s.market]}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
          <p className="text-muted-foreground">{tx.legend}</p>
          <Link href={`/library?topic=${topic.shelf}`} className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"><LibraryBig aria-hidden className="h-3.5 w-3.5" />{say("More on this in the library")}</Link>
        </div>
      </section>
    </article>
  );
}

export default function Research() {
  const { t } = useI18n(), tx = useResearchText(), [range, setRange] = useDates("last365"), [here, navigate] = useLocation(), detail = useRef<HTMLDivElement>(null);
  const { data, isLoading } = useReviewData(range), { habits } = useBehaviorLines(data);
  const seen = useMemo(() => new Map((data?.patterns ?? []).map(p => [p.id as string, p])), [data]);
  // What a link asks for, else the habit left open last time, else the one with the most to gain in the trader's own trades.
  const [kept, setKept] = useKept<TopicId | null>("tb_research_habit", null, topicId), asked = topicOf(new URLSearchParams(useSearch()).get("habit"));
  useEffect(() => { if (asked) setKept(asked); }, [asked, setKept]);
  // On a phone the habit stands under the list of all of them, so a link to one leads straight to it.
  useEffect(() => { if (asked && isPhone()) detail.current?.scrollIntoView({ block: "start" }); }, [asked]);
  const chosen = asked ?? kept ?? topicOf(data?.costliest) ?? "rules";
  const pick = (id: TopicId) => { setKept(id); if (asked) navigate(here, { replace: true }); };
  const open = (id: TopicId) => { pick(id); detail.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); };
  return (
    <div className="space-y-3 pb-10">
      <div className="space-y-4">
        <PageHead icon={GraduationCap} title={t("nav.research")} question={tx.question} />
        <div className="flex flex-wrap items-center justify-between gap-3"><ResearchTabs /><DateChooser value={range} onChange={setRange} /></div>
      </div>

      <Panel folds title={say("What helped people, in studies")} icon={Sparkles}>
        <ul className="grid gap-3 sm:grid-cols-3">
          {HELPED.map(h => (
            <li key={h.topic}><button type="button" onClick={() => open(h.topic)} className="flex h-full w-full flex-col justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-start hover:bg-muted">
              <span className="font-semibold leading-snug">{say(h.helped.line)}</span><span dir="ltr" className="text-xs text-muted-foreground">{h.helped.cite}</span>
            </button></li>
          ))}
        </ul>
        {data && data.totals.finished > 0 && habits && <p className="mt-3 text-sm"><b>{tx.howTitle}:</b> {habits.text}</p>}
      </Panel>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="grid min-w-0 rounded-xl border border-border bg-card md:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="border-b border-border p-2 pt-3 md:border-b-0 md:border-e"><TopicList chosen={chosen} onPick={pick} seen={seen} /></div>
          <div ref={detail} className="min-w-0 scroll-mt-16 p-4 md:p-5"><div className="md:sticky md:top-16">{isLoading && !asked && !kept ? <Skeleton className="h-96 rounded-lg" /> : <TopicDetail topic={HABIT[chosen]} seen={seen} range={range} />}</div></div>
        </section>
        <aside className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-1">
          <Panel folds title={tx.cryptoTitle} icon={Bitcoin}>
            <p className="text-sm leading-relaxed">{tx.cryptoText}</p>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted-foreground">{tx.cryptoDiff.map(d => <li key={d}>{d}</li>)}</ul>
          </Panel>
          <Panel folds title={say("Why habits matter")} icon={BrainCircuit}>
            <ul className="space-y-2.5 text-sm">{tx.facts.map((fact, i) => <li key={i}><span className="block leading-snug">{fact}</span><span dir="ltr" className="block text-[11px] text-muted-foreground rtl:text-end">{tx.factSources[i]}</span></li>)}</ul>
          </Panel>
          <Panel folds title={tx.limitsTitle} icon={Info}>
            <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-muted-foreground">{tx.limits.map(l => <li key={l}>{l}</li>)}</ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
