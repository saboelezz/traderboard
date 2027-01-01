import { Link, Redirect } from "wouter";
import { ArrowLeft, ArrowRight, Bitcoin, BrainCircuit, ExternalLink, LibraryBig } from "lucide-react";
import { useFront } from "@/components/Front";
import { PageHead } from "@/components/Panel";
import { ResearchTabs } from "@/components/ResearchTabs";
import { Button } from "@/components/ui/button";
import { enterExample } from "@/lib/example";
import { GROUPS, HABIT, habitAt, headOf, headOfAll, ONLY, otherNames, type Habit, type TopicId } from "@/lib/habits";
import { useI18n } from "@/lib/i18n";
import { firstLang } from "@/lib/languages";
import { bringFound, useFound } from "@/lib/library-found";
import { bringResearch, useResearchText } from "@/lib/research-text";
import { listed, loadHabitWords, say } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * The habits for everyone: a list, and a page for each one, so that whoever looks for exactly that problem finds it. Before the scripts run
 * the address already says the same in plain text (scripts/heads.ts), so a change of the order here belongs there too.
 * Members see the habits with their own results (pages/Research.tsx).
 */

/** All that these pages say in the reader's language. The plain text stays on the screen until it is here (main.tsx). */
export const ready = Promise.all([loadHabitWords(firstLang()), bringResearch(firstLang()), bringFound(firstLang())]).catch(() => {});

const SITE = "TraderBoard Beta", wide = "mx-auto max-w-5xl";
const way = "inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-semibold text-primary hover:underline";

function Cards({ ids }: { ids: TopicId[] }) {
  const { topics } = useResearchText();
  return (
    <ul className={cn("grid gap-3 sm:grid-cols-2", ids.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
      {ids.map(id => {
        const [other] = otherNames(HABIT[id], say);
        return (
          <li key={id}>
            <Link href={`/habits/${HABIT[id].at}`} className="group flex h-full flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/60">
              <span className="font-semibold leading-snug group-hover:underline">{topics[id].name}</span>
              {other && <span className="mt-0.5 text-xs text-muted-foreground">{other}</span>}
              <span className="mt-2 text-sm leading-relaxed">{topics[id].what}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function All() {
  const { lang } = useI18n(), tx = useResearchText(), { name, title, lead, about } = headOfAll(tx, lang, say);
  useFront(`${title} · ${SITE}`, about);
  return (
    <div className={cn(wide, "space-y-9 pb-6")}>
      <div className="space-y-4">
        <PageHead icon={BrainCircuit} title={name} question={lead} />
        <ResearchTabs open />
      </div>
      {GROUPS.map(g => <section key={g.name} className="space-y-3"><h2 className="text-xl font-bold">{say(g.name)}</h2><Cards ids={g.ids} /></section>)}
      <section className="space-y-3">
        <h2 className="text-xl font-bold">{say("Why habits matter")}</h2>
        <ul className="grid gap-x-8 gap-y-4 border-y border-border py-5 sm:grid-cols-3">
          {tx.facts.map((fact, i) => <li key={fact}><p className="text-lg font-semibold leading-snug">{fact}</p><p className="mt-1.5 text-xs text-muted-foreground"><bdi dir="ltr">{tx.factSources[i]}</bdi></p></li>)}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-bold">{tx.cryptoTitle}</h2>
        <p className="max-w-3xl leading-relaxed">{tx.cryptoText}</p>
        <ul className="list-disc space-y-1 ps-5 leading-relaxed">{tx.cryptoDiff.map(d => <li key={d}>{d}</li>)}</ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-bold">{tx.limitsTitle}</h2>
        <ul className="max-w-3xl list-disc space-y-1 ps-5 leading-relaxed">{tx.limits.map(l => <li key={l}>{l}</li>)}</ul>
      </section>
    </div>
  );
}

function One({ habit }: { habit: Habit }) {
  const { lang } = useI18n(), tx = useResearchText(), found = useFound(), text = tx.topics[habit.id];
  const names = otherNames(habit, say), group = GROUPS.find(g => g.ids.includes(habit.id))!, { title, about } = headOf(habit, text, lang, say);
  useFront(`${title} · ${SITE}`, about);
  return (
    <article>
      {/* The candles have a strip of their own under the text. On a phone there is no room for one. */}
      <header className="dark chess-bg -mx-4 -mt-6 bg-brand px-4 text-white [--sq:96px] max-lg:[--candles:none]!">
        <div className={cn(wide, "grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-7 pb-9 pt-5 sm:pb-12 sm:pt-7 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center lg:pb-36")}>
          <div>
            <Link href="/habits" className="inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-semibold text-white/85 hover:text-white hover:underline"><ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden />{say("Trading habits")}</Link>
            <h1 className="mt-2 max-w-[20ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl">{text.name}</h1>
            {names.length > 0 && <p className="mt-3 text-white/85">{say("Also called: {names}", { names: listed(names) })}</p>}
            <p className="mt-5 max-w-[52ch] text-lg leading-relaxed">{text.what}</p>
          </div>
          <section className="rounded-2xl border border-[#e0c485]/50 bg-brand p-5">
            <h2 className="text-sm font-semibold text-[#e0c485]">{say("One thing for next time")}</h2>
            <p className="mt-2 text-xl font-semibold leading-snug">{say(habit.tip)}</p>
            {habit.helped && <p className="mt-4 border-t border-white/15 pt-3 text-sm leading-relaxed text-white/85">{found(habit.helped.line)} <bdi dir="ltr" className="text-xs">{habit.helped.cite}</bdi></p>}
          </section>
        </div>
      </header>

      <div className={cn(wide, "grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-8 py-9 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start")}>
        <section>
          <h2 className="text-xl font-bold">{tx.foundTitle}</h2>
          <p className="mt-2 max-w-[60ch] text-lg leading-relaxed">{text.found}</p>
          <ul className="mt-5 divide-y divide-border border-y border-border">
            {habit.studies.map(s => (
              <li key={s.url} className="py-4">
                {s.found && <p className="mb-1 leading-relaxed">{found(s.found)}</p>}
                <a href={s.url} target="_blank" rel="noreferrer" dir="ltr" className="block text-sm text-primary hover:underline max-md:py-1 rtl:text-right">{s.title}<ExternalLink aria-hidden className="ms-1 inline h-3 w-3 align-[-1px]" /></a>
                <p className="mt-0.5 text-xs text-muted-foreground"><bdi dir="ltr">{s.cite}</bdi> · {tx.markets[s.market]}</p>
              </li>
            ))}
          </ul>
          <Link href={`/library?topic=${habit.shelf}`} className={cn(way, "mt-3")}><LibraryBig className="h-4 w-4" aria-hidden />{say("More on this in the library")}</Link>
        </section>
        <aside className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-bold">{tx.howTitle}</h2>
          <p className="mt-2 leading-relaxed">{text.how}</p>
          {habit.pages.length > 0 && <Button variant="outline" className="mt-4 min-h-11 w-full whitespace-normal" onClick={() => enterExample("1", `/research?habit=${habit.id}`)}><Bitcoin aria-hidden />{say("See the crypto example")}</Button>}
          <p className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">{say(ONLY)}</p>
        </aside>
      </div>

      <section className={cn(wide, "space-y-3 pb-6")}>
        <h2 className="text-xl font-bold">{say(group.name)}</h2>
        <Cards ids={group.ids.filter(id => id !== habit.id)} />
        <Link href="/habits" className={way}>{say("Trading habits")}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></Link>
      </section>
    </article>
  );
}

/** `which` is the last part of the address. Another way to write a habit leads to its own address, and one that is not there to the list. */
export default function Habits({ which }: { which?: string }) {
  const habit = habitAt(which);
  if (!which) return <All />;
  return habit?.at === which ? <One key={habit.id} habit={habit} /> : <Redirect to={habit ? `/habits/${habit.at}` : "/habits"} replace />;
}
