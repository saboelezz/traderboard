import { say } from "@/lib/say";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearch } from "wouter";
import { Newspaper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LiveSince } from "@/components/Live";
import { NewsCredits, SeeAlso, Story, SUBJECTS, dayOf, subjectName, useNews, type Article, type Subject } from "@/components/NewsBits";
import { PageHead } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";
import { isPhone } from "@/lib/cards";
import { cn } from "@/lib/utils";

const PAGE = isPhone() ? 12 : 25;
const TOPICS = [["all", "All news"], ["big", "Can move the market"], ["mine", "My coins"], ["crypto", "Crypto"], ["economy", "Economy"], ["official", "Governments and central banks"]] as const;
type Topic = (typeof TOPICS)[number][0];

/** The choices made on the list, kept while another page is open. */
let last = { topic: "all" as Topic, subject: "all" as Subject | "all", source: "all", coin: "all", own: false, shown: PAGE };

export default function News() {
  const { t, lang } = useI18n();
  const wanted = new URLSearchParams(useSearch()).get("topic");
  const [topic, setTopic] = useState<Topic>(TOPICS.find(([k]) => k === wanted)?.[0] ?? last.topic);
  const [subject, setSubject] = useState(last.subject);
  const [source, setSource] = useState(last.source);
  const [coin, setCoin] = useState(last.coin);
  const [own, setOwn] = useState(last.own);
  const [shown, setShown] = useState(last.shown);
  const { data, isLoading, isError, refetch, isFetching, dataUpdatedAt } = useNews(lang);
  // Stories that came in while the page was open.
  const seen = useRef<{ lang: string; ids: Set<string> } | null>(null);
  if (data && seen.current?.lang !== lang) seen.current = { lang, ids: new Set(data.articles.map(a => a.id)) };
  useEffect(() => { last = { topic, subject, source, coin, own, shown }; }, [topic, subject, source, coin, own, shown]);

  const list = useMemo(() => (data?.articles ?? []).filter(a =>
    (topic === "all" || (topic === "mine" ? a.coins.length > 0 : topic === "big" ? !!a.subject && (subject === "all" || a.subject === subject) : topic === "crypto" ? a.crypto : a.topic === topic))
    && (source === "all" || a.source === source || a.also.includes(source))
    && (coin === "all" || a.coins.includes(coin))
    && (!own || a.lang === lang)), [data, topic, subject, source, coin, own, lang]);
  // Only coins the current stories mention, so no choice leads to an empty list by itself.
  const coins = useMemo(() => [...new Set((data?.articles ?? []).flatMap(a => a.coins))].sort(), [data]);
  const days = useMemo(() => {
    const m = new Map<string, Article[]>();
    for (const a of list.slice(0, shown)) m.set(dayOf(a.publishedAt), [...(m.get(dayOf(a.publishedAt)) ?? []), a]);
    return [...m];
  }, [list, shown, lang]);
  const pick = (change: () => void) => { change(); setShown(PAGE); };
  const chip = (on: boolean) => cn("rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground");

  return (
    <div className="space-y-4">
      <PageHead icon={Newspaper} title={t("nav.news")} question={say("Official news from governments, central banks and statistics offices, and headlines from major outlets. New stories appear by themselves.")}>
        {data && data.checkedAt > 0 && <LiveSince age={(data.now - data.checkedAt) / 1000} got={dataUpdatedAt} within={5 * 60} title={say("{a} of {b} official sources answer now", { a: data.answering, b: data.asked })} />}
      </PageHead>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      ) : isError || !data ? (
        <div className="rounded-xl border border-border bg-card p-8 flex flex-col items-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">{say("Failed to load news. Please try again later.")}</p>
          <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>{say("Try again")}</Button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {TOPICS.map(([k, label]) => <button key={k} type="button" aria-pressed={topic === k} onClick={() => pick(() => setTopic(k))} className={chip(topic === k)}>{say(label)}</button>)}
              {lang !== "en" && (own || data.articles.some(a => a.lang === lang)) && <button type="button" aria-pressed={own} onClick={() => pick(() => setOwn(!own))} className={chip(own)}>{say("Only in {language}", { language: t(`lang.${lang}`) })}</button>}
            </div>
            {topic === "big" && (
              <div className="space-y-2 rounded-lg bg-muted/40 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {(["all", ...SUBJECTS.filter(s => s === subject || data.articles.some(a => a.subject === s))] as const).map(s => <button key={s} type="button" aria-pressed={subject === s} onClick={() => pick(() => setSubject(s))} className={chip(subject === s)}>{s === "all" ? say("Every subject") : subjectName(s)}</button>)}
                </div>
                <SeeAlso subject={subject === "all" ? undefined : subject} />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap gap-2">
              {coins.length > 0 && (
                <select aria-label={say("Coin")} value={coin} onChange={e => pick(() => setCoin(e.target.value))} className="h-8 max-w-full rounded-md border border-input bg-background px-2 text-xs text-foreground">
                  <option value="all">{say("Any coin")}</option>
                  {[...new Set(coin === "all" ? coins : [...coins, coin])].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              <select aria-label={say("Outlet")} value={source} onChange={e => pick(() => setSource(e.target.value))} className="h-8 max-w-full rounded-md border border-input bg-background px-2 text-xs text-foreground">
                <option value="all">{say("All outlets ({n})", { n: data.sources.length })}</option>
                {[...data.sources].sort((a, b) => a.localeCompare(b)).map(x => <option key={x} value={x}>{x}</option>)}
              </select>
              </div>
              <span>{say("Stories: {n}", { n: list.length })}</span>
            </div>
          </div>

          {list.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 flex flex-col items-center gap-2 text-center">
              <Newspaper className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">{say("No recent stories match. Try another topic or outlet.")}</p>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              {days.map(([day, stories]) => (
                <section key={day} aria-label={day}>
                  <h2 className="border-b border-border bg-muted/50 px-4 py-2 text-xs font-semibold text-muted-foreground">{day}</h2>
                  <ul className="divide-y divide-border border-b border-border">
                    {stories.map(a => (
                      <li key={a.id}>
                        <Story a={a} fresh={!seen.current?.ids.has(a.id)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          {list.length > shown && <div className="flex justify-center"><Button variant="outline" size="sm" onClick={() => setShown(shown + PAGE)}>{say("Show more")}</Button></div>}
          <NewsCredits sources={data.sources} />
        </>
      )}
    </div>
  );
}
