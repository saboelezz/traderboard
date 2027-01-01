import { useEffect, useRef } from "react";
import { SignedOut } from "@/components/SignedOut";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, Check, Compass, GraduationCap, LibraryBig, Mountain, Sun } from "lucide-react";
import { PageHead } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { RuleSource, Works, worksOf } from "@/components/Works";
import { ResearchTabs } from "@/components/ResearchTabs";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library";
import { usePlan } from "@/lib/plan";
import { say } from "@/lib/say";
import { RULES, ruleText, STRATEGIES, strategyOf, type Strategy, type StrategyId } from "@/lib/strategies";
import { oneOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/** The strategies people trade by, in plain words: how each works, when it is easy and when it is hard, and the books and studies behind it. `open`: for visitors. */
export default function StrategyGuide({ open }: { open?: boolean }) {
  const { t } = useI18n(), [here, navigate] = useLocation(), detail = useRef<HTMLDivElement>(null), mine = usePlan(!open).data?.plan?.strategy;
  const [kept, setKept] = useKept<StrategyId | null>("tb_strategy_read", null, oneOf(STRATEGIES.map(s => s.id))), asked = strategyOf(new URLSearchParams(useSearch()).get("strategy"))?.id;
  useEffect(() => { if (asked) setKept(asked); }, [asked, setKept]);
  const chosen = strategyOf(asked ?? kept ?? mine) ?? STRATEGIES[0];
  const pick = (id: StrategyId) => {
    setKept(id);
    if (asked) navigate(here, { replace: true });
    // On a narrow screen the text stands under the list.
    requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };
  return (
    <div className={cn("space-y-4 pb-10", open && "mx-auto max-w-5xl")}>
      <PageHead icon={open ? Compass : GraduationCap} title={open ? say("Trading strategies") : t("nav.research")} question={say("How people trade, from the shortest trades to the longest. It explains, and never tells you what to buy.")} />
      <ResearchTabs open={open} />
      <section className="grid rounded-xl border border-border bg-card md:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={say("Strategies")} className="border-b border-border p-2 md:border-b-0 md:border-e">
          <ul className="space-y-0.5">
            {STRATEGIES.map(s => (
              <li key={s.id}>
                <button type="button" aria-current={s === chosen ? "true" : undefined} onClick={() => pick(s.id)} className={cn("w-full rounded-lg px-3 py-2 text-start", s === chosen ? "bg-primary/10" : "hover:bg-muted/50")}>
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold">{say(s.name)}{s.id === mine && <Check role="img" aria-label={say("Your strategy")} className="h-4 w-4 text-primary" />}</span>
                  <span className="block text-xs text-muted-foreground">{say(s.time)}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div ref={detail} className="min-w-0 scroll-mt-16 p-4 md:p-6"><Detail s={chosen} mine={chosen.id === mine} open={open} /></div>
      </section>
    </div>
  );
}

const H = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
function Detail({ s, mine, open }: { s: Strategy; mine: boolean; open?: boolean }) {
  const items = useLibrary().data?.items ?? [], works = worksOf(items, s.id);
  return (
    <article className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-2xl font-bold leading-tight">{say(s.name)}</h2>
          <p className="mt-1.5 text-lg leading-snug">{say(s.line)}</p>
          <p className="mt-1 text-sm text-muted-foreground">{say("A trade usually lasts")}: {say(s.time).toLowerCase()}</p>
        </div>
        {open ? <SignedOut><Button asChild><a href={`${import.meta.env.BASE_URL}sign-up`}>{say("Join the list")}</a></Button></SignedOut>
          : <Button asChild><Link href={mine ? "/my-strategy" : `/my-strategy?choose=${s.id}`}>{mine ? say("This is your strategy") : say("Choose this strategy")}<ArrowRight aria-hidden className="ms-1.5 h-4 w-4 rtl:rotate-180" /></Link></Button>}
      </header>

      <section>
        <h3 className={H}>{say("How it works")}</h3>
        <ol className="mt-2 space-y-2">
          {s.how.map((x, i) => <li key={x} className="flex gap-3"><bdi className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">{i + 1}</bdi><span className="leading-relaxed">{say(x)}</span></li>)}
        </ol>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-lg bg-emerald-500/10 p-4"><h3 className="flex items-center gap-2 font-semibold"><Sun aria-hidden className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />{say("When it does well")}</h3><p className="mt-1 text-sm leading-relaxed">{say(s.good)}</p></section>
        <section className="rounded-lg bg-amber-500/10 p-4"><h3 className="flex items-center gap-2 font-semibold"><Mountain aria-hidden className="h-4 w-4 text-amber-700 dark:text-amber-400" />{say("When it is hard")}</h3><p className="mt-1 text-sm leading-relaxed">{say(s.hard)}</p></section>
      </div>

      <section>
        <h3 className={H}>{say("The rules it starts with")}</h3>
        <ul className="mt-2 divide-y divide-border/60">
          {RULES.filter(r => s.rules[r.id]).map(r => <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2"><span className="font-medium">{ruleText(r.id, s.rules[r.id]!)}</span><RuleSource rule={r} items={items} /></li>)}
        </ul>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.from ? `${say(s.from)} ` : ""}{say("The numbers are TraderBoard's starting points. You set your own when you choose the strategy.")}</p>
      </section>

      {works.length > 0 && (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className={H}>{say("The books and studies behind it")}</h3>
            <Link href={`/library?topic=st_${s.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><LibraryBig aria-hidden className="h-3.5 w-3.5" />{say("See them in the library")}</Link></div>
          <div className="mt-1"><Works items={works} /></div>
        </section>
      )}
    </article>
  );
}
