import { PRESET_TAGS } from "@/lib/preset-tags";
import { Fill } from "@/components/Fill";
import { Liquidated } from "@/components/MoneyMoves";
import { CoinLogo } from "@/components/CoinLogo";
import { hover } from "@/components/FollowTip";
import { Sourced } from "@/components/Sourced";
import { SourceTip, TradeByIdTip, TradesTip } from "@/components/Tips";
import type { MeasureKey } from "@/lib/source";
import { sizeText } from "@/lib/forex";
import { say, percent } from "@/lib/say";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { longAmounts, tinted, LEAST } from "@/lib/currency";
import { useParams, Link } from "wouter";
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronDown, Plus, SlidersHorizontal, X, BookOpen, Layers, BrainCircuit, GraduationCap } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { backTo, leftAt } from "@/lib/calendar-place";
import { localDay } from "@/lib/dates";
import { getJson, sendJson } from "@/lib/get-json";
import { useDayTemplate, useDayText, type DayKey } from "@/lib/day-text";
import { useReviewText } from "@/lib/review-text";
import { useBoardText } from "@/lib/board-text";
import NotFound from "@/pages/not-found";
import { GUIDE_KEY } from "@/lib/guide";
import { cn } from "@/lib/utils";

/**
 * One day: its result, the habits its trades showed, every trade, and the trader's notes.
 * Data: GET /api/tba/day/:date (trades with their habits) and the day note.
 */

type HabitId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "busy_days" | "late_night" | "chasing" | "lottery" | "liquidated";
interface DayTrade {
  id: number; timestamp: string; closedAt: string | null; habits: HabitId[];
  exchange: string; instrumentType: string; symbol: string; direction: string;
  positionSize: number; lots?: number | null; entryPrice: number; exitPrice: number | null;
  fees: number; realizedPnl: number | null; netPnl: number | null; isOpen: boolean; tags: string[];
}
interface DayDetail {
  date: string;
  summary: { netPnl: number; fees: number; tradeCount: number; winCount: number; lossCount: number };
  trades: DayTrade[];
}

const journalSchema = z.object({
  emotionalState: z.enum(["focused", "distracted", "confident", "anxious", "neutral"]).nullable().optional(),
  sleepQuality: z.enum(["good", "average", "poor"]).nullable().optional(),
  planFollowed: z.boolean().nullable().optional(),
  notes: z.string().nullable().optional(),
  marketContext: z.string().nullable().optional(),
});

const EMOTIONAL_STATE_KEYS = [
  { value: "focused",    color: "border-cyan-500/50 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400" },
  { value: "confident",  color: "border-green-500/50 bg-green-500/10 text-green-600 dark:text-green-400" },
  { value: "neutral",    color: "border-border bg-muted/20 text-muted-foreground" },
  { value: "distracted", color: "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  { value: "anxious",    color: "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400" },
] as const;

const SLEEP_STATE_KEYS = [
  { value: "good",    color: "border-cyan-500/50 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400" },
  { value: "average", color: "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  { value: "poor",    color: "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400" },
] as const;


const DAY_MS = 86_400_000;
const shiftDay = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
const money = (n: number) => tinted(n);
const tone = (n: number | null) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400");
const price = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : n >= 1 ? 4 : 8 });
const Num = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const isLong = (d: string) => /long|buy/i.test(d);

const Sentence = ({ k, parts }: { k: DayKey; parts: Record<string, ReactNode> }) => <Fill text={useDayTemplate()(k)} parts={parts} />;

export default function DayView() {
  const { date } = useParams<{ date: string }>();
  const valid = !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));
  const { t, lang } = useI18n();
  const tx = useDayText();
  const rv = useReviewText();
  const fmt = useMemo(() => ({
    long: new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    time: new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  }), [lang]);

  const [f, setF] = useState<Filters>(NO_FILTERS);
  useEffect(() => setF(NO_FILTERS), [date]);

  const { data, isLoading, isError, refetch } = useQuery<DayDetail>({
    queryKey: ["day", date],
    queryFn: () => getJson(`/api/tba/day/${date}`),
    enabled: valid,
  });

  if (!valid) return <NotFound />;
  const back = backTo(date, leftAt(localDay()));
  const trades = data?.trades ?? [];
  const finished = trades.filter(tr => tr.netPnl != null);
  const open = trades.length - finished.length;
  const s = data?.summary;
  const best = finished.length ? finished.reduce((a, b) => (b.netPnl! > a.netPnl! ? b : a)) : null;
  const worst = finished.length > 1 ? finished.reduce((a, b) => (b.netPnl! < a.netPnl! ? b : a)) : null;

  const held = (tr: DayTrade) => {
    if (!tr.closedAt) return tr.isOpen ? tx("open") : "-";
    const mins = Math.max(0, Math.round((Date.parse(tr.closedAt) - Date.parse(tr.timestamp)) / 60000));
    if (mins < 60) return tx("min", { n: mins });
    if (mins < 1440) return tx("hours", { h: Math.floor(mins / 60), m: mins % 60 });
    return tx("days", { d: Math.floor(mins / 1440), h: Math.floor((mins % 1440) / 60) });
  };

  const habitIds = [...new Set(finished.flatMap(tr => tr.habits))];
  const habitRows = habitIds.map(id => {
    const ts = finished.filter(tr => tr.habits.includes(id));
    return { id, trades: ts.length, net: ts.reduce((a, b) => a + b.netPnl!, 0) };
  });
  const flagged = finished.filter(tr => tr.habits.length > 0);
  const flaggedNet = flagged.reduce((a, b) => a + b.netPnl!, 0);

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto">
      {/* Header: back, date, previous and next day, in one line */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <Link href={back} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
            <ArrowLeft className="h-3.5 w-3.5 rtl:-scale-x-100" />{tx("back")}
          </Link>
          <h1 className="text-xl font-bold tracking-tight">{fmt.long.format(new Date(date + "T12:00:00Z"))}</h1>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button asChild variant="outline" size="icon" className="h-8 w-8 max-md:h-10 max-md:w-10"><Link href={`/day/${shiftDay(date, -1)}`} aria-label={tx("prevDay")} title={tx("prevDay")}><ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /></Link></Button>
          <Button asChild variant="outline" size="icon" className="h-8 w-8 max-md:h-10 max-md:w-10"><Link href={`/day/${shiftDay(date, 1)}`} aria-label={tx("nextDay")} title={tx("nextDay")}><ChevronRight className="h-4 w-4 rtl:-scale-x-100" /></Link></Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px] items-start">
        <div className="space-y-4 min-w-0">
          {isLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : isError || !data ? (
            <div className="rounded-xl border border-border p-4 text-sm space-y-3">
              <p>{tx("failed")}</p>
              <Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button>
            </div>
          ) : trades.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-4 text-sm space-y-2">
              <p className="text-muted-foreground">{tx("noTrades")}</p>
              <div className="flex flex-wrap gap-4">
                <Link href="/trades" className="text-primary hover:underline">{tx("addTrade")}</Link>
                <Link href="/import" className="text-primary hover:underline">{tx("importTrades")}</Link>
              </div>
            </div>
          ) : (
            <>
              {/* 1. The day in numbers, one slim strip */}
              <div className="@container"><div className="rounded-xl border border-border bg-card grid grid-cols-3 @lg:grid-cols-6 divide-x divide-y @lg:divide-y-0 divide-border rtl:divide-x-reverse overflow-hidden">
                <Stat m="net" date={date} label={tx("result")}>{s && s.tradeCount > 0 ? <Num className={tone(s.netPnl)}>{money(s.netPnl)}</Num> : "-"}</Stat>
                <Stat m="trades" date={date} label={tx("trades")} sub={s ? tx("wonLost", { w: s.winCount, l: s.lossCount }) + (open ? ` · ${tx("stillOpen", { n: open })}` : "") : undefined}><Num>{s?.tradeCount ?? 0}</Num></Stat>
                <Stat m="winRate" date={date} label={tx("winRate")}><Num>{s && s.tradeCount ? percent(Math.round(s.winCount / s.tradeCount * 100)) : "-"}</Num></Stat>
                <Stat m="fees" date={date} label={tx("fees")}><Num className="text-red-600 dark:text-red-400">{s ? money(-s.fees) : "-"}</Num></Stat>
                <Stat label={tx("best")} sub={best?.symbol} href={best ? `/trade/${best.id}` : undefined}>{best ? <Num className={tone(best.netPnl)}>{money(best.netPnl!)}</Num> : "-"}</Stat>
                <Stat label={tx("worst")} sub={worst?.symbol} href={worst ? `/trade/${worst.id}` : undefined}>{worst ? <Num className={tone(worst.netPnl)}>{money(worst.netPnl!)}</Num> : "-"}</Stat>
              </div></div>
              {open > 0 && finished.length === 0 && <p className="text-xs text-muted-foreground">{t("dayview.onlyOpen")}</p>}

              {/* 2. Habits, one compact line */}
              {finished.length > 0 && (
                <section className="rounded-xl border border-border bg-card px-3 py-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-sm font-semibold flex items-center gap-1.5"><BrainCircuit className="h-4 w-4 text-primary" />{tx("habitsTitle")}</h2>
                    {habitRows.length > 0 && (
                      <span className={cn("text-xs", flaggedNet < 0 ? "text-red-700 dark:text-red-300" : "text-muted-foreground")}>
                        <Sentence k="habitsCost" parts={{ v: <Sourced m="habits" name={tx("habitsTitle")} from={date} to={date}><Num className={cn("font-semibold", tone(flaggedNet))}>{money(flaggedNet)}</Num></Sourced> }} />
                      </span>
                    )}
                    <Link href="/research" className="ms-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"><GraduationCap className="h-3.5 w-3.5" />{tx("research")}</Link>
                  </div>
                  {habitRows.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{tx("habitsNone")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {habitRows.map(h => (
                        <button key={h.id} type="button" onClick={() => setF(f => ({ ...f, habit: f.habit === h.id ? "all" : h.id }))}
                          aria-pressed={f.habit === h.id} {...hover(() => <TradesTip title={rv(h.id)} from={date} to={date} where={{ pattern: h.id }} hint={f.habit === h.id ? say("Click again to clear") : say("Click to see only these")} />)}
                          className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs",
                            f.habit === h.id ? "border-primary bg-primary/10" : "border-amber-500/40 bg-amber-500/10 hover:border-amber-500")}>
                          {rv(h.id)} <span className="text-muted-foreground">×<Num>{h.trades}</Num></span> <Num className={tone(h.net)}>{money(h.net)}</Num>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* 3. Trades, with filters */}
              <TradeList trades={trades} date={date} fmtTime={d => fmt.time.format(new Date(d))} held={held} f={f} setF={setF} />
            </>
          )}
        </div>

        {/* 4. Notes, small choices on the side */}
        <aside className="xl:sticky xl:top-14">
          <Journal date={date} />
        </aside>
      </div>
    </div>
  );
}

/** With `m`, a figure of that day's trades. */
function Stat({ label, sub, href, m, date = "", children }: { label: string; sub?: string; href?: string; m?: MeasureKey; date?: string; children: ReactNode }) {
  const body = (
    <div {...(m ? hover(() => <SourceTip spec={{ name: label, measure: m, from: date, to: date }} />) : {})} className={cn("px-3 py-2 min-w-0", href && "hover:bg-muted/50 rounded-lg")}>
      <div className="text-[11px] leading-tight text-muted-foreground line-clamp-2">{label}</div>
      <div className={cn("text-base font-bold whitespace-nowrap", longAmounts() && "max-md:text-sm")}>{m ? <Sourced m={m} name={label} from={date} to={date}>{children}</Sourced> : children}</div>
      {sub && <div className="text-[10px] leading-tight text-muted-foreground [overflow-wrap:anywhere]">{sub}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

type Filters = { coin: string; side: "all" | "long" | "short"; outcome: "all" | "won" | "lost" | "open"; market: string; habit: string; sort: "time" | "result" };
const NO_FILTERS: Filters = { coin: "all", side: "all", outcome: "all", market: "all", habit: "all", sort: "time" };

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-1 text-[11px] text-muted-foreground min-w-0">
      <span className="truncate">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}
        className={cn("h-7 rounded-md border bg-background px-1.5 text-xs text-foreground w-full sm:w-auto sm:max-w-[9rem]", value !== "all" && value !== "time" ? "border-primary" : "border-input")}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function TradeList({ trades, date, fmtTime, held, f, setF }: {
  trades: DayTrade[]; date: string; fmtTime: (d: string) => string; held: (tr: DayTrade) => string;
  f: Filters; setF: (u: (f: Filters) => Filters) => void;
}) {
  const { t } = useI18n();
  const tx = useDayText();
  const rv = useReviewText();
  const bt = useBoardText();
  const market = (m: string) => (/^(spot|futures|options)$/i.test(m) ? bt(m.toLowerCase() as "spot") : m);
  const coins = [...new Set(trades.map(tr => tr.symbol))].sort();
  const markets = [...new Set(trades.map(tr => tr.instrumentType))].sort();
  const habits = [...new Set(trades.flatMap(tr => tr.habits))];
  const shown = trades.filter(tr =>
    (f.coin === "all" || tr.symbol === f.coin)
    && (f.side === "all" || (f.side === "long") === isLong(tr.direction))
    && (f.market === "all" || tr.instrumentType === f.market)
    && (f.outcome === "all" || (f.outcome === "open" ? tr.netPnl == null : tr.netPnl != null && (f.outcome === "won") === (tr.netPnl > 0)))
    && (f.habit === "all" || (f.habit === "any" ? tr.habits.length > 0 : f.habit === "none" ? tr.habits.length === 0 : tr.habits.includes(f.habit as HabitId))))
    .sort((a, b) => (f.sort === "result" ? (a.netPnl ?? 0) - (b.netPnl ?? 0) : a.timestamp.localeCompare(b.timestamp)));
  const [more, setMore] = useState(false);
  const shownNet = shown.reduce((a, b) => a + (b.netPnl ?? 0), 0);
  const filtered = Object.entries(f).some(([k, v]) => v !== NO_FILTERS[k as keyof Filters]);
  const set = (k: keyof Filters) => (v: string) => setF(old => ({ ...old, [k]: v }));

  return (
    <section className="@container space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-sm font-semibold flex items-center gap-1.5"><Layers className="h-4 w-4 text-primary" />{tx("tradesTitle")}</h2>
        <Button variant={more ? "secondary" : "outline"} size="sm" className="ms-auto h-8 gap-1.5 md:hidden" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal className="h-3.5 w-3.5" />{say("More")}<ChevronDown aria-hidden className={cn("h-3 w-3", more && "rotate-180")} /></Button>
        <div className={cn("grid grid-cols-3 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1.5", !more && "max-md:hidden")}>
          {coins.length > 1 && <Pick label={tx("coin")} value={f.coin} onChange={set("coin")} options={[["all", tx("all")], ...coins.map(c => [c, c] as [string, string])]} />}
          <Pick label={tx("side")} value={f.side} onChange={set("side")} options={[["all", tx("all")], ["long", tx("long")], ["short", tx("short")]]} />
          <Pick label={tx("outcome")} value={f.outcome} onChange={set("outcome")} options={[["all", tx("all")], ["won", tx("won")], ["lost", tx("lost")], ["open", tx("open")]]} />
          {markets.length > 1 && <Pick label={tx("market")} value={f.market} onChange={set("market")} options={[["all", tx("all")], ...markets.map(m => [m, market(m)] as [string, string])]} />}
          {habits.length > 0 && <Pick label={tx("habit")} value={f.habit} onChange={set("habit")} options={[["all", tx("all")], ["any", tx("anyHabit")], ["none", tx("noHabit")], ...habits.map(h => [h, rv(h)] as [string, string])]} />}
          <Pick label={tx("sort")} value={f.sort} onChange={set("sort")} options={[["time", tx("byTime")], ["result", tx("byResult")]]} />
          {filtered && <button type="button" onClick={() => setF(() => NO_FILTERS)} className="text-xs text-primary hover:underline">{tx("clear")}</button>}
        </div>
      </div>
      {filtered && (
        <p className="text-xs text-muted-foreground">
          <Sentence k="showing" parts={{ n: <Num>{shown.length}</Num>, m: <Num>{trades.length}</Num>, v: <Num className={tone(shownNet)}>{money(shownNet)}</Num> }} />
        </p>
      )}
      <div className="rounded-xl border border-border bg-card divide-y divide-border overflow-hidden">
        <div className="hidden @xl:grid grid-cols-[64px_minmax(0,1.3fr)_minmax(0,1.7fr)_76px_76px_92px] gap-2 px-3 py-1.5 text-[11px] text-muted-foreground bg-muted/40">
          <span>{tx("time")}</span><span>{tx("coin")}</span><span className="truncate">{tx("prices")} · {tx("size")}</span><span>{tx("held")}</span><span className="text-end">{tx("fees")}</span><span className="text-end">{tx("resultCol")}</span>
        </div>
        {shown.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">{tx("noMatch")}</p>
        ) : shown.map(tr => (
          <TradeRow key={tr.id} tr={tr} date={date} time={fmtTime(tr.timestamp)} held={held(tr)} market={market(tr.instrumentType)} />
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground max-md:hidden">{t("dayview.tagHint")}</p>
    </section>
  );
}

function TradeRow({ tr, date, time, held, market }: { tr: DayTrade; date: string; time: string; held: string; market: string }) {
  const { t, dir } = useI18n();
  const tx = useDayText();
  const rv = useReviewText();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const addTag = useMutation({ mutationFn: (tag: string) => sendJson(`/api/tba/trades/${tr.id}/tags`, "POST", { tag }) });
  const removeTag = useMutation({ mutationFn: (tag: string) => sendJson(`/api/tba/trades/${tr.id}/tags/${encodeURIComponent(tag)}`, "DELETE") });
  const [tagging, setTagging] = useState(false);
  const [custom, setCustom] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["day", date] });

  const add = (tag: string) => {
    const clean = tag.trim();
    if (!clean || tr.tags.includes(clean)) return;
    addTag.mutate(clean, {
      onSuccess: () => { setCustom(""); refresh(); },
      onError: () => toast({ title: t("settings.error"), description: t("dayview.tagError"), variant: "destructive" }),
    });
  };

  return (
    <div className="px-3 py-2 space-y-1.5 text-sm max-md:relative max-md:py-3">
      <div {...hover(() => <TradeByIdTip id={tr.id} />)} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 @xl:grid @xl:grid-cols-[64px_minmax(0,1.3fr)_minmax(0,1.7fr)_76px_76px_92px] @xl:gap-2">
        <bdi className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">{time}</bdi>
        {/* In a narrow row the market goes under the coin, so it is not cut. */}
        <div className="min-w-0 truncate @xl:whitespace-normal">
          <Link href={`/trade/${tr.id}`} className="whitespace-nowrap hover:underline max-md:after:absolute max-md:after:inset-0"><CoinLogo symbol={tr.symbol} size={18} className="me-1.5" /><Num className="font-semibold text-primary">{tr.symbol}</Num></Link><wbr />
          <span className={cn("ms-1.5 text-[10px] font-semibold uppercase rounded px-1 py-px",
            isLong(tr.direction) ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-red-500/10 text-red-700 dark:text-red-400")}>
            {isLong(tr.direction) ? tx("long") : tx("short")}
          </span><wbr />
          <span className="ms-1.5 text-[11px] text-muted-foreground">{market}</span>
        </div>
        <div className="order-last basis-full @xl:basis-auto @xl:order-none text-xs text-muted-foreground truncate max-md:hidden">
          <bdi dir={dir} className="tabular-nums">{price(tr.entryPrice)}{tr.exitPrice != null ? ` ${dir === "rtl" ? "←" : "→"} ${price(tr.exitPrice)}` : ""}</bdi>
          <span className="mx-1">·</span><Num>{tr.lots ? sizeText(tr.positionSize, tr.lots) : price(tr.positionSize)}</Num>
          <span className="@xl:hidden"><span className="mx-1">·</span>{held}{tr.fees > 0 && <><span className="mx-1">·</span>{tx("fees")} <Num className="text-red-600 dark:text-red-400">{money(-tr.fees)}</Num></>}{tr.habits.includes("liquidated") && <Liquidated className="ms-1" />}</span>
        </div>
        <span className="hidden @xl:block text-xs text-muted-foreground">{held}</span>
        <span className="hidden @xl:block text-xs text-end text-muted-foreground">{tr.habits.includes("liquidated") && <Liquidated className="me-1" />}{tr.fees > 0 ? <Num className="text-red-600 dark:text-red-400">{money(-tr.fees)}</Num> : "-"}</span>
        <div className="ms-auto @xl:ms-0 text-end">
          {tr.netPnl != null ? <Num className={cn("font-semibold", tone(tr.netPnl))}>{money(tr.netPnl)}</Num> : <span className="text-xs text-muted-foreground">{tx("open")}</span>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 max-md:hidden @xl:ps-[72px]">
        {tr.habits.filter(h => h !== "liquidated").map(h => (
          <span key={h} className="text-[10px] px-1.5 py-px rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">{rv(`short_${h}` as never)}</span>
        ))}
        {tr.tags.map(tag => (
          <span key={tag} className="inline-flex items-center gap-1 text-[10px] px-1.5 py-px rounded-full bg-secondary text-secondary-foreground border border-border">
            {say(tag)}
            <button type="button" aria-label={say("Remove {tag}", { tag: say(tag) })} onClick={() => removeTag.mutate(tag, { onSuccess: refresh })} className="tap text-muted-foreground hover:text-foreground">
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <button type="button" onClick={() => setTagging(v => !v)} className="tap text-[11px] text-primary hover:underline">
          {tagging ? t("dayview.done") : t("dayview.addTag")}
        </button>
      </div>

      {tagging && (
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/40 p-1.5 @xl:ms-[72px]">
          {PRESET_TAGS.filter(p => !tr.tags.includes(p)).map(p => (
            <button key={p} type="button" onClick={() => add(p)} className="text-[10px] px-1.5 py-px rounded-full border border-border hover:bg-muted">+ {say(p)}</button>
          ))}
          <div className="flex items-center gap-1">
            <Input placeholder={t("dayview.customTag")} aria-label={t("dayview.customTag")} className="h-6 max-md:h-10 max-md:w-40 text-[11px] px-2 w-24" value={custom}
              onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(custom); } }} />
            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => add(custom)} aria-label={say("Add tag")}><Plus className="h-3 w-3" /></Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Journal({ date }: { date: string }) {
  const { t } = useI18n();
  const tx = useDayText();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const url = `/api/tba/journal/${date}`;
  const { data: journal, isLoading, isError, refetch } = useQuery<z.infer<typeof journalSchema>>({ queryKey: [url], queryFn: () => getJson(url) });
  const upsert = useMutation({ mutationFn: (entry: z.infer<typeof journalSchema>) => sendJson(url, "PUT", entry) });
  const form = useForm<z.infer<typeof journalSchema>>({
    resolver: zodResolver(journalSchema),
    defaultValues: { emotionalState: null, sleepQuality: null, planFollowed: null, notes: "", marketContext: "" },
  });
  useEffect(() => {
    form.reset({
      emotionalState: journal?.emotionalState || null,
      sleepQuality: journal?.sleepQuality || null,
      planFollowed: journal?.planFollowed ?? null,
      notes: journal?.notes || "",
      marketContext: journal?.marketContext || "",
    });
  }, [journal, form, date]);
  const mood = form.watch("emotionalState");
  const sleep = form.watch("sleepQuality");
  const plan = form.watch("planFollowed");

  const save = () => upsert.mutate(form.getValues(), {
    onSuccess: () => {
      toast({ title: t("dayview.journalSaved") });
      queryClient.invalidateQueries({ queryKey: GUIDE_KEY });
      queryClient.invalidateQueries({ queryKey: [url] });
    },
    onError: () => toast({ title: t("settings.error"), description: t("dayview.journalError"), variant: "destructive" }),
  });

  const chip = (on: boolean, color: string) => cn("px-2 py-0.5 max-md:min-h-10 max-md:px-3 max-md:text-[13px] rounded-full border text-[11px] font-medium transition-all", on ? cn(color, "ring-1 ring-current") : "border-border text-muted-foreground hover:border-primary/60 hover:text-foreground");
  return (
    <section className="rounded-xl border border-border bg-card p-3 space-y-3">
      <h2 className="text-sm font-semibold flex items-center gap-1.5"><BookOpen className="h-4 w-4 text-primary" />{tx("dayAtGlance")}</h2>
      {isLoading ? <Skeleton className="h-48 w-full rounded-lg" /> : isError && !journal ? (
        // Never an empty form here: saving it would write over the notes that could not be read.
        <div className="space-y-3 text-sm">
          <p>{tx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button>
        </div>
      ) : (
        <>
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">{t("dayview.moodLabel")}</div>
            <div role="group" aria-label={t("dayview.moodLabel")} className="flex flex-wrap gap-1">
              {EMOTIONAL_STATE_KEYS.map(k => (
                <button key={k.value} type="button" aria-pressed={mood === k.value}
                  onClick={() => form.setValue("emotionalState", mood === k.value ? null : k.value)} className={chip(mood === k.value, k.color)}>
                  {t(`dayview.${k.value}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">{t("dayview.sleepLabel")}</div>
            <div role="group" aria-label={t("dayview.sleepLabel")} className="flex flex-wrap gap-1">
              {SLEEP_STATE_KEYS.map(k => (
                <button key={k.value} type="button" aria-pressed={sleep === k.value}
                  onClick={() => form.setValue("sleepQuality", sleep === k.value ? null : k.value)} className={chip(sleep === k.value, k.color)}>
                  {t(`dayview.${k.value}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">{say("On plan?")}</div>
            {/* No answer is saved as no answer, never as "no". */}
            <div role="group" aria-label={say("On plan?")} className="flex gap-1">
              {([true, false] as const).map(answer => (
                <button key={String(answer)} type="button" aria-pressed={plan === answer}
                  onClick={() => form.setValue("planFollowed", plan === answer ? null : answer)}
                  className={chip(plan === answer, answer ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400" : "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400")}>
                  {t(answer ? "dayview.yes" : "dayview.no")}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">{t("dayview.marketLabel")}</div>
            <Input {...form.register("marketContext")} aria-label={t("dayview.marketLabel")} placeholder={t("dayview.marketPlaceholder")} className="h-8 text-xs" />
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">{t("dayview.notesLabel")}</div>
            <Textarea {...form.register("notes")} aria-label={t("dayview.notesLabel")} placeholder={t("dayview.notesPlaceholder")} className="min-h-[72px] text-xs resize-y leading-relaxed" />
          </div>
          <Button onClick={save} disabled={upsert.isPending} size="sm" className="w-full h-8">
            {upsert.isPending ? t("dayview.saving") : t("dayview.saveJournal")}
          </Button>
        </>
      )}
    </section>
  );
}
