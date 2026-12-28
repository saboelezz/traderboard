import { ChartColumn, ExternalLink, Fuel, Landmark } from "lucide-react";
import { Fill } from "@/components/Fill";
import { Flag } from "@/components/Flag";
import { inOwnWords } from "@/lib/news-about";
import { CoinLogo } from "@/components/CoinLogo";
import { listed, say, when } from "@/lib/say";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/get-json";

/**
 * News by day (api-server/src/lib/news.ts). Every story opens its own page at the source. Public bodies that allow it are
 * summarised in their own words; for the others the site says in its words what the headline is about (news-about.ts).
 */
export type Subject = "rates" | "prices" | "jobs" | "trade" | "energy" | "budget" | "crypto" | "growth" | "markets";
export interface Article {
  id: string; title: string; body: string; url: string; publishedAt: string;
  source: string; topic: "crypto" | "economy" | "official"; lang: string;
  crypto: boolean; open: boolean;
  /** Only a headline: it opens the outlet's own page. */
  link: boolean;
  /** What it is about, when that can move the whole market. */
  subject: Subject | null;
  /** The same in more detail (news-about.ts). */
  about: string | null;
  /** Where the source is at home: "us", "eu", or "" for no single country. */
  country: string;
  /** Coins it is about. With `whole` it names none but can move them all. */
  logos: string[]; whole: boolean;
  coins: string[]; also: string[];
}
/** `checkedAt`: when a source last answered, on the server's clock, where it is `now`. */
export interface NewsData { articles: Article[]; sources: string[]; activeAssets: string[]; now: number; checkedAt: number; asked: number; answering: number }

export const SUBJECTS: Subject[] = ["rates", "prices", "jobs", "growth", "trade", "energy", "budget", "crypto", "markets"];
export const subjectName = (s: Subject): string => ({
  rates: say("Interest rates"), prices: say("Inflation"), jobs: say("Jobs"), growth: say("Growth"), trade: say("Trade and tariffs"), energy: say("Oil"),
  budget: say("Government budgets"), crypto: say("Crypto"), markets: say("Big market moves"),
})[s];

/** Stories of the last day say how long ago; the rest show their time, under their day. */
export function timeOf(date: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
  if (mins < 60) return say("{n} min ago", { n: mins });
  if (mins < 24 * 60) return say("{n} h ago", { n: Math.floor(mins / 60) });
  return new Date(date).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
export function dayOf(date: string): string {
  const d = new Date(date), y = new Date();
  if (d.toDateString() === y.toDateString()) return say("Today");
  y.setDate(y.getDate() - 1);
  return d.toDateString() === y.toDateString() ? say("Yesterday") : when(d, { weekday: "long", day: "numeric", month: "long" });
}

/** What a story is about, as the coin's own logo: the coins it names, or Bitcoin when it can move the whole market. */
function StoryLogos({ a }: { a: Article }) {
  const told = a.whole ? say("Can move the whole market, Bitcoin first") : a.logos.length ? listed(a.logos) : say("Not about a coin");
  if (!a.logos.length) {
    const Icon = a.source === "US Energy Information Administration" ? Fuel : a.topic === "economy" ? ChartColumn : Landmark;
    return <span title={told} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon role="img" aria-label={told} className="h-3.5 w-3.5" /></span>;
  }
  return <span role="img" aria-label={told} title={told} className="inline-flex shrink-0 -space-x-2 rtl:space-x-reverse">{a.logos.map(c => <CoinLogo key={c} symbol={c} size={24} className="ring-2 ring-card" />)}</span>;
}

/** One story, the same for every source: its country and coin, the headline, a sentence or two, and the way to its own page. */
export function Story({ a, fresh, day }: { a: Article; fresh?: boolean; /** Say the day too: the list isn't split by day. */ day?: boolean }) {
  const old = Date.now() - Date.parse(a.publishedAt) >= 86_400_000;
  return (
    <a href={a.url} target="_blank" rel="noopener noreferrer" className="group flex gap-3 px-4 py-3 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
      <span className="flex h-6 w-[4.75rem] shrink-0 items-center gap-2 max-md:h-auto max-md:w-12 max-md:flex-col"><Flag country={a.country} /><StoryLogos a={a} /></span>
      <div className="min-w-0 flex-1 space-y-1">
        {/* A story keeps its own language and direction. */}
        <h3 dir="auto" lang={a.lang} className="text-[15px] font-semibold leading-snug group-hover:text-primary">{a.title}</h3>
        {a.body ? <p dir="auto" lang={a.lang} className="text-sm leading-relaxed text-muted-foreground max-md:line-clamp-2">{a.body}</p> : <p className={cn("text-sm leading-relaxed text-muted-foreground", a.subject && "max-md:hidden")}>{inOwnWords(a.about, a.source)}</p>}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-medium text-primary group-hover:underline">{say("Read it at {name}", { name: a.source })}<ExternalLink aria-hidden className="h-3 w-3 shrink-0" /></span>
          <span aria-hidden>·</span>
          <bdi className="tabular-nums">{day && old ? when(a.publishedAt, { month: "short", day: "numeric" }) : timeOf(a.publishedAt)}</bdi>
          {a.subject && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">{subjectName(a.subject)}</span>}
          {fresh && <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{say("New")}</span>}
          {a.also.length > 0 && <span>{say("Also on {names}", { names: listed(a.also) })}</span>}
        </p>
      </div>
    </a>
  );
}

/** What a licence asks to be said, in its own words. */
const LICENCES: [who: string[], words: string, page: string][] = [
  [["HM Treasury", "GOV.UK", "UK Office for National Statistics"], "Contains public sector information licensed under the Open Government Licence v3.0.", "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"],
  [["Eurostat", "European Commission"], "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"],
  [["Statistics Canada"], "Adapted from Statistics Canada. This does not constitute an endorsement by Statistics Canada of this product.", "https://www.statcan.gc.ca/en/terms-conditions/open-licence"],
  [["Financial Services Agency of Japan"], "Public Data License (Version 1.0)", "https://www.digital.go.jp/en/resources/open_data/public_data_license_v1.0"],
];
/** Where the words come from, at the end of the list. */
export function NewsCredits({ sources }: { sources: string[] }) {
  return (
    <div className="space-y-1 text-[11px] text-muted-foreground">
      <p>{say("Summaries of official news are the sources' own text, shortened by TraderBoard; the originals are free on their websites. For other outlets, TraderBoard says in its own words what the headline is about. The sources don't endorse TraderBoard, and nothing here is advice to trade.")}{" "}
        <Fill text={say("Headlines of news outlets are found through the {gdelt}.")} parts={{ gdelt: <a href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer" className="underline">GDELT Project</a> }} /></p>
      <p dir="ltr" lang="en" className="rtl:text-right">{LICENCES.map(([who, words, page]) => [who.filter(w => sources.includes(w)), words, page] as const).filter(([who]) => who.length).map(([who, words, page]) => <span key={page} className="me-3">{who.join(", ")}: <a href={page} target="_blank" rel="license noopener noreferrer" className="underline">{words}</a></span>)}</p>
    </div>
  );
}

/** Outlets whose headlines can't be shown here without a paid contract: their own pages on the subject. */
const SEE_ALSO: [name: string, page: string, search: string][] = [
  ["Reuters", "https://www.reuters.com/markets/", "https://www.reuters.com/site-search/?query="], ["AP", "https://apnews.com/business", "https://apnews.com/search?q="],
  ["Bloomberg", "https://www.bloomberg.com/markets", "https://www.bloomberg.com/search?query="], ["Financial Times", "https://www.ft.com/markets", "https://www.ft.com/search?q="],
  ["The Wall Street Journal", "https://www.wsj.com/finance", "https://www.wsj.com/search?query="],
];
const WORDS: Record<Subject, string> = { rates: "interest rates", prices: "inflation", jobs: "jobs report", growth: "economic growth", trade: "tariffs", energy: "oil prices", budget: "budget deficit", crypto: "cryptocurrency", markets: "stock market" };
export function SeeAlso({ subject }: { subject?: Subject }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span>{subject ? say("{subject} at:", { subject: subjectName(subject) }) : say("Read more at:")}</span>
      {SEE_ALSO.map(([name, page, search]) => <a key={name} href={subject ? search + encodeURIComponent(WORDS[subject]) : page} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><bdi>{name}</bdi><ExternalLink aria-hidden className="h-3 w-3" /></a>)}
    </p>
  );
}

/** Both pages with news share one copy. */
export const useNews = (lang: string) => useQuery<NewsData>({
  queryKey: ["news", lang],
  queryFn: () => getJson(`/api/tba/news?lang=${lang}`),
  staleTime: 30_000, refetchInterval: 60_000, refetchOnWindowFocus: "always",
});
