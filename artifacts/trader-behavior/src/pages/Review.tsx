import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  addDays, addMonths, addQuarters, addWeeks, differenceInCalendarDays, endOfMonth, endOfQuarter, endOfWeek,
  format, getQuarter, parseISO, startOfMonth, startOfQuarter, startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { getJson } from "@/lib/get-json";
import { useReviewTemplate, useReviewText, type ReviewKey } from "@/lib/review-text";
import { cn } from "@/lib/utils";

// ── What GET /api/review answers (api-server/src/routes/review.ts) ─────────────────────────────
type PatternId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "busy_days" | "late_night";
interface Totals { trades: number; finished: number; open: number; wins: number; losses: number; fees: number; net: number; winRate: number | null; tradingDays: number }
interface Pattern {
  id: PatternId; trades: number; net: number; avgNet: number | null; winRate: number | null;
  others: number; otherAvgNet: number | null; otherWinRate: number | null; comparable: boolean;
  detail: Record<string, number | null>;
}
interface Group { key: string; days: number; net: number; avgNet: number }
interface DayRow {
  date: string; weekday: number; trades: number; finished: number; wins: number; losses: number; net: number; fees: number;
  patterns: PatternId[]; mood: string | null; sleep: string | null; planFollowed: boolean | null; noted: boolean;
}
interface ReviewData {
  from: string; to: string; dayCount: number; latestTradeDay: string | null;
  previous: { from: string; to: string; soFar: boolean; totals: Totals };
  totals: Totals; bestDay: { date: string; net: number } | null; worstDay: { date: string; net: number } | null;
  patterns: Pattern[]; costliest: PatternId | null;
  feelings: { tradingDays: number; notedTradingDays: number; mood: Group[]; sleep: Group[]; plan: Group[] };
  weekdays: { weekday: number; days: number; trades: number; wins: number; losses: number; net: number }[];
  days: DayRow[];
}

// ── Periods ──────────────────────────────────────────────────────────────────────────────────────
type Kind = "week" | "month" | "quarter" | "custom";
interface Period { kind: Kind; from: string; to: string }
const KINDS: Kind[] = ["week", "month", "quarter", "custom"];
const ISO = "yyyy-MM-dd";
const MAX_DAYS = 366;
/** Weeks start on Sunday, as in Saudi Arabia and on the rest of the site. */
const WEEK = { weekStartsOn: 0 as const };

function periodAround(kind: Kind, day: Date): Period {
  const span = kind === "month" ? [startOfMonth(day), endOfMonth(day)]
    : kind === "quarter" ? [startOfQuarter(day), endOfQuarter(day)]
    : [startOfWeek(day, WEEK), endOfWeek(day, WEEK)];
  return { kind, from: format(span[0], ISO), to: format(span[1], ISO) };
}

function shift(p: Period, step: 1 | -1): Period {
  const start = parseISO(p.from);
  if (p.kind === "week") return periodAround("week", addWeeks(start, step));
  if (p.kind === "month") return periodAround("month", addMonths(start, step));
  if (p.kind === "quarter") return periodAround("quarter", addQuarters(start, step));
  const length = differenceInCalendarDays(parseISO(p.to), start) + 1;
  return { kind: "custom", from: format(addDays(start, step * length), ISO), to: format(addDays(parseISO(p.to), step * length), ISO) };
}

const validRange = (p: Period) =>
  /^\d{4}-\d{2}-\d{2}$/.test(p.from) && /^\d{4}-\d{2}-\d{2}$/.test(p.to) && p.from <= p.to
  && differenceInCalendarDays(parseISO(p.to), parseISO(p.from)) < MAX_DAYS;

/** The period in the address, so a review can be shared, bookmarked or opened from another page. */
function readPeriod(search: string): Period {
  const q = new URLSearchParams(search);
  const kind = (KINDS as string[]).includes(q.get("kind") ?? "") ? (q.get("kind") as Kind) : "week";
  const from = q.get("from"), to = q.get("to");
  if (from && to && validRange({ kind, from, to })) return { kind, from, to };
  return periodAround(kind === "custom" ? "week" : kind, from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? parseISO(from) : new Date());
}

// ── Formatting: Western digits in every language, money always left to right ─────────────────────
function useFormat() {
  const { lang } = useI18n();
  const locale = `${lang}-u-nu-latn`;
  return useMemo(() => {
    const dayFmt = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" });
    const fullFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" });
    const rangeFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
    const monthFmt = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: "long" });
    return {
      day: (d: string) => dayFmt.format(parseISO(d)),
      full: (d: string) => fullFmt.format(parseISO(d)),
      range: (a: string, b: string) => rangeFmt.formatRange(parseISO(a), parseISO(b)),
      month: (d: string) => monthFmt.format(parseISO(d)),
      // 1 Jan 2023 was a Sunday.
      weekday: (w: number) => weekdayFmt.format(new Date(2023, 0, 1 + w)),
    };
  }, [locale]);
}

const money = (n: number) =>
  `${n < 0 ? "-" : n > 0 ? "+" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (r: number | null) => (r == null ? "-" : `${Math.round(r * 100)}%`);
const tone = (n: number | null) => (n == null || n === 0 ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");

function Money({ value, className }: { value: number | null; className?: string }) {
  return <bdi dir="ltr" className={cn("tabular-nums", tone(value), className)}>{value == null ? "-" : money(value)}</bdi>;
}

/** A sentence whose {blanks} are filled with page elements, so numbers keep their own direction. */
function Sentence({ k, parts }: { k: ReviewKey; parts: Record<string, ReactNode> }) {
  const raw = useReviewTemplate()(k);
  return <>{raw.split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? <span key={i}>{parts[piece]}</span> : piece))}</>;
}
const Ltr = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────────────────────────
export default function Review() {
  const rx = useReviewText();
  const f = useFormat();
  const search = useSearch();
  const [, go] = useLocation();
  const period = useMemo(() => readPeriod(search), [search]);
  const setPeriod = (p: Period) => go(`/review?kind=${p.kind}&from=${p.from}&to=${p.to}`, { replace: true });
  const [draft, setDraft] = useState(period);
  useEffect(() => setDraft(period), [period]);

  const today = format(new Date(), ISO);
  const { data, isLoading, isError, refetch } = useQuery<ReviewData>({
    queryKey: ["review", period.from, period.to],
    queryFn: () => getJson(`/api/review?from=${period.from}&to=${period.to}`),
  });

  const label = period.kind === "month" ? f.month(period.from)
    : period.kind === "quarter" ? rx("quarterLabel", { q: getQuarter(parseISO(period.from)), year: period.from.slice(0, 4) })
    : f.range(period.from, period.to);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{rx("title")}</h1>
        <p className="text-muted-foreground">{rx("subtitle")}</p>
      </div>

      {/* Period */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label={rx("title")} className="flex flex-wrap gap-1.5">
          {KINDS.map(k => (
            <Button key={k} size="sm" variant={period.kind === k ? "default" : "outline"} aria-pressed={period.kind === k}
              onClick={() => setPeriod(k === "custom" ? { ...period, kind: "custom" } : periodAround(k, parseISO(period.from > today ? today : period.from)))}>
              {rx(k)}
            </Button>
          ))}
        </div>
        {period.kind === "custom" ? (
          <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); if (validRange(draft)) setPeriod(draft); }}>
            <label className="space-y-1 text-xs text-muted-foreground">{rx("from")}
              <Input type="date" dir="ltr" value={draft.from} max={draft.to} onChange={e => setDraft({ ...draft, from: e.target.value })} className="h-9 w-40 rtl:text-right" />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">{rx("to")}
              <Input type="date" dir="ltr" value={draft.to} min={draft.from} onChange={e => setDraft({ ...draft, to: e.target.value })} className="h-9 w-40 rtl:text-right" />
            </label>
            <Button type="submit" size="sm" disabled={!validRange(draft) || (draft.from === period.from && draft.to === period.to)}>{rx("apply")}</Button>
            {!validRange(draft) && <p role="alert" className="basis-full text-xs text-destructive">{rx("badRange")}</p>}
          </form>
        ) : (
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label={rx("prev")} title={rx("prev")} onClick={() => setPeriod(shift(period, -1))}>
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </Button>
            <p className="min-w-40 text-center font-medium" aria-live="polite">{label}</p>
            <Button size="icon" variant="ghost" aria-label={rx("next")} title={rx("next")} disabled={shift(period, 1).from > today} onClick={() => setPeriod(shift(period, 1))}>
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24" />)}</div>
      ) : isError || !data ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 p-4 text-sm">
          <p className="flex-1">{rx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{rx("retry")}</Button>
        </div>
      ) : data.totals.trades === 0 ? (
        <EmptyPeriod data={data} kind={period.kind} onGo={setPeriod} />
      ) : (
        <>
          <Summary data={data} />
          <Patterns data={data} />
          <Feelings data={data} />
          {data.dayCount > 7 && data.weekdays.length > 1 && <Weekdays data={data} />}
          <Days data={data} />
        </>
      )}
    </div>
  );
}

function EmptyPeriod({ data, kind, onGo }: { data: ReviewData; kind: Kind; onGo: (p: Period) => void }) {
  const rx = useReviewText();
  const f = useFormat();
  // With no trades at all, the notice above every page already says where to start.
  if (!data.latestTradeDay) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm">
      <p className="min-w-0 flex-1 basis-56">{rx("empty")} {rx("latest", { date: f.full(data.latestTradeDay) })}</p>
      <Button size="sm" onClick={() => onGo(periodAround(kind === "custom" ? "week" : kind, parseISO(data.latestTradeDay!)))}>{rx("goThere")}</Button>
    </div>
  );
}

function Stat({ label, value, before }: { label: string; value: ReactNode; before?: ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
        {before && <p className="text-xs text-muted-foreground">{before}</p>}
      </CardContent>
    </Card>
  );
}

function Summary({ data }: { data: ReviewData }) {
  const rx = useReviewText();
  const f = useFormat();
  const { totals: now, previous: { totals: was } } = data;
  const hadBefore = was.trades > 0;
  const word = rx(data.previous.soFar ? "beforeSoFar" : "before", { v: "" });
  const before = (v: ReactNode) => (hadBefore ? <>{word}{v}</> : undefined);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <Stat label={rx("result")} value={<Money value={now.net} />} before={before(<Money value={was.net} />)} />
        <Stat label={rx("winRate")} value={<bdi dir="ltr">{pct(now.winRate)}</bdi>} before={before(<bdi dir="ltr">{pct(was.winRate)}</bdi>)} />
        <Stat label={rx("finished")} value={<bdi dir="ltr">{now.finished}</bdi>}
          before={hadBefore ? <>{word}<bdi dir="ltr">{was.finished}</bdi>{now.open > 0 && <> · {rx("stillOpen", { n: now.open })}</>}</> : now.open > 0 ? rx("stillOpen", { n: now.open }) : undefined} />
        <Stat label={rx("days")} value={<bdi dir="ltr">{now.tradingDays}</bdi>} before={before(<bdi dir="ltr">{was.tradingDays}</bdi>)} />
        <Stat label={rx("fees")} value={<bdi dir="ltr" className="tabular-nums">${now.fees.toFixed(2)}</bdi>} before={before(<bdi dir="ltr">${was.fees.toFixed(2)}</bdi>)} />
      </div>
      {(data.bestDay || data.worstDay) && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {data.bestDay && <Link href={`/day/${data.bestDay.date}`} className="hover:underline">{rx("bestDay")}: {f.day(data.bestDay.date)} <Money value={data.bestDay.net} /></Link>}
          {data.worstDay && <Link href={`/day/${data.worstDay.date}`} className="hover:underline">{rx("worstDay")}: {f.day(data.worstDay.date)} <Money value={data.worstDay.net} /></Link>}
        </div>
      )}
    </div>
  );
}

function duration(minutes: number | null, rx: ReturnType<typeof useReviewText>) {
  if (minutes == null) return "-";
  if (minutes < 90) return rx("minutes", { n: Math.round(minutes) });
  if (minutes < 48 * 60) return rx("hours", { n: Math.round(minutes / 6) / 10 });
  return rx("daysShort", { n: Math.round(minutes / 144) / 10 });
}

function Patterns({ data }: { data: ReviewData }) {
  const rx = useReviewText();
  const seen = data.patterns.filter(p => p.trades > 0)
    .sort((a, b) => (a.id === data.costliest ? -1 : b.id === data.costliest ? 1 : a.net - b.net));
  const unseen = data.patterns.filter(p => p.trades === 0);
  const rule = (p: Pattern) => rx(`${p.id}Rule` as ReviewKey, {
    minutes: p.detail.minutes ?? "", times: p.detail.times ?? "", usual: p.detail.usualPerDay ?? "-",
    winner: duration(p.detail.winnerMinutes, rx),
  });
  return (
    <Section title={rx("standout")} aside={<Link href="/behavior?range=all" className="text-sm text-primary hover:underline">{rx("openReport")}</Link>}>
      <p className="max-w-3xl text-sm text-muted-foreground">{rx("standoutIntro")}</p>
      {seen.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {seen.map(p => (
            <Card key={p.id} className={cn(p.id === data.costliest && "border-red-500/50")}>
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-medium">{rx(p.id)}</h3>
                  {p.id === data.costliest && <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">{rx("costliest")}</span>}
                </div>
                <p className="text-xs text-muted-foreground">{rule(p)}</p>
                <p className="text-sm">{rx("tradesN", { n: p.trades })} · {rx("netV", { v: "" })}<Money value={p.net} /></p>
                {p.comparable ? (
                  <ul className="space-y-0.5 text-sm text-muted-foreground">
                    <li><Sentence k="avgVs" parts={{ a: <Ltr>{money(p.avgNet ?? 0)}</Ltr>, b: <Ltr>{money(p.otherAvgNet ?? 0)}</Ltr> }} /></li>
                    <li><Sentence k="rateVs" parts={{ a: <Ltr>{pct(p.winRate)}</Ltr>, b: <Ltr>{pct(p.otherWinRate)}</Ltr> }} /></li>
                  </ul>
                ) : <p className="text-xs text-muted-foreground">{rx("tooFew", { n: 5 })}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {unseen.length > 0 && (
        <p className="text-sm text-muted-foreground">{rx("notSeen")} {unseen.map(p => rx(p.id)).join(" · ")}</p>
      )}
    </Section>
  );
}

function GroupTable({ title, groups, label }: { title: string; groups: Group[]; label: (k: string) => string }) {
  const rx = useReviewText();
  if (groups.length === 0) return null;
  return (
    <Card>
      <CardContent className="p-4">
        <table className="w-full text-sm">
          <caption className="mb-2 text-start font-medium">{title}</caption>
          <thead className="text-xs text-muted-foreground">
            <tr><th className="pb-1 text-start font-normal" /><th className="pb-1 text-end font-normal">{rx("colDays")}</th><th className="pb-1 text-end font-normal">{rx("colAvgDay")}</th></tr>
          </thead>
          <tbody>
            {groups.map(g => (
              <tr key={g.key} className="border-t border-border">
                <td className="py-1.5">{label(g.key)}</td>
                <td className="py-1.5 text-end"><bdi dir="ltr">{g.days}</bdi></td>
                <td className="py-1.5 text-end"><Money value={g.avgNet} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function Feelings({ data }: { data: ReviewData }) {
  const rx = useReviewText();
  const { t } = useI18n();
  const f = useFormat();
  const { feelings } = data;
  const lastTraded = [...data.days].reverse().find(d => d.trades > 0);
  const grouped = feelings.mood.length + feelings.sleep.length + feelings.plan.length > 0;
  const fewDays = feelings.notedTradingDays < 5;
  return (
    <Section title={rx("feelTitle")}>
      {grouped ? (
        <>
          <p className="text-sm text-muted-foreground">
            {rx("feelCoverage", { a: feelings.notedTradingDays, b: feelings.tradingDays })}{fewDays && <> {rx("fewDays")}</>}
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <GroupTable title={rx("mood")} groups={feelings.mood} label={k => t(`dayview.${k}`)} />
            <GroupTable title={rx("sleep")} groups={feelings.sleep} label={k => t(`dayview.${k}`)} />
            <GroupTable title={rx("plan")} groups={feelings.plan} label={k => rx(k === "yes" ? "yes" : "no")} />
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border p-4 text-sm">
          <NotebookPen className="h-4 w-4 shrink-0 text-primary" />
          <p className="min-w-0 flex-1 basis-56 text-muted-foreground">{rx("feelEmpty")}</p>
          {lastTraded && <Button asChild size="sm" variant="outline"><Link href={`/day/${lastTraded.date}`}>{rx("writeNote", { date: f.day(lastTraded.date) })}</Link></Button>}
        </div>
      )}
    </Section>
  );
}

function Weekdays({ data }: { data: ReviewData }) {
  const rx = useReviewText();
  const f = useFormat();
  // Sunday first, as the week starts.
  return (
    <Section title={rx("weekdayTitle")}>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2 text-start font-normal">{rx("colWeekday")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colDays")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colTrades")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colWonLost")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colResult")}</th>
              </tr>
            </thead>
            <tbody>
              {data.weekdays.map(w => (
                <tr key={w.weekday} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">{f.weekday(w.weekday)}</td>
                  <td className="px-4 py-2 text-end"><bdi dir="ltr">{w.days}</bdi></td>
                  <td className="px-4 py-2 text-end"><bdi dir="ltr">{w.trades}</bdi></td>
                  <td className="px-4 py-2 text-end"><bdi dir="ltr">{w.wins} / {w.losses}</bdi></td>
                  <td className="px-4 py-2 text-end"><Money value={w.net} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </Section>
  );
}

function NoteText({ day }: { day: DayRow }) {
  const rx = useReviewText();
  const { t } = useI18n();
  if (!day.noted) return <span className="text-muted-foreground">{rx("noNote")}</span>;
  const parts = [
    day.mood && `${rx("mood")}: ${t(`dayview.${day.mood}`)}`,
    day.sleep && `${rx("sleep")}: ${t(`dayview.${day.sleep}`)}`,
    day.planFollowed != null && `${rx("plan")}: ${rx(day.planFollowed ? "yes" : "no")}`,
  ].filter(Boolean);
  return <span>{parts.join(" · ")}</span>;
}

function PatternBadges({ ids }: { ids: PatternId[] }) {
  const rx = useReviewText();
  if (ids.length === 0) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {ids.map(id => <span key={id} className="rounded bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-700 dark:text-amber-300">{rx(`short_${id}` as ReviewKey)}</span>)}
    </span>
  );
}

function Days({ data }: { data: ReviewData }) {
  const rx = useReviewText();
  const f = useFormat();
  const days = [...data.days].reverse();
  return (
    <Section title={rx("daysTitle")}>
      {/* Phones: one card per day. */}
      <ul className="space-y-3 md:hidden">
        {days.map(d => (
          <li key={d.date}>
            <Link href={`/day/${d.date}`} className="block rounded-lg border border-border bg-card p-3 text-sm hover:bg-muted/40">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{f.day(d.date)}</span>
                {d.finished > 0 ? <Money value={d.net} className="font-medium" /> : <span className="text-muted-foreground">-</span>}
              </div>
              <p className="mt-1 text-muted-foreground">{rx("tradesN", { n: d.trades })} · <bdi dir="ltr">{d.wins} / {d.losses}</bdi></p>
              <div className="mt-2 space-y-1.5"><PatternBadges ids={d.patterns} /><p className="text-xs"><NoteText day={d} /></p></div>
            </Link>
          </li>
        ))}
      </ul>
      {/* Wider screens: a table. */}
      <Card className="hidden md:block">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2 text-start font-normal">{rx("colDate")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colTrades")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colWonLost")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colResult")}</th>
                <th className="px-4 py-2 text-end font-normal">{rx("colFees")}</th>
                <th className="px-4 py-2 text-start font-normal">{rx("colStoodOut")}</th>
                <th className="px-4 py-2 text-start font-normal">{rx("colNote")}</th>
              </tr>
            </thead>
            <tbody>
              {days.map(d => (
                <tr key={d.date} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="whitespace-nowrap px-4 py-2"><Link href={`/day/${d.date}`} className="font-medium text-primary hover:underline" title={rx("openDay")}>{f.day(d.date)}</Link></td>
                  <td className="px-4 py-2 text-end"><bdi dir="ltr">{d.trades}</bdi></td>
                  <td className="px-4 py-2 text-end"><bdi dir="ltr">{d.wins} / {d.losses}</bdi></td>
                  <td className="px-4 py-2 text-end">{d.finished > 0 ? <Money value={d.net} /> : "-"}</td>
                  <td className="px-4 py-2 text-end text-muted-foreground"><bdi dir="ltr">${d.fees.toFixed(2)}</bdi></td>
                  <td className="px-4 py-2"><PatternBadges ids={d.patterns} /></td>
                  <td className="px-4 py-2 text-xs"><NoteText day={d} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </Section>
  );
}
