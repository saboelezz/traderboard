import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { BarChart3, BrainCircuit, Compass, ExternalLink, GraduationCap, HeartPulse, Library as LibraryIcon, Search as SearchIcon, ShieldAlert, SlidersHorizontal, Sparkles, Star, Users, X, type LucideIcon } from "lucide-react";
import { PageHead } from "@/components/Panel";
import { ResearchTabs } from "@/pages/Research";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { sourceOf } from "@/components/Works";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { FOUND } from "@/lib/library-found";
import { useLibraryText } from "@/lib/library-text";
import { say } from "@/lib/say";
import { isPhone } from "@/lib/cards";
import { useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * The public research library: every study and book behind TraderBoard. It starts with a question, then shows the answers in our own
 * words; the works we have not summed up are one click away. Open to everyone, signed in or not. Data: GET /api/library.
 */

type Stream = "strategies" | "biases" | "emotions" | "social" | "risk" | "markets" | "fixes";
export const STREAMS: Stream[] = ["strategies", "biases", "emotions", "social", "risk", "markets", "fixes"];
export interface Item {
  id: string; doi: string | null; url?: string; title: string; authors: string[]; more: boolean; year: number | null; venue: string | null;
  kind: "study" | "review" | "book"; cited: number; stream: Stream; topic: string;
  market: "crypto" | "stocks" | "futures" | "lab" | "general"; core: boolean; found?: string; habit?: string; strategies?: string[];
}
interface Data { built: string; source: string; items: Item[] }

const ICONS: Record<Stream, LucideIcon> = { strategies: Compass, biases: BrainCircuit, emotions: HeartPulse, social: Users, risk: ShieldAlert, markets: BarChart3, fixes: Sparkles };
const PAGE = isPhone() ? 8 : 20;
/** What is being looked for. Kept on this device, so the library is as it was left. `every`: also the works we have not summed up. */
const START = { stream: "all", q: "", topic: "all", kind: "all", market: "all", from: "all", to: "all", every: false, habit: false, sort: "cited" };
type Search = typeof START;
const readSearch = (x: unknown): Search | null => {
  if (!x || typeof x !== "object") return null;
  const kept = Object.entries(x).filter(([k, v]) => k in START && typeof v === typeof START[k as keyof Search]);
  return { ...START, ...Object.fromEntries(kept) };
};
/** A work about a strategy may stand under another subject too, such as day trading. */
const inStream = (i: Item, s: string) => s === "all" || i.stream === s || (s === "strategies" && !!i.strategies);
const inTopic = (i: Item, t: string) => t === "all" || i.topic === t || !!i.strategies?.some(s => t === `st_${s}`);

export function useLibrary() {
  return useQuery<Data>({ queryKey: ["library"], queryFn: () => getJson("/api/library"), staleTime: 3_600_000 });
}

/** `open` for visitors who are not signed in: the library stands alone. */
export default function Library({ open }: { open?: boolean }) {
  const { t } = useI18n();
  const lx = useLibraryText();
  const { data, isLoading, isError, refetch } = useLibrary();
  const [f, setF] = useKept<Search>("tb_library2", START, readSearch), { stream, q, topic, kind, market, from, to, every, habit, sort } = f;
  const [limit, setLimit] = useState(PAGE), [here, navigate] = useLocation();
  const set = (patch: Partial<Search>) => { setF(now => ({ ...now, ...patch })); setLimit(PAGE); };
  // A habit's or a strategy's page asks for its subject. The address is cleared, so the next choice is not undone on coming back.
  const asked = new URLSearchParams(useSearch()).get("topic");
  useEffect(() => { if (!asked) return; setF({ ...START, topic: asked }); setLimit(PAGE); navigate(here, { replace: true }); }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = data?.items ?? [];
  const years = useMemo(() => {
    const ys = items.map(i => i.year).filter((y): y is number => y != null);
    if (!ys.length) return [];
    const decades: number[] = [];
    for (let d = Math.floor(Math.min(...ys) / 10) * 10; d <= Math.max(...ys); d += 10) decades.push(d);
    return decades;
  }, [items]);
  // The subjects of the chosen question, those with the most answers first.
  const topics = useMemo(() => {
    if (stream === "all") return [];
    const mine = items.filter(i => inStream(i, stream)), names = stream === "strategies" ? mine.flatMap(i => i.strategies ?? []).map(s => `st_${s}`) : mine.map(i => i.topic);
    const weight = (x: string) => mine.filter(i => inTopic(i, x)).reduce((n, i) => n + (i.core ? 1000 : 1), 0);
    return [...new Set(names)].map(x => [x, weight(x)] as const).sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }, [items, stream]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = items.filter(i =>
    inStream(i, stream) && inTopic(i, topic)
    && (kind === "all" || i.kind === kind)
    && (market === "all" || i.market === market)
    && (from === "all" || (i.year ?? 0) >= Number(from))
    && (to === "all" || (i.year ?? 9999) < Number(to) + 10)
    && (!habit || !!i.habit)
    && words.every(w => `${i.title} ${i.authors.join(" ")} ${i.venue ?? ""} ${i.found ?? ""} ${lx(`t_${i.topic}`)}`.toLowerCase().includes(w)))
    .sort((a, b) => (sort === "cited" ? (b.core ? 1 : 0) - (a.core ? 1 : 0) || b.cited - a.cited
      : sort === "newest" ? (b.year ?? 0) - (a.year ?? 0) : (a.year ?? 9999) - (b.year ?? 9999)));
  // Our own words first. Where we have none for this search, the works themselves are shown at once.
  const summed = hits.filter(i => i.core), whole = every || !summed.length, shown = whole ? hits : summed;
  const extra = [kind, market, from, to].filter(v => v !== "all").length + (habit ? 1 : 0) + (sort !== "cited" ? 1 : 0), [more, setMore] = useState(false);
  const browsing = stream === "all" && topic === "all" && !words.length && !extra;
  const count = (s: Stream) => items.filter(i => inStream(i, s)).length;

  return (
    <div className={cn("space-y-5 pb-10", open && "mx-auto max-w-5xl")}>
      <div className="space-y-4">
        <PageHead icon={open ? LibraryIcon : GraduationCap} title={open ? lx("libTitle") : t("nav.research")} question={say("What studies and books say about trading, in plain words. Every answer links to its source.")} />
        <ResearchTabs open={open} />
      </div>

      {isLoading ? <Skeleton className="h-96 w-full rounded-xl" /> : isError || !data ? (
        <div className="rounded-xl border border-border p-4 text-sm space-y-2">
          <p>{lx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{lx("retry")}</Button>
        </div>
      ) : <>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <SearchIcon aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={q} onChange={e => set({ q: e.target.value })} placeholder={say("Search, for example: losses, sleep, day trading")} aria-label={say("Search the library")}
                className="h-12 w-full rounded-xl border border-input bg-card pe-3 ps-11 text-base" />
            </div>
            <Button variant="outline" aria-expanded={more} onClick={() => setMore(m => !m)} className="h-12 shrink-0 gap-2 rounded-xl"><SlidersHorizontal aria-hidden className="h-4 w-4" />{say("Filters")}{extra > 0 && <bdi className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{extra}</bdi>}</Button>
          </div>
          {more && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card p-3">
              <Pick label={lx("kind")} value={kind} onChange={v => set({ kind: v })}
                options={[["all", lx("any")], ["study", lx("studies")], ["review", lx("reviews")], ["book", lx("books")]]} />
              <Pick label={lx("market")} value={market} onChange={v => set({ market: v })}
                options={[["all", lx("any")], ...(["crypto", "stocks", "futures", "lab", "general"] as const).map(m => [m, lx(`m_${m}`)] as [string, string])]} />
              <Pick label={lx("from")} value={from} onChange={v => set({ from: v })} options={[["all", lx("any")], ...years.map(y => [String(y), `${y}s`] as [string, string])]} />
              <Pick label={lx("to")} value={to} onChange={v => set({ to: v })} options={[["all", lx("any")], ...years.map(y => [String(y), `${y}s`] as [string, string])]} />
              <Pick label={lx("sort")} value={sort} onChange={v => set({ sort: v })}
                options={[["cited", lx("byCited")], ["newest", lx("byNewest")], ["oldest", lx("byOldest")]]} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={habit} onChange={e => set({ habit: e.target.checked })} className="h-4 w-4 accent-primary" />{lx("habitOnly")}</label>
            </div>
          )}
        </div>

        {browsing ? (
          <section>
            <h2 className="mb-2 font-semibold">{say("What would you like to know?")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {STREAMS.map(s => { const Icon = ICONS[s]; return (
                <li key={s} className="sm:first:col-span-2 lg:first:col-span-3">
                  <button type="button" onClick={() => set({ stream: s, topic: "all" })} className="flex h-full w-full items-start gap-3 rounded-xl border border-border bg-card p-4 text-start transition-colors hover:border-primary/60 hover:bg-primary/5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden className="h-5 w-5" /></span>
                    <span className="min-w-0"><span className="block font-semibold leading-snug">{lx(`q_${s}`)}</span><span className="mt-1 block text-xs text-muted-foreground">{lx(`s_${s}`)} · {lx("count", { n: count(s) })}</span></span>
                  </button>
                </li>
              ); })}
            </ul>
          </section>
        ) : (
          <nav aria-label={say("What would you like to know?")} className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              <Chip on={stream === "all"} onClick={() => set({ stream: "all", topic: "all" })}>{lx("any")}</Chip>
              {STREAMS.map(s => { const Icon = ICONS[s]; return <Chip key={s} on={stream === s} onClick={() => set({ stream: s, topic: "all" })}><Icon aria-hidden className="h-3.5 w-3.5" />{lx(`s_${s}`)}</Chip>; })}
            </div>
            {stream !== "all" && (
              <div className="rounded-xl bg-muted/50 p-4">
                <p className="text-lg font-bold leading-snug">{lx(`q_${stream}`)}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{lx(`s_${stream}Text`)}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {topics.map(x => <Chip key={x} small on={topic === x} onClick={() => set({ topic: topic === x ? "all" : x })}>{lx(`t_${x}`)}</Chip>)}
                </div>
              </div>
            )}
          </nav>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-semibold">{topic !== "all" ? lx(`t_${topic}`) : browsing ? say("A good place to start") : say("What we found")}</h2>
            <p className="text-sm text-muted-foreground">{lx("count", { n: shown.length })}{!browsing && <button type="button" onClick={() => set(START)} className="ms-3 inline-flex items-center gap-1 font-semibold text-primary hover:underline"><X aria-hidden className="h-3.5 w-3.5" />{say("Start over")}</button>}</p>
          </div>
          {shown.length === 0 ? <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{say("Nothing found. Try another word, or start over.")}</p>
            : <div className="divide-y divide-border rounded-xl border border-border bg-card">{shown.slice(0, limit).map(i => <Row key={i.id} i={i} open={open} onTopic={v => set({ ...START, topic: v })} />)}</div>}
          <div className="flex flex-wrap justify-center gap-2">
            {shown.length > limit && <Button variant="outline" size="sm" onClick={() => setLimit(l => l + PAGE)}>{lx("more")}</Button>}
            {!whole && shown.length <= limit && hits.length > summed.length && <Button variant="outline" size="sm" onClick={() => { setF(now => ({ ...now, every: true })); setLimit(l => l + PAGE); }}>{say("Show [n|# more study|# more studies], not summed up yet", { n: hits.length - summed.length })}</Button>}
          </div>
        </section>

        <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">{lx("how")}</summary>
          <p className="mt-2 leading-relaxed text-muted-foreground">{lx("howText")} {say("For a book, the line says in our own words what it is about.")}</p>
        </details>
      </>}
    </div>
  );
}

/** What it found, in our words, then the work itself. Its subject and its habit lead on. */
function Row({ i, open, onTopic }: { i: Item; open?: boolean; onTopic: (topic: string) => void }) {
  const { lang } = useI18n();
  const lx = useLibraryText();
  const chip = "rounded-full border border-border px-2 py-px";
  return (
    <article className="px-4 py-3.5">
      {i.found && <p className="mb-1 flex items-start gap-2 leading-relaxed"><Star role="img" aria-label={lx("core")} className="mt-1.5 h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-500" /><span>{FOUND[lang]?.[i.found] ?? i.found}</span></p>}
      <div className={cn(i.found && "ps-[22px]")}>
        <a href={sourceOf(i)} target="_blank" rel="noreferrer" dir="ltr" className={cn("group block text-start leading-snug", i.found ? "text-sm" : "font-medium")}>
          <span className="text-primary group-hover:underline">{i.title}</span><ExternalLink aria-label={lx(i.doi || i.url ? "open" : "scholar")} className="ms-1 inline h-3 w-3 align-[-1px] text-primary" />
        </a>
        <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{i.authors.join(", ")}{i.more ? " et al." : ""}{i.year ? ` (${i.year})` : ""}{i.venue ? ` · ${i.venue}` : ""}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <button type="button" onClick={() => onTopic(i.topic)} className={cn(chip, "tap font-medium text-foreground hover:border-primary/60")}>{lx(`t_${i.topic}`)}</button>
          {i.market !== "general" && <span className={chip}>{lx(`m_${i.market}`)}</span>}
          {i.kind !== "study" && <span className={chip}>{i.kind === "book" ? say("Book") : say("Review")}</span>}
          {i.habit && open && <span className={chip}>{lx("habitLink", { h: lx(`h_${i.habit}`) })}</span>}
          {i.habit && !open && <Link href={`/research?habit=${i.habit}`} className="rounded-full border border-primary/40 bg-primary/5 px-2 py-px text-primary hover:underline">{lx("habitLink", { h: lx(`h_${i.habit}`) })}</Link>}
          {i.cited > 0 && <span>{lx("cited", { n: i.cited.toLocaleString("en-US") })}</span>}
        </div>
      </div>
    </article>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}
        className={cn("h-8 rounded-md border bg-background px-1.5 text-sm text-foreground max-w-[12rem]", value !== "all" && value !== "cited" ? "border-primary" : "border-input")}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

const Chip = ({ on, small, onClick, children }: { on: boolean; small?: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 font-medium", small ? "h-7 text-xs" : "h-8 text-sm", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60")}>{children}</button>
);
