import { useEffect, useMemo, useRef } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { BookOpen, Bitcoin, ArrowUpRight, BrainCircuit, Compass, GraduationCap, Info, Clock, LibraryBig, Sparkles } from "lucide-react";
import { Amount } from "@/components/Amount";
import DateChooser from "@/components/DateChooser";
import { PageHead, PageTabs, Panel } from "@/components/Panel";
import { useBehaviorLines } from "@/components/ReviewLines";
import { Sourced } from "@/components/Sourced";
import { Skeleton } from "@/components/ui/skeleton";
import type { DateRange } from "@/lib/dates";
import { say } from "@/lib/say";
import { useI18n } from "@/lib/i18n";
import { useResearchText, type TopicId } from "@/lib/research-text";
import { useReviewData, type Pattern, type PatternId } from "@/lib/review-data";
import { useReviewText } from "@/lib/review-text";
import { spanDates } from "@/lib/span";
import { useDates } from "@/lib/use-dates";
import { oneOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * Research: "Why does TraderBoard look at these habits?" A list of habits with the trader's own result beside each, and
 * for the one opened: how it did in their trades, what studies found, and the studies. Full list: docs/RESEARCH_LIBRARY.md.
 */

type Market = "S" | "F" | "C" | "L" | "R" | "T";
interface Study { cite: string; title: string; market: Market; url?: string }
interface Topic { id: TopicId; pages: { href: string; nav: string }[]; studies: Study[] }

const scholar = (title: string) => `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${title}"`)}`;

const TOPICS: Topic[] = [
  {
    id: "held_losers",
    pages: [{ href: "/behavior", nav: "nav.behavior" }, { href: "/positions", nav: "nav.positions" }],
    studies: [
      { cite: "Odean 1998", title: "Are investors reluctant to realize their losses?", market: "S" },
      { cite: "Locke & Mann 2005", title: "Professional trader discipline and trade disposition", market: "F" },
      { cite: "Schatzmann & Haslhofer 2023", title: "Exploring investor behavior in Bitcoin: a study of the disposition effect", market: "C", url: "https://arxiv.org/abs/2010.12415" },
    ],
  },
  {
    id: "bigger_after_loss",
    pages: [{ href: "/behavior", nav: "nav.behavior" }, { href: "/trends", nav: "nav.trends" }],
    studies: [
      { cite: "Thaler & Johnson 1990", title: "Gambling with the house money and trying to break even", market: "L" },
      { cite: "Coval & Shumway 2005", title: "Do behavioral biases affect prices?", market: "F" },
      { cite: "Imas 2016", title: "The realization effect: Risk-taking after realized versus paper losses", market: "L" },
    ],
  },
  {
    id: "quick_after_loss",
    pages: [{ href: "/behavior", nav: "nav.behavior" }, { href: "/backtest", nav: "nav.backtest" }],
    studies: [
      { cite: "Lo, Repin & Steenbarger 2005", title: "Fear and greed in financial markets: A clinical study of day-traders", market: "S" },
    ],
  },
  {
    id: "busy_days",
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }, { href: "/income", nav: "nav.pnl" }],
    studies: [
      { cite: "Barber & Odean 2000", title: "Trading is hazardous to your wealth", market: "S" },
      { cite: "Barber, Lee, Liu & Odean 2014", title: "The cross-section of speculator skill: Evidence from day trading", market: "S" },
      { cite: "Chague, De-Losso & Giovannetti 2019", title: "Day trading for a living?", market: "F" },
    ],
  },
  {
    id: "late_night",
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }],
    studies: [
      { cite: "Killgore, Balkin & Wesensten 2006", title: "Impaired decision making following 49 h of sleep deprivation", market: "L" },
      { cite: "Venkatraman et al. 2011", title: "Sleep deprivation biases the neural mechanisms underlying economic preferences", market: "L" },
      { cite: "Kamstra, Kramer & Levi 2000", title: "Losing sleep at the market: The daylight saving anomaly", market: "S" },
    ],
  },
  {
    id: "feelings",
    pages: [{ href: "/behavior?look=mood", nav: "nav.behavior" }],
    studies: [
      { cite: "Seo & Barrett 2007", title: "Being emotional during decision making—good or bad?", market: "L" },
      { cite: "Fenton-O'Creevy et al. 2011", title: "Thinking, feeling and deciding: The influence of emotions on the decision making and performance of traders", market: "F" },
    ],
  },
  {
    id: "leverage",
    pages: [{ href: "/risk", nav: "nav.risk" }, { href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Heimer & Simsek 2019", title: "Should retail investors' leverage be limited?", market: "F" },
    ],
  },
  {
    id: "chasing",
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }, { href: "/income", nav: "nav.pnl" }],
    studies: [
      { cite: "Barber & Odean 2008", title: "All that glitters: The effect of attention and news on the buying behavior of individual and institutional investors", market: "S" },
      { cite: "Bouri, Gupta & Roubaud 2019", title: "Herding behaviour in cryptocurrencies", market: "C" },
      { cite: "Liu & Tsyvinski 2021", title: "Risks and returns of cryptocurrency", market: "C" },
    ],
  },
  {
    id: "rules",
    pages: [{ href: "/backtest", nav: "nav.backtest" }],
    studies: [
      { cite: "Gollwitzer 1999", title: "Implementation intentions: Strong effects of simple plans", market: "L" },
      { cite: "Harkin et al. 2016", title: "Does monitoring goal progress promote goal attainment? A meta-analysis of the experimental evidence", market: "R" },
    ],
  },
  {
    id: "learning",
    pages: [{ href: "/trends", nav: "nav.trends" }],
    studies: [
      { cite: "Feng & Seasholes 2005", title: "Do investor sophistication and trading experience eliminate behavioral biases in financial markets?", market: "S" },
      { cite: "Seru, Shumway & Stoffman 2010", title: "Learning by trading", market: "S" },
    ],
  },
  {
    id: "overconfidence",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Gervais & Odean 2001", title: "Learning to be overconfident", market: "T", url: "https://doi.org/10.2139/ssrn.36313" },
      { cite: "Statman, Thorley & Vorkink 2006", title: "Investor overconfidence and trading volume", market: "S", url: "https://doi.org/10.2139/ssrn.168472" },
      { cite: "Fenton-O'Creevy, Nicholson, Soane & Willman 2003", title: "Trading on illusions: Unrealistic perceptions of control and trading performance", market: "F", url: "https://doi.org/10.1348/096317903321208880" },
    ],
  },
  {
    id: "thrill",
    pages: [{ href: "/behavior?look=habits", nav: "nav.behavior" }],
    studies: [
      { cite: "Grinblatt & Keloharju 2009", title: "Sensation seeking, overconfidence, and trading activity", market: "S", url: "https://doi.org/10.3386/w12223" },
      { cite: "Dorn & Sengmueller 2009", title: "Trading as entertainment?", market: "S", url: "https://doi.org/10.2139/ssrn.891438" },
      { cite: "Delfabbro, King & Williams 2021", title: "The psychology of cryptocurrency trading: Risk and protective factors", market: "C", url: "https://doi.org/10.1556/2006.2021.00037" },
      { cite: "Andrade, Odean & Lin 2016", title: "Bubbling with excitement: An experiment", market: "L", url: "https://doi.org/10.2139/ssrn.2024549" },
    ],
  },
  {
    id: "crowd",
    pages: [{ href: "/strategies", nav: "nav.strategies" }],
    studies: [
      { cite: "Apesteguia, Oechssler & Weidenholzer 2020", title: "Copy trading", market: "L", url: "https://doi.org/10.1287/mnsc.2019.3508" },
      { cite: "Han, Hirshleifer & Walden 2022", title: "Social transmission bias and investor behavior", market: "T", url: "https://doi.org/10.3386/w24281" },
    ],
  },
  {
    id: "one_place",
    pages: [{ href: "/strategies", nav: "nav.strategies" }],
    studies: [
      { cite: "Goetzmann & Kumar 2008", title: "Equity portfolio diversification", market: "S", url: "https://doi.org/10.3386/w8686" },
      { cite: "Anderson 2013", title: "Trading and under-diversification", market: "S", url: "https://doi.org/10.2139/ssrn.871435" },
    ],
  },
  {
    id: "checking",
    pages: [],
    studies: [
      { cite: "Benartzi & Thaler 1995", title: "Myopic loss aversion and the equity premium puzzle", market: "T", url: "https://doi.org/10.3386/w4369" },
      { cite: "Larson, List & Metcalfe 2016", title: "Can myopic loss aversion explain the equity premium puzzle? Evidence from a natural field experiment with professional traders", market: "F", url: "https://doi.org/10.3386/w22605" },
    ],
  },
  {
    id: "ostrich",
    pages: [{ href: "/review", nav: "nav.review" }],
    studies: [
      { cite: "Karlsson, Loewenstein & Seppi 2009", title: "The ostrich effect: Selective attention to information", market: "S", url: "https://doi.org/10.2139/ssrn.772125" },
      { cite: "Sicherman, Loewenstein, Seppi & Utkus 2016", title: "Financial attention", market: "S", url: "https://doi.org/10.2139/ssrn.2339287" },
    ],
  },
  {
    id: "echo",
    pages: [],
    studies: [
      { cite: "Nickerson 1998", title: "Confirmation bias: A ubiquitous phenomenon in many guises", market: "R", url: "https://doi.org/10.1037/1089-2680.2.2.175" },
      { cite: "Cookson, Engelberg & Mullins 2023", title: "Echo chambers", market: "S", url: "https://doi.org/10.31235/osf.io/n2q9h" },
    ],
  },
  {
    id: "last_results",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Greenwood & Shleifer 2014", title: "Expectations of returns and expected returns", market: "S", url: "https://doi.org/10.3386/w18686" },
      { cite: "Rabin & Vayanos 2010", title: "The gambler's and hot-hand fallacies: Theory and applications", market: "T", url: "https://doi.org/10.2139/ssrn.954636" },
      { cite: "Malmendier & Nagel 2011", title: "Depression babies: Do macroeconomic experiences affect risk taking?", market: "S", url: "https://doi.org/10.3386/w14813" },
    ],
  },
  {
    id: "stop_loss",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Fischbacher, Hoffmann & Schudy 2017", title: "The causal effect of stop-loss and take-gain orders on the disposition effect", market: "L", url: "https://doi.org/10.1093/rfs/hhx016" },
      { cite: "Kaminski & Lo 2014", title: "When do stop-loss rules stop losses?", market: "S", url: "https://doi.org/10.2139/ssrn.968338" },
    ],
  },
  {
    id: "easy_apps",
    pages: [{ href: "/review", nav: "nav.review" }],
    studies: [
      { cite: "Barber & Odean 2002", title: "Online investors: Do the slow die first?", market: "S", url: "https://doi.org/10.2139/ssrn.219242" },
    ],
  },
  {
    id: "tired",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Kandasamy et al. 2014", title: "Cortisol shifts financial risk preferences", market: "L", url: "https://doi.org/10.1073/pnas.1317908111" },
      { cite: "Hirshleifer, Levi, Lourie & Teoh 2019", title: "Decision fatigue and heuristic analyst forecasts", market: "S", url: "https://doi.org/10.3386/w24293" },
    ],
  },
  {
    id: "pumps",
    pages: [{ href: "/behavior", nav: "nav.behavior" }],
    studies: [
      { cite: "Li, Shin & Wang 2018", title: "Cryptocurrency pump-and-dump schemes", market: "C", url: "https://doi.org/10.2139/ssrn.3267041" },
    ],
  },
  {
    id: "sunk_cost",
    pages: [{ href: "/positions", nav: "nav.positions" }],
    studies: [
      { cite: "Hafenbrack, Kinias & Barsade 2014", title: "Debiasing the mind through meditation: Mindfulness and the sunk-cost bias", market: "L", url: "https://doi.org/10.5465/ambpp.2013.11582abstract" },
    ],
  },
  {
    id: "round_numbers",
    pages: [],
    studies: [
      { cite: "Bhattacharya, Holden & Jacobsen 2012", title: "Penny wise, dollar foolish: Buy-sell imbalances on and around round numbers", market: "S", url: "https://doi.org/10.1287/mnsc.1110.1364" },
      { cite: "Urquhart 2017", title: "Price clustering in Bitcoin", market: "C", url: "https://doi.org/10.2139/ssrn.3001719" },
    ],
  },
];

const MARKET_STYLE: Record<Market, string> = {
  S: "border-sky-500/40 text-sky-400",
  F: "border-violet-500/40 text-violet-400",
  C: "border-amber-500/40 text-amber-400",
  L: "border-emerald-500/40 text-emerald-400",
  R: "border-border text-muted-foreground",
  T: "border-border text-muted-foreground",
};

// ── the list, and one habit at a time ────────────────────────────────────────

const GROUPS: { name: () => string; ids: TopicId[] }[] = [
  { name: () => say("What helps"), ids: ["rules", "feelings", "stop_loss", "learning"] },
  { name: () => say("After a loss"), ids: ["held_losers", "bigger_after_loss", "quick_after_loss", "sunk_cost"] },
  { name: () => say("Excitement and confidence"), ids: ["chasing", "pumps", "thrill", "overconfidence", "last_results"] },
  { name: () => say("Size and risk"), ids: ["leverage", "one_place", "round_numbers"] },
  { name: () => say("Time and energy"), ids: ["busy_days", "late_night", "tired", "checking", "easy_apps"] },
  { name: () => say("Other people and news"), ids: ["crowd", "echo", "ostrich"] },
];
const TOPIC = Object.fromEntries(TOPICS.map(x => [x.id, x])) as Record<TopicId, Topic>;
const topicId = oneOf(TOPICS.map(x => x.id));
/** The habits measured in the trader's own trades that a topic is about. The first is shown in the list. */
const MEASURED: Partial<Record<TopicId, PatternId[]>> = {
  held_losers: ["held_losers"], bigger_after_loss: ["bigger_after_loss"], quick_after_loss: ["quick_after_loss"], busy_days: ["busy_days"], late_night: ["late_night"], chasing: ["chasing", "lottery"], pumps: ["lottery"],
};
/** Topics that lean on another one's measure: told on opening them, not in the list, where it would look like a second result. */
const CLOSEST: Partial<Record<TopicId, PatternId[]>> = { thrill: ["busy_days"], easy_apps: ["busy_days"] };
const topicOf = (id: string | null | undefined): TopicId | null => (id === "lottery" ? "chasing" : topicId(id));
/** The same subject in the library. */
const SHELF: Record<TopicId, string> = {
  held_losers: "disposition", bigger_after_loss: "after_loss", quick_after_loss: "after_loss", busy_days: "overtrading", late_night: "sleep", feelings: "emotion_regulation", leverage: "leverage", chasing: "attention",
  rules: "implementation_intentions", learning: "learning", overconfidence: "overconfidence", thrill: "sensation_seeking", crowd: "social_trading", one_place: "diversification", checking: "myopic", ostrich: "ostrich",
  echo: "confirmation", last_results: "extrapolation", stop_loss: "stop_loss", easy_apps: "trading_apps", tired: "fatigue", pumps: "pump_dump", sunk_cost: "sunk_cost", round_numbers: "round_numbers",
};

function TopicList({ chosen, onPick, seen }: { chosen: TopicId; onPick: (id: TopicId) => void; seen: Map<string, Pattern> }) {
  const tx = useResearchText();
  return (
    <nav aria-label={say("Habits")} className="space-y-3">
      {GROUPS.map(g => (
        <div key={g.ids[0]}>
          <h3 className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.name()}</h3>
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

function TopicDetail({ topic, seen, range }: { topic: Topic; seen: Map<string, Pattern>; range: DateRange }) {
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
              <a href={s.url ?? scholar(s.title)} target="_blank" rel="noreferrer" dir="ltr" className="group min-w-0 flex-1 text-start"><span className="block text-sm font-medium leading-5 group-hover:text-primary group-hover:underline">{s.title}</span><span className="block text-xs text-muted-foreground">{s.cite}</span></a>
              <span className={cn("shrink-0 rounded-full border px-2 text-xs leading-5", MARKET_STYLE[s.market])}>{tx.markets[s.market]}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
          <p className="text-muted-foreground">{tx.legend}</p>
          <Link href={`/library?topic=${SHELF[topic.id]}`} className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"><LibraryBig aria-hidden className="h-3.5 w-3.5" />{say("More on this in the library")}</Link>
        </div>
      </section>
    </article>
  );
}

/** The habits, the strategies, and the library behind both. Visitors (`open`) have no habits of their own to look at. */
export const ResearchTabs = ({ open }: { open?: boolean }) => (
  <PageTabs label={useI18n().t("nav.research")} tabs={[...(open ? [] : [{ href: "/research", icon: BrainCircuit, name: say("Habits") }]), { href: "/strategy-guide", icon: Compass, name: say("Strategies") }, { href: "/library", icon: LibraryBig, name: say("Library") }]} />
);

/** What helped people in studies, in a line each; a click opens the habit it belongs to. */
const HELPED: { topic: TopicId; text: () => string; cite: string }[] = [
  { topic: "rules", text: () => say("A plan like “if this happens, I will do that” makes people much more likely to do what they meant to."), cite: "Gollwitzer 1999" },
  { topic: "feelings", text: () => say("People who could name what they felt made better decisions."), cite: "Seo & Barrett 2007" },
  { topic: "checking", text: () => say("In a test, professional traders who saw prices less often made 53% more profit."), cite: "Larson, List & Metcalfe 2016" },
];

export default function Research() {
  const { t } = useI18n(), tx = useResearchText(), [range, setRange] = useDates("last365"), [here, navigate] = useLocation(), detail = useRef<HTMLDivElement>(null);
  const { data, isLoading } = useReviewData(range), { habits } = useBehaviorLines(data);
  const seen = useMemo(() => new Map((data?.patterns ?? []).map(p => [p.id as string, p])), [data]);
  // What a link asks for, else the habit left open last time, else the one with the most to gain in the trader's own trades.
  const [kept, setKept] = useKept<TopicId | null>("tb_research_habit", null, topicId), asked = topicOf(new URLSearchParams(useSearch()).get("habit"));
  useEffect(() => { if (asked) setKept(asked); }, [asked, setKept]);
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
              <span className="font-semibold leading-snug">{h.text()}</span><span dir="ltr" className="text-xs text-muted-foreground">{h.cite}</span>
            </button></li>
          ))}
        </ul>
        {data && data.totals.finished > 0 && habits && <p className="mt-3 text-sm"><b>{tx.howTitle}:</b> {habits.text}</p>}
      </Panel>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="grid min-w-0 rounded-xl border border-border bg-card md:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="border-b border-border p-2 pt-3 md:border-b-0 md:border-e"><TopicList chosen={chosen} onPick={pick} seen={seen} /></div>
          <div ref={detail} className="min-w-0 scroll-mt-16 p-4 md:p-5"><div className="md:sticky md:top-16">{isLoading && !asked && !kept ? <Skeleton className="h-96 rounded-lg" /> : <TopicDetail topic={TOPIC[chosen]} seen={seen} range={range} />}</div></div>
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
