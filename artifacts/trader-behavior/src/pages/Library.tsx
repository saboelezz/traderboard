import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { BookOpen, ExternalLink, GraduationCap, Search as SearchIcon, Shapes, Star, Library as LibraryIcon } from "lucide-react";
import { PageHead, Panel } from "@/components/Panel";
import { ResearchTabs } from "@/pages/Research";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { FOUND } from "@/lib/library-found";
import { useLibraryText } from "@/lib/library-text";
import { say } from "@/lib/say";
import { useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * The public research library: every study and book behind TraderBoard, in six streams,
 * with filters. Open to everyone, signed in or not. Data: GET /api/library.
 */

type Stream = "biases" | "emotions" | "social" | "risk" | "markets" | "fixes";
export const STREAMS: Stream[] = ["biases", "emotions", "social", "risk", "markets", "fixes"];
export interface Item {
  id: string; doi: string | null; title: string; authors: string[]; more: boolean; year: number | null; venue: string | null;
  kind: "study" | "review" | "book"; cited: number; stream: Stream; topic: string;
  market: "crypto" | "stocks" | "futures" | "lab" | "general"; core: boolean; found?: string; habit?: string;
}
interface Data { built: string; source: string; items: Item[] }

const PAGE = 40;
/** What is being looked for. Kept on this device, so the library is as it was left. */
const START = { stream: "all", q: "", topic: "all", kind: "all", market: "all", from: "all", to: "all", core: false, habit: false, sort: "cited" };
type Search = typeof START;
const readSearch = (x: unknown): Search | null => {
  if (!x || typeof x !== "object") return null;
  const kept = Object.entries(x).filter(([k, v]) => k in START && typeof v === typeof START[k as keyof Search]);
  return { ...START, ...Object.fromEntries(kept) };
};
const scholar = (title: string) => `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${title}"`)}`;

export function useLibrary() {
  return useQuery<Data>({ queryKey: ["library"], queryFn: () => getJson("/api/library"), staleTime: 3_600_000 });
}

/** `open` for visitors who are not signed in: the library stands alone. */
export default function Library({ open }: { open?: boolean }) {
  const { t } = useI18n();
  const lx = useLibraryText();
  const { data, isLoading, isError, refetch } = useLibrary();
  const [f, setF] = useKept<Search>("tb_library", START, readSearch), { stream, q, topic, kind, market, from, to, core, habit, sort } = f;
  const [limit, setLimit] = useState(PAGE), [here, navigate] = useLocation();
  const set = (patch: Partial<Search>) => { setF(now => ({ ...now, ...patch })); setLimit(PAGE); };
  // A habit's page asks for its subject. The address is cleared, so the next choice is not undone on coming back.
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
  const topics = useMemo(() => [...new Set(items.filter(i => stream === "all" || i.stream === stream).map(i => i.topic))], [items, stream]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter(i =>
    (stream === "all" || i.stream === stream)
    && (topic === "all" || i.topic === topic)
    && (kind === "all" || i.kind === kind)
    && (market === "all" || i.market === market)
    && (from === "all" || (i.year ?? 0) >= Number(from))
    && (to === "all" || (i.year ?? 9999) < Number(to) + 10)
    && (!core || i.core)
    && (!habit || !!i.habit)
    && words.every(w => `${i.title} ${i.authors.join(" ")} ${i.venue ?? ""}`.toLowerCase().includes(w)))
    .sort((a, b) => (sort === "cited" ? (b.core ? 1 : 0) - (a.core ? 1 : 0) || b.cited - a.cited
      : sort === "newest" ? (b.year ?? 0) - (a.year ?? 0) : (a.year ?? 9999) - (b.year ?? 9999)));
  const filtered = stream !== "all" || q || topic !== "all" || kind !== "all" || market !== "all" || from !== "all" || to !== "all" || core || habit;
  const reset = () => set({ ...START, sort });
  const most = Math.max(1, ...STREAMS.map(s => items.filter(i => i.stream === s).length));

  return (
    <div className={cn("space-y-3 pb-10", open && "mx-auto max-w-6xl")}>
      <div className="space-y-4">
        <PageHead icon={open ? LibraryIcon : GraduationCap} title={open ? lx("libTitle") : t("nav.research")} question={lx("libSubtitle")} />
        {!open && <ResearchTabs />}
      </div>

      {isLoading ? <Skeleton className="h-96 w-full rounded-xl" /> : isError || !data ? (
        <div className="rounded-xl border border-border p-4 text-sm space-y-2">
          <p>{lx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{lx("retry")}</Button>
        </div>
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-3">
            <div className="space-y-2 rounded-xl border border-border bg-card p-3">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <input value={q} onChange={e => set({ q: e.target.value })} placeholder={lx("search")} aria-label={lx("search")}
                  className="h-9 w-full rounded-md border border-input bg-background pe-3 ps-8 text-sm" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Pick label={lx("topic")} value={topic} onChange={v => set({ topic: v })}
                  options={[["all", lx("any")], ...topics.map(t => [t, lx(`t_${t}`)] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]))]} />
                <Pick label={lx("kind")} value={kind} onChange={v => set({ kind: v })}
                  options={[["all", lx("any")], ["study", lx("studies")], ["review", lx("reviews")], ["book", lx("books")]]} />
                <Pick label={lx("market")} value={market} onChange={v => set({ market: v })}
                  options={[["all", lx("any")], ...(["crypto", "stocks", "futures", "lab", "general"] as const).map(m => [m, lx(`m_${m}`)] as [string, string])]} />
                <Pick label={lx("from")} value={from} onChange={v => set({ from: v })} options={[["all", lx("any")], ...years.map(y => [String(y), `${y}s`] as [string, string])]} />
                <Pick label={lx("to")} value={to} onChange={v => set({ to: v })} options={[["all", lx("any")], ...years.map(y => [String(y), `${y}s`] as [string, string])]} />
                <Pick label={lx("sort")} value={sort} onChange={v => set({ sort: v })}
                  options={[["cited", lx("byCited")], ["newest", lx("byNewest")], ["oldest", lx("byOldest")]]} />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                <p className="me-auto text-xs text-muted-foreground">{lx("shown", { n: shown.length, m: items.length })}{filtered && <button type="button" onClick={reset} className="ms-2 font-semibold text-primary hover:underline">{lx("clear")}</button>}</p>
                <Toggle on={core} onClick={() => set({ core: !core })}><Star aria-hidden className="me-1 inline h-3 w-3 fill-amber-500 align-[-1px] text-amber-500" />{lx("coreOnly")}</Toggle>
                <Toggle on={habit} onClick={() => set({ habit: !habit })}>{lx("habitOnly")}</Toggle>
              </div>
            </div>

            {shown.length === 0 ? (
              <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{lx("none")}</p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border bg-card">{shown.slice(0, limit).map(i => <Row key={i.id} i={i} open={open} onTopic={v => set({ ...START, sort, topic: v })} />)}</div>
            )}
            {shown.length > limit && <div className="text-center"><Button variant="outline" size="sm" onClick={() => setLimit(l => l + PAGE)}>{lx("more")}</Button></div>}
          </div>

          <aside className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-1">
            <Panel title={say("What they are about")} icon={Shapes}>
              <ul className="-mx-2 space-y-0.5">
                {STREAMS.map(s => {
                  const n = items.filter(i => i.stream === s).length, on = stream === s;
                  return (
                    <li key={s}>
                      <button type="button" aria-pressed={on} onClick={() => set({ stream: on ? "all" : s, topic: "all" })} className={cn("w-full rounded-lg px-2 py-2 text-start", on ? "bg-primary/10" : "hover:bg-muted/50")}>
                        <span className="flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{lx(`s_${s}`)}</span><bdi dir="ltr" className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">{n}</bdi></span>
                        <span aria-hidden className="my-1 block h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary/70" style={{ width: `${(n / most) * 100}%` }} /></span>
                        <span className="block text-[11px] leading-snug text-muted-foreground">{lx(`s_${s}Text`)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Panel>
            <Panel title={lx("how")} icon={BookOpen}><p className="text-xs leading-relaxed text-muted-foreground">{lx("howText")}</p></Panel>
          </aside>
        </div>
      )}
    </div>
  );
}

/** The study, who made it, and in our words what it found. Its subject and its habit lead on. */
function Row({ i, open, onTopic }: { i: Item; open?: boolean; onTopic: (topic: string) => void }) {
  const { lang } = useI18n();
  const lx = useLibraryText();
  const href = i.doi ?? scholar(i.title), chip = "rounded-full border border-border px-2 py-px";
  return (
    <div className="px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <a href={href} target="_blank" rel="noreferrer" dir="ltr" className="min-w-0 text-start font-medium leading-snug hover:text-primary hover:underline">{i.title}</a>
        <a href={href} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline">{lx(i.doi ? "open" : "scholar")}<ExternalLink aria-hidden className="h-3 w-3" /></a>
      </div>
      <p className="text-xs text-muted-foreground" dir="ltr">{i.authors.join(", ")}{i.more ? " et al." : ""}{i.year ? ` (${i.year})` : ""}{i.venue ? ` · ${i.venue}` : ""}</p>
      {i.found && <p className="mt-1.5 flex items-start gap-2 text-sm leading-relaxed"><Star role="img" aria-label={lx("core")} className="mt-1 h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-500" /><span>{FOUND[lang]?.[i.found] ?? i.found}</span></p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <button type="button" onClick={() => onTopic(i.topic)} className={cn(chip, "font-medium text-foreground hover:border-primary/60")}>{lx(`t_${i.topic}`)}</button>
        {i.market !== "general" && <span className={chip}>{lx(`m_${i.market}`)}</span>}
        {i.kind !== "study" && <span className={chip}>{lx(i.kind === "book" ? "books" : "reviews")}</span>}
        {i.habit && open && <span className={chip}>{lx("habitLink", { h: lx(`h_${i.habit}`) })}</span>}
        {i.habit && !open && <Link href={`/research?habit=${i.habit}`} className="rounded-full border border-primary/40 bg-primary/5 px-2 py-px text-primary hover:underline">{lx("habitLink", { h: lx(`h_${i.habit}`) })}</Link>}
        {i.cited > 0 && <span>{lx("cited", { n: i.cited.toLocaleString("en-US") })}</span>}
      </div>
    </div>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}
        className={cn("h-7 rounded-md border bg-background px-1.5 text-xs text-foreground max-w-[12rem]", value !== "all" && value !== "cited" ? "border-primary" : "border-input")}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={cn("h-7 rounded-full border px-2.5 text-xs", on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground")}>
      {children}
    </button>
  );
}
