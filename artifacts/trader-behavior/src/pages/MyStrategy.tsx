import { useState, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, BellRing, BookOpen, CircleCheck, Compass, HeartHandshake, Layers, ListChecks, Clock } from "lucide-react";
import { Amount } from "@/components/Amount";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { Fill } from "@/components/Fill";
import { credit, Out } from "@/components/MarketBits";
import { Figure, PageHead, Panel, Switch as Choice } from "@/components/Panel";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { RuleSource, Works, worksOf } from "@/components/Works";
import { coinTitle } from "@/lib/coin-names";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library";
import { usePlan, usePlanCheck, usePlanOpen, useSavePlan, type OpenTrade, type Plan, type Score } from "@/lib/plan";
import { listed, percent, say, when } from "@/lib/say";
import { holdText, nearest, pastText, RULES, ruleText, STRATEGIES, strategyOf, type PlanMarket, type RuleId, type Rules, type Strategy } from "@/lib/strategies";
import { cn } from "@/lib/utils";

/**
 * My Strategy: the customer chooses how they like to trade, sets the rules, and sees which trades kept to them. TraderBoard only ever holds a
 * trade against the customer's own rules, and says so kindly. ?choose=1 shows all strategies, ?choose=day the rules of one.
 */
const ENOUGH = 10;
const MARKETS = (): [PlanMarket, string][] => [["all", say("All trades")], ["futures", say("Futures only")], ["spot", say("Spot only")]];
const day = (iso: string) => when(iso, { day: "numeric", month: "short", year: "numeric" });
const share = (s: Score) => percent(Math.round((s.kept / s.trades) * 100));

export default function MyStrategy() {
  const { t } = useI18n(), { data, isError, refetch } = usePlan(), asked = new URLSearchParams(useSearch()).get("choose"), chosen = strategyOf(asked);
  return (
    <div className="space-y-4 pb-10">
      <PageHead icon={Compass} title={t("nav.myStrategy")} question={say("Choose how you like to trade. When a trade goes past your own rules, we remind you kindly.")} />
      {isError ? <Panel title={say("Your strategy could not be loaded.")}><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></Panel>
        : !data ? <Skeleton className="h-96 rounded-xl" />
        : chosen ? <Edit key={chosen.id} s={chosen} plan={data.plan} futures={data.futures > 0} />
        : data.plan && !asked ? <Chosen plan={data.plan} />
        : <Choose current={data.plan?.strategy} like={data.finished >= ENOUGH ? nearest(data.usualHours) : null} hours={data.usualHours} />}
    </div>
  );
}

// ---- Choosing ----
function Choose({ current, like, hours }: { current?: string; like: string | null; hours: number | null }) {
  return <>
    {current && <Back>{say("Back to my strategy")}</Back>}
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <h2 className="text-lg font-bold">{say("Which one sounds like you?")}</h2>
      <Link href="/strategy-guide" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"><BookOpen aria-hidden className="h-4 w-4" />{say("Read about each one first")}</Link>
    </div>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {STRATEGIES.map(s => (
        <li key={s.id}>
          <Link href={`/my-strategy?choose=${s.id}`} className={cn("flex h-full flex-col rounded-xl border bg-card p-4 transition-colors hover:border-primary/60 hover:bg-primary/5", s.id === like ? "border-primary/60" : "border-border")}>
            <span className="flex flex-wrap items-center justify-between gap-2"><span className="text-lg font-bold">{say(s.name)}</span>
              {s.id === current ? <Badge>{say("Yours now")}</Badge> : s.id === like && <Badge>{say("Closest to how you trade now")}</Badge>}</span>
            <span className="mt-1 flex-1 leading-relaxed">{say(s.line)}</span>
            <span className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground"><Clock aria-hidden className="h-4 w-4" />{say(s.time)}</span>
          </Link>
        </li>
      ))}
    </ul>
    {like && like !== current && hours != null && <p className="text-sm text-muted-foreground">{say("“Closest to how you trade now” looks only at how long you keep a trade: usually {time}. It is not advice.", { time: holdText(hours) })}</p>}
  </>;
}
const Badge = ({ children }: { children: ReactNode }) => <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{children}</span>;
const Back = ({ to = "/my-strategy", children }: { to?: string; children: ReactNode }) => <Link href={to} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"><ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />{children}</Link>;

// ---- Its rules ----
function Edit({ s, plan, futures }: { s: Strategy; plan: Plan | null; futures: boolean }) {
  const own = plan?.strategy === s.id ? plan : null, start: Rules = own?.rules ?? s.rules;
  const [market, setMarket] = useState<PlanMarket>(own?.market ?? (s.market === "all" && futures ? "futures" : s.market)), [rules, setRules] = useState<Rules>(start);
  const [, go] = useLocation(), save = useSavePlan(), items = useLibrary().data?.items ?? [], { data } = usePlanCheck(market, rules), any = Object.keys(rules).length > 0;
  const set = (id: RuleId, n: number | null) => setRules(({ [id]: _, ...rest }) => (n == null ? rest : { ...rest, [id]: n }));
  // The rules this strategy starts with stand first; the others can be added.
  const [first] = useState(() => new Set(Object.keys(start))), usual = RULES.filter(r => first.has(r.id)), others = RULES.filter(r => !first.has(r.id));
  const line = (r: (typeof RULES)[number]) => <RuleLine key={r.id} rule={r} value={rules[r.id]} set={n => set(r.id, n)} past={any ? data?.before.rules.find(x => x.id === r.id)?.trades : undefined} source={<RuleSource rule={r} items={items} />} />;
  return <>
    <Back to="/my-strategy?choose=1">{say("All strategies")}</Back>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="min-w-0 rounded-xl border border-border bg-card p-4 md:p-6">
        <h2 className="text-2xl font-bold leading-tight">{say(s.name)}</h2>
        <p className="mt-1 leading-relaxed">{say(s.line)}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2"><h3 className="font-semibold">{say("Which trades is it for?")}</h3><Choice<PlanMarket> value={market} options={MARKETS()} onChange={setMarket} label={say("Which trades is it for?")} /></div>
        <h3 className="mt-6 font-semibold">{say("Your rules")}</h3>
        <p className="text-sm text-muted-foreground">{s.from ? `${say(s.from)} ` : ""}{say("These are starting points. Change any number, or switch a rule off.")}</p>
        <ul className="mt-2 divide-y divide-border/60">{usual.map(line)}</ul>
        {others.length > 0 && <details className="mt-3 rounded-lg bg-muted/50 px-4 py-3" open={others.some(r => rules[r.id])}><summary className="cursor-pointer text-sm font-semibold">{say("Add another rule")}</summary><ul className="mt-1 divide-y divide-border/60">{others.map(line)}</ul></details>}
        <p className="mt-4 text-sm text-muted-foreground">{say("We don't check your leverage or your stop-loss orders, so those stay with you.")}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button size="lg" disabled={!any || save.isPending} onClick={() => save.mutate({ strategy: s.id, market, rules }, { onSuccess: () => go("/my-strategy") })}>{own ? say("Save my rules") : say("Make this my strategy")}</Button>
          {!any && <p className="text-sm text-muted-foreground">{say("Switch on at least one rule.")}</p>}
        </div>
      </section>
      <aside className="space-y-4 lg:sticky lg:top-16">
        <Panel title={say("With your last trades")} icon={ListChecks}>{!any ? <p className="text-sm text-muted-foreground">{say("Switch on at least one rule.")}</p> : !data ? <Skeleton className="h-28 rounded-lg" /> : <Preview s={data.before} />}</Panel>
        <Panel title={say("Where it comes from")} icon={BookOpen} aside={<Link href={`/strategy-guide?strategy=${s.id}`} className="text-xs font-semibold text-primary hover:underline">{say("Read more")}</Link>}><Works items={worksOf(items, s.id).slice(0, 3)} /></Panel>
      </aside>
    </div>
  </>;
}

function RuleLine({ rule, value, set, past, source }: { rule: (typeof RULES)[number]; value?: number; set: (n: number | null) => void; past?: number; source: ReactNode }) {
  // Switched off and on again, the number comes back as it was.
  const [last, setLast] = useState(value ?? rule.start), on = value != null, n = value ?? last;
  const choices = rule.choices && [...new Set([...rule.choices, n])].sort((a, b) => a - b);
  return (
    <li className="flex items-start gap-3 py-3">
      <Switch checked={on} onCheckedChange={v => set(v ? n : null)} aria-label={ruleText(rule.id, n)} className="mt-1" />
      <div className="min-w-0 flex-1">
        <div className={cn("leading-8", !on && "text-muted-foreground")}>
          <Fill text={say(rule.text)} parts={{ x: choices && (
            <select value={n} disabled={!on} aria-label={ruleText(rule.id, n)} onChange={e => { setLast(Number(e.target.value)); set(Number(e.target.value)); }} className="h-8 rounded-md border border-input bg-background px-2 font-semibold disabled:opacity-60">
              {choices.map(c => <option key={c} value={c}>{rule.shown(c)}</option>)}
            </select>
          ) }} />
        </div>
        <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          {on && past != null && <span>{past ? say("[n|# trade|# trades] went past it", { n: past }) : say("Every trade kept to it")}</span>}
          {source}
        </div>
      </div>
    </li>
  );
}

function Preview({ s }: { s: Score }) {
  if (!s.trades) return <p className="text-sm text-muted-foreground">{say("No finished trades to compare yet. You can still choose it: we look at every new trade.")}</p>;
  const past = s.trades - s.kept;
  return (
    <div className="space-y-3">
      <p><span className="block text-4xl font-bold leading-none">{share(s)}</span><span className="mt-1.5 block text-sm">{say("{k} of your last {n} trades kept to these rules.", { k: s.kept, n: s.trades })}</span></p>
      <Bar s={s} />
      {s.kept > 0 && past > 0 && <Averages s={s} />}
      {s.trades >= ENOUGH && s.kept < s.trades / 2 && <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm leading-relaxed">{say("Many of your trades go past these rules. Numbers closer to how you trade now are easier to keep, and you can tighten them later.")}</p>}
      <p className="text-xs text-muted-foreground">{say("This looks back at your own trades. It promises nothing about the next ones.")}</p>
    </div>
  );
}
const Bar = ({ s }: { s: Score }) => <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(s.kept / s.trades) * 100}%` }} /></span>;
const Averages = ({ s }: { s: Score }) => (
  <dl className="space-y-1 text-sm">
    <div className="flex justify-between gap-3"><dt>{say("Average trade that kept to them")}</dt><dd className="font-semibold"><Amount v={s.keptNet / s.kept} /></dd></div>
    <div className="flex justify-between gap-3"><dt>{say("Average trade that went past them")}</dt><dd className="font-semibold"><Amount v={s.pastNet / (s.trades - s.kept)} /></dd></div>
  </dl>
);

// ---- The chosen one ----
function Chosen({ plan }: { plan: Plan }) {
  const s = strategyOf(plan.strategy)!, save = useSavePlan(), { data } = usePlanCheck(plan.market, plan.rules, plan.since), now = data?.since, before = data?.before, items = useLibrary().data?.items ?? [];
  // Until there are trades under the plan, the ones before it are all there is to show.
  const seen = now?.trades ? now : before?.trades ? before : null;
  return <>
    <section className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 rounded-xl border border-primary/40 bg-card p-4 md:p-6">
      <div className="min-w-0 flex-1 basis-72">
        <h2 className="text-2xl font-bold leading-tight">{say(s.name)}</h2>
        <p className="mt-1 leading-relaxed">{say(s.line)}</p>
        <p className="mt-1.5 text-sm text-muted-foreground">{say("Yours since {date}", { date: day(plan.since) })} · {MARKETS().find(([m]) => m === plan.market)![1]} · <Link href={`/strategy-guide?strategy=${s.id}`} className="font-semibold text-primary hover:underline">{say("Read more about it")}</Link></p>
      </div>
      <div className="flex flex-wrap gap-2"><Button asChild><Link href={`/my-strategy?choose=${s.id}`}>{say("Adjust my rules")}</Link></Button><Button asChild variant="outline"><Link href="/my-strategy?choose=1">{say("Change strategy")}</Link></Button></div>
    </section>

    {!data ? <Skeleton className="h-24 rounded-xl" /> : (
      <div className="grid gap-3 max-sm:grid-cols-2 max-sm:gap-2 max-sm:[&_.truncate]:whitespace-normal sm:grid-cols-2 lg:grid-cols-4">
        <Figure label={say("Kept to your plan")} value={now?.trades ? share(now) : say("No trades yet")} sub={now?.trades ? say("{k} of [n|# trade|# trades] since you chose it", { k: now.kept, n: now.trades }) : say("since you chose it")} />
        <Figure label={say("Before you chose it")} value={before?.trades ? share(before) : say("No trades yet")} sub={before?.trades ? say("{k} of the last [n|# trade|# trades]", { k: before.kept, n: before.trades }) : undefined} />
        {seen && <>
          <Figure label={say("Average trade in your plan")} value={seen.kept ? <Amount v={seen.keptNet / seen.kept} /> : say("None yet")} sub={seen === now ? say("since you chose it") : say("before you chose it")} />
          <Figure label={say("Average trade past it")} value={seen.trades > seen.kept ? <Amount v={seen.pastNet / (seen.trades - seen.kept)} /> : say("None. Well done!")} sub={seen === now ? say("since you chose it") : say("before you chose it")} />
        </>}
      </div>
    )}

    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <OpenNow />
        <Panel title={say("Your rules")} icon={ListChecks} note={now?.trades ? say("And how many trades went past each one since you chose it.") : undefined}>
          <ul className="divide-y divide-border/60">
            {RULES.filter(r => plan.rules[r.id]).map(r => { const n = now?.trades ? now.rules.find(x => x.id === r.id)?.trades : undefined; return (
              <li key={r.id} className="flex items-baseline justify-between gap-4 py-2.5"><span><span className="block font-medium">{ruleText(r.id, plan.rules[r.id]!)}</span><span className="text-xs text-muted-foreground"><RuleSource rule={r} items={items} /></span></span>
                {n != null && <span className="shrink-0 text-sm text-muted-foreground">{n ? say("[n|# trade|# trades]", { n }) : <CircleCheck role="img" aria-label={say("Every trade kept to it")} className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}</span>}</li>
            ); })}
          </ul>
        </Panel>
      </div>
      <div className="min-w-0 space-y-4">
        <Panel title={say("Trades past your plan")} icon={HeartHandshake} note={say("Everyone has some. Look at what they have in common, not at each one.")}>
          {!now ? <Skeleton className="h-20 rounded-lg" /> : !now.past.length ? <p className="text-sm text-muted-foreground">{now.trades ? say("None since you chose it. Well done!") : say("None yet. We look at every trade you open from now on.")}</p> : <PastList s={now} />}
        </Panel>
        <Panel folds title={say("Kind reminders")} icon={BellRing}>
          <p className="text-sm leading-relaxed">{say("When a trade goes past one of your rules, the bell at the top tells you, once for each trade and rule. For open trades it needs a connected exchange, so we know they are still open.")}</p>
          <p className="mt-2 text-sm"><Link href="/settings#notifications" className="font-semibold text-primary hover:underline">{say("Get them on your phone too")}</Link></p>
          <p className="mt-3 border-t border-border/60 pt-3 text-xs leading-relaxed text-muted-foreground">{say("We don't check your leverage or your stop-loss orders, so those stay with you.")} {say("A reminder is about your own rules. It never tells you to buy or sell.")}</p>
        </Panel>
      </div>
    </div>

    <AlertDialog>
      <AlertDialogTrigger className="text-sm text-muted-foreground hover:text-foreground hover:underline">{say("Stop using a strategy")}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{say("Stop using this strategy?")}</AlertDialogTitle><AlertDialogDescription>{say("Your rules are forgotten and the reminders stop. Your trades stay as they are, and you can choose a strategy again at any time.")}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{say("Keep it")}</AlertDialogCancel><AlertDialogAction onClick={() => save.mutate(null)}>{say("Stop using it")}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}

const SHOWN = 6;
function PastList({ s }: { s: Score }) {
  const [all, setAll] = useState(false);
  return <>
    <ul className="divide-y divide-border/60">
      {(all ? s.past : s.past.slice(0, SHOWN)).map(p => (
        <li key={p.id}><Link href={`/trade/${p.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/50">
          <CoinLogo symbol={p.symbol} size={26} />
          <span className="min-w-0 flex-1"><bdi className="block truncate font-medium">{coinTitle(coinOf(p.symbol))}</bdi><span className="block text-xs text-muted-foreground">{when(p.openedAt, { day: "numeric", month: "short" })} · {pastText(p.rules)}</span></span>
          <Amount v={p.net} className="shrink-0 font-semibold" />
        </Link></li>
      ))}
    </ul>
    {s.past.length > SHOWN && !all && <Button variant="ghost" size="sm" onClick={() => setAll(true)}>{say("Show more")}</Button>}
  </>;
}

/** The trades that are open now, beside the plan. */
function OpenNow() {
  const { data } = usePlanOpen();
  return (
    <Panel title={say("Your open trades")} icon={Layers} note={data?.by ? <>{say("Prices now")}: <Out href={data.page!}>{credit(data.by)}</Out></> : undefined}>
      {!data ? <Skeleton className="h-20 rounded-lg" /> : !data.open.length ? <p className="text-sm text-muted-foreground">{say("No open trades right now.")}</p>
        : <ul className="divide-y divide-border/60">{data.open.map(o => <OpenLine key={o.id} o={o} />)}</ul>}
    </Panel>
  );
}
function OpenLine({ o }: { o: OpenTrade }) {
  const past = Object.keys(o.rules).length > 0, moved = o.moved == null ? null : Math.round(Math.abs(o.moved) * 1000) / 10;
  return (
    <li><Link href={`/trade/${o.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/50">
      <CoinLogo symbol={o.symbol} size={26} />
      <span className="min-w-0 flex-1">
        <span className="block truncate"><bdi className="font-medium">{coinTitle(coinOf(o.symbol))}</bdi> <span className="text-xs text-muted-foreground">{o.side === "long" ? say("Long") : say("Short")}</span></span>
        <span className="block text-xs text-muted-foreground">{say("Open for {time}", { time: holdText(o.hoursOpen) })}{moved ? ` · ${o.moved! > 0 ? say("{n}% your way", { n: moved }) : say("{n}% against you", { n: moved })}` : ""}{o.before ? ` · ${say("opened before this plan")}` : ""}{o.upToDate ? "" : ` · ${say("as of your last update")}`}</span>
      </span>
      {past ? <span className="max-w-[45%] shrink-0 rounded-lg bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-800 dark:text-amber-300">{say("Past your plan")}: {listed((Object.keys(o.rules) as RuleId[]).map(id => PAST[id]()))}</span>
        : <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"><CircleCheck aria-hidden className="h-4 w-4" />{say("In your plan")}</span>}
    </Link></li>
  );
}
/** Beside an open trade the numbers are already told, so a word is enough. */
const PAST: Record<RuleId, () => string> = {
  max_loss: () => say("loss limit"), max_hold: () => say("time"), win_hold: () => say("time"), max_size: () => say("size"), max_per_day: () => say("trades that day"),
  stop_after_losses: () => say("losses that day"), wait_after_loss: () => say("soon after a loss"), no_night: () => say("at night"), buy_only: () => say("short trade"),
};
