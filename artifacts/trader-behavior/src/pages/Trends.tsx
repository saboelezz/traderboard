import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LatestTrades } from "@/components/LatestTrades";
import { around } from "@/lib/dates";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Clock, LineChart, MousePointerClick, ZoomIn, ZoomOut } from "lucide-react";
import { CoinLogo } from "@/components/CoinLogo";
import { CoinTable, coinRows } from "@/components/CoinMonths";
import { Amount } from "@/components/Amount";
import { Lines, type Line } from "@/components/Lines";
import { PageHead, Panel as Block } from "@/components/Panel";
import { PickMenu } from "@/components/PickMenus";
import { useBehaviorLines } from "@/components/ReviewLines";
import { useReviewData } from "@/lib/review-data";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { Label as Explain } from "@/components/Info";
import { Columns, NAMES, Panel, PickBar, colourOf, tickText, tipFor, type Slot } from "@/components/Interactive";
import { Sourced } from "@/components/Sourced";
import SpanPicker from "@/components/SpanPicker";
import { BarRows, Inside, SumsTip, TipBox, VersusTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { scaleAmt, tinted, tintedShort, LEAST } from "@/lib/currency";
import { DIM_TITLES, useDimNames } from "@/lib/dim-names";
import { DIMS, HELD, SHOWN, crossFilter, keysFor, pick, sumsBy, valueOf, type Dim, type Picks, type Shown, type Sums } from "@/lib/explore";
import { getJson } from "@/lib/get-json";
import type { Term } from "@/lib/glossary";
import { useI18n } from "@/lib/i18n";
import { say, percent } from "@/lib/say";
import type { MeasureKey, SourceTrade } from "@/lib/source";
import { STEPS, periodHead, periodName, spanDates, spanQuery, useSpan, type Period, type SpanInfo, type Step } from "@/lib/span";
import { countPeriods, periodOf } from "@/lib/trend-rows";
import { useTrendsTemplate, useTrendsText, type TrendsKey } from "@/lib/trends-text";
import { useHistory } from "@/lib/use-history";
import { useKept } from "@/lib/use-kept";
import { useTrades } from "@/lib/use-trades";
import { adds } from "@/lib/adds";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * Trends: "Am I getting better?" By week, month, quarter or year: result, what trades with habits made or lost, the
 * behaviour score and size after a loss, each with one sentence comparing the first and last periods that have enough
 * trades. GET /api/trends-monthly (api-python/traderboard/trends.py) works these out over all trades. The menus above the charts
 * show only some of the trades, and the coins, period by period, follow: the results are then counted here (lib/trend-rows.ts), the score and
 * the size, which need every trade, stay as they are and say so. What a result is made of has pages of its own, so it is one line each here.
 */
interface Month extends Period {
  finished: number; tradingDays: number; net: number; winRate: number | null;
  habitsNet: number; habitTrades: number; score: number | null; sizeAfterLoss: number | null; tradesPerDay: number | null;
}
type Way = "better" | "worse" | "same";
interface Zoom { by: Step; from: string; to: string }
interface View { picks: Picks; shown: Shown; zoom: Zoom[] }
const START: View = { picks: {}, shown: "net", zoom: [] };
const read = (x: unknown): View | null => {
  const v = x as View | null;
  return v && SHOWN.includes(v.shown) && Array.isArray(v.zoom) && v.zoom.every(z => STEPS.includes(z.by)) && typeof v.picks === "object" && v.picks !== null
    && Object.entries(v.picks).every(([k, l]) => DIMS.includes(k as Dim) && Array.isArray(l)) ? { ...v, picks: { ...v.picks, market: undefined, exchange: undefined } } : null;
};
/** What a period falls apart into. A week has no smaller step here, so it opens its report. */
const FINER: Record<Step, Step | null> = { year: "quarter", quarter: "month", month: "week", week: null };

/** The ⓘ explanation of each table heading. */
const TERMS: Partial<Record<TrendsKey, Term>> = { result: "netPnl", habits: "behaviouralCost", score: "disciplineScore", size: "sizeRatio", winRate: "winRate", perDay: "tradesPerDay" };
/** A period with fewer finished trades is shown but not compared. */
const MIN_TRADES = 10;

const tone = (n: number | null | undefined) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");
const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const Money = ({ v, className }: { v: number; className?: string }) => <Ltr className={cn(tone(v), className)}>{tinted(v)}</Ltr>;
const one = (x: number) => (Math.round(x * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1 });
const Dash = () => <span className="text-muted-foreground">-</span>;

const Sentence = ({ k, parts }: { k: TrendsKey; parts: Record<string, ReactNode> }) => <Fill text={useTrendsTemplate()(k)} parts={parts} />;

/** First and last of the periods where `pick` has a value. */
function ends<T>(months: Month[], of: (m: Month) => T | null): [Month, T, Month, T] | null {
  const has = months.filter(m => of(m) != null);
  if (has.length < 2) return null;
  const a = has[0], b = has[has.length - 1];
  return [a, of(a)!, b, of(b)!];
}

const COLUMNS: { k: TrendsKey; of: (m: Month) => number | null; m?: MeasureKey; show: (v: number) => ReactNode }[] = [
  { k: "result", of: m => (m.finished ? m.net : null), m: "net", show: v => <Money v={v} /> },
  { k: "habits", of: m => (m.habitTrades ? m.habitsNet : null), m: "habits", show: v => <Money v={v} /> },
  { k: "score", of: m => m.score, show: v => <Ltr>{Math.round(v)}</Ltr> },
  { k: "size", of: m => m.sizeAfterLoss, show: v => <Ltr>{one(v)}×</Ltr> },
  { k: "winRate", of: m => m.winRate, m: "winRate", show: v => <Ltr>{percent(Math.round(v * 100))}</Ltr> },
  { k: "trades", of: m => m.finished, m: "trades", show: v => <Ltr>{v}</Ltr> },
  { k: "perDay", of: m => m.tradesPerDay, m: "perDay", show: v => <Ltr>{one(v)}</Ltr> },
];

export default function Trends() {
  const { t } = useI18n(), tx = useTrendsText(), names = useDimNames(), [, go] = useLocation();
  const time = useSpan("trends"), { view, change, undo, canUndo } = useHistory<View>("tb_trends", START, read);
  const { shown } = view, zoomed = view.zoom[view.zoom.length - 1];
  const query = zoomed ? spanQuery({ by: zoomed.by, count: "custom", from: zoomed.from, to: zoomed.to }) : spanQuery(time.span);
  const [sort, setSort] = useKept<{ k: TrendsKey; up: boolean }>("tb_sort_trends", { k: "month", up: false }, x => { const s = x as { k: TrendsKey; up: boolean } | null; return s && (s.k === "month" || COLUMNS.some(c => c.k === s.k)) ? { k: s.k, up: !!s.up } : null; });
  const { data, isLoading, isError, isFetching, isPlaceholderData, refetch } = useQuery<SpanInfo & { months: Month[]; hasTrades: boolean }>({
    queryKey: ["trends-monthly", query],
    queryFn: () => getJson(`/api/trends-monthly?${query}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const months = useMemo(() => data?.months ?? [], [data]), by = data?.by ?? "month";
  const from = months[0]?.from ?? "", to = months[months.length - 1]?.to ?? "";
  const { trades } = useTrades(from, to, !!from && !!data?.hasTrades);

  // Other dates above start a new look.
  const asked = spanQuery(time.span), before = useRef(asked);
  useEffect(() => { if (before.current !== asked) { before.current = asked; change(v => ({ zoom: [], picks: { ...v.picks, time: undefined } })); } }, [asked, change]);

  const byKey = useMemo(() => new Map(months.map(m => [m.month, m])), [months]);
  const keys = useMemo(() => ({ ...keysFor("month"), time: periodOf(months) }), [months]);
  /** Periods picked before in other dates are left out. */
  const picks = useMemo<Picks>(() => { const mine = view.picks.time?.filter(k => byKey.has(k)); return { ...view.picks, time: mine?.length ? mine : undefined }; }, [view.picks, byKey]);
  const { chosen, seen } = useMemo(() => crossFilter(trades ?? [], picks, keys) as { chosen: SourceTrade[]; seen: Record<Dim, SourceTrade[]> }, [trades, picks, keys]);
  const sumsOf = useMemo(() => Object.fromEntries(DIMS.map(d => [d, sumsBy(seen[d], keys[d])])) as Record<Dim, Map<string, Sums>>, [seen, keys]);
  const choices = useMemo(() => Object.fromEntries(DIMS.map(d => [d, [...new Set((trades ?? []).map(keys[d]))]])) as Record<Dim, string[]>, [trades, keys]);
  const only = DIMS.some(d => d !== "time" && picks[d]?.length) && !!trades;
  const rows = useMemo<Month[]>(() => (only ? countPeriods(months, seen.time, keys.time) : months), [only, months, seen, keys]);
  /** What each coin gave in each period, of the trades that are chosen. */
  const perPeriod = useMemo(() => {
    const at = new Map(months.map((m, i) => [m.month, i])), by = new Map<string, { trades: number; wins: number; net: number | null }[]>();
    for (const t of seen.time) {
      const i = at.get(keys.time(t));
      if (i == null) continue;
      if (!by.has(t.coin)) by.set(t.coin, months.map(() => ({ trades: 0, wins: 0, net: null })));
      const c = by.get(t.coin)![i];
      c.trades++; c.net = (c.net ?? 0) + t.net; if (t.net > 0) c.wins++;
    }
    return coinRows([...by].map(([symbol, cells]) => ({ symbol, months: cells })));
  }, [months, seen, keys]);
  const pickTime = useCallback((l: string[], add: boolean) => change(v => ({ picks: pick(v.picks, "time", l, add) })), [change]);

  const short = (key: string) => { const h = periodHead(by, byKey.get(key)!); return by === "quarter" ? `${h.top} ${key.slice(0, 4)}` : h.top; };
  const long = (key: string) => periodName(by, byKey.get(key)!);
  const capital = (key: string) => long(key).replace(/^./, c => c.toUpperCase());

  const header = <PageHead icon={LineChart} title={t("nav.trends")} question={tx("question")}><SpanPicker value={time} info={zoomed ? undefined : data} /></PageHead>;

  if (isLoading) return <div className="space-y-6">{header}<div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div></div>;
  if (isError || !data) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-xl border border-border p-6 text-sm space-y-3">
          <p>{tx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button>
        </div>
      </div>
    );
  }
  if (!data.hasTrades || (!zoomed && data.months.every(m => !m.finished))) {
    return (
      <div className="space-y-6">
        {header}
        <LatestTrades dates={data} onGo={d => time.choose(around(data, d))}>
          <div className="rounded-xl border border-border p-6 text-sm space-y-3">
            <p>{tx("noTrades")}</p>
            <Link href="/import" className="text-primary hover:underline">{tx("importLink")}</Link>
          </div>
        </LatestTrades>
      </div>
    );
  }

  // Two or more chosen periods are compared with each other, else the first with the last.
  const compared = (picks.time?.length ?? 0) > 1 ? (m: Month) => picks.time!.includes(m.month) : () => true;
  const enough = rows.filter(m => m.finished >= MIN_TRADES && compared(m)), whole = months.filter(m => m.finished >= MIN_TRADES && compared(m));
  const res = ends(enough, m => m.net);
  const hab = ends(enough, m => (m.habitTrades ? m.habitsNet : null));
  const sco = ends(whole, m => m.score);
  const siz = ends(whole, m => m.sizeAfterLoss);
  const moneyWay = (a: number, b: number): Way => (b - a > 10 ? "better" : a - b > 10 ? "worse" : "same");
  const ways: (Way | null)[] = [
    res && moneyWay(res[1], res[3]),
    hab && moneyWay(hab[1], hab[3]),
    sco && (sco[3] - sco[1] >= 5 ? "better" : sco[1] - sco[3] >= 5 ? "worse" : "same"),
    siz && (Math.abs(siz[3] - 1) < Math.abs(siz[1] - 1) - 0.1 ? "better" : Math.abs(siz[3] - 1) > Math.abs(siz[1] - 1) + 0.1 ? "worse" : "same"),
  ];
  // The score and the size don't follow a choice, so they don't count towards it either.
  const judged = (only ? ways.slice(0, 2) : ways).filter((w): w is Way => w != null);

  const Tag = ({ way }: { way: Way | null }) => way && (
    <span className={cn("text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap",
      way === "better" ? "bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300"
        : way === "worse" ? "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300" : "bg-muted text-muted-foreground")}>
      {tx(way)}
    </span>
  );

  const nameOf = (d: Dim, k: string) => (d === "time" ? (byKey.has(k) ? capital(k) : k) : names(d, k));
  const click = (d: Dim) => (k: string, add: boolean) => change(v => ({ picks: pick(v.picks, d, [k], add) }));
  const clear = (d: Dim) => () => change(v => ({ picks: { ...v.picks, [d]: undefined } }));
  const inside = (d: Dim, m?: MeasureKey) => (k: string) => <Inside trades={seen[d].filter(x => keys[d](x) === k)} m={m} skip={[d]} />;
  const finer = FINER[by];
  const zoomTo = (a: string, b: string) => {
    if (!finer) return go(`/reports?from=${a}&to=${b}`);
    change(v => ({ zoom: [...v.zoom, { by: finer, from: a, to: b }], picks: { ...v.picks, time: undefined } }));
  };
  const hint = finer ? say("Click to filter, hold Ctrl to compare. Double-click to zoom in.") : say("Click to filter, hold Ctrl to compare. Double-click to open its report.");
  const all = seen.time.length;
  const label = (p: Slot) => capital(p.key), row = (k: string) => rows.find(m => m.month === k)!;
  const chart = { ps: months.map(m => ({ key: m.month, from: m.from, to: m.to })) as Slot[], name: label, short: (p: Slot) => short(p.key), picked: picks.time, onPick: pickTime, onOpen: (p: Slot) => zoomTo(p.from, p.to), height: "h-44", faint: (k: string) => row(k).finished < MIN_TRADES };
  const few = (k: string) => row(k).finished < MIN_TRADES && <p className="text-muted-foreground">{say("Too few trades to compare.")}</p>;
  const before1 = (k: string, of: (m: Month) => number | null) => { const i = months.findIndex(m => m.month === k); for (let j = i - 1; j >= 0; j--) { const v = of(months[j]); if (v != null) return { name: say("Before: {period}", { period: long(months[j].month) }), v }; } return null; };

  /** The two periods a sentence compares, in everything the table has. */
  const pair = (e: [Month, unknown, Month, unknown] | null | false) => (e ? hover(() => { const [a, , b] = e; return (
    <VersusTip title={say("Compare two periods")} names={[capital(a.month), capital(b.month)]} rows={[
      [tx("result"), "money", a.net, b.net], [tx("habits"), "money", a.habitTrades ? a.habitsNet : null, b.habitTrades ? b.habitsNet : null], [tx("score"), "count", a.score, b.score], [tx("size"), "ratio", a.sizeAfterLoss, b.sizeAfterLoss],
      [tx("winRate"), "pct", a.winRate, b.winRate], [tx("trades"), "count", a.finished, b.finished], [tx("perDay"), "ratio", a.tradesPerDay, b.tradesPerDay]]} />
  ); }) : {});
  const card = (title: string, term: Term, way: Way | null, line: ReactNode, body: ReactNode, right?: ReactNode, fixed?: boolean) => (
    <Panel folds={["behaviouralCost", "disciplineScore", "sizeRatio"].includes(term)} title={<Explain wrap term={term}>{title}</Explain>} active={!!picks.time?.length} onClear={clear("time")} right={<><Tag way={fixed && only ? null : way} />{right}</>}>
      <p className="mb-2 min-h-10 text-sm leading-relaxed">{fixed && only && body ? <span className="text-muted-foreground">{say("This one counts all your trades. It can't be split by what you chose.")}</span> : line}</p>
      <div className={cn(fixed && only && "opacity-60")}>{body}</div>
    </Panel>
  );
  const net = shown === "net", tooFew = say("Too few trades to compare.");
  const value = (k: string) => { const s = sumsOf.time.get(k); return s ? valueOf(s, shown) : trades ? null : net ? row(k).net : shown === "trades" ? row(k).finished : shown === "winRate" ? row(k).winRate : null; };
  const other = !net && ends(enough, m => value(m.month));
  /** Which trades the charts and tables count: a menu for each thing there is a choice of. */
  const menu = (d: Exclude<Dim, "time">) => {
    const there = d === "held" ? [...HELD, ""].filter(k => choices.held.includes(k)) : [...choices[d]].sort((a, b) => (sumsOf[d].get(b)?.trades ?? 0) - (sumsOf[d].get(a)?.trades ?? 0));
    if (!picks[d]?.length && (there.length < 2 || !there.some(Boolean))) return null;
    return <PickMenu key={d} name={say(DIM_TITLES[d])} picked={picks[d]} onPick={k => click(d)(k, true)} onClear={clear(d)}
      items={there.map(k => ({ key: k, name: nameOf(d, k), icon: d === "coin" ? <CoinLogo symbol={k} size={16} /> : undefined, n: sumsOf[d].get(k)?.trades ?? 0 }))} />;
  };
  const mine = months.filter(m => picks.time?.includes(m.month));
  const small = "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium transition-colors hover:border-primary/50 hover:text-primary";

  const column = COLUMNS.find(c => c.k === sort.k);
  const listed = [...rows].sort((a, b) => {
    const va = column ? column.of(a) : a.from, vb = column ? column.of(b) : b.from;
    // Periods without a number stay at the end, whichever way it is sorted.
    if (va == null || vb == null) return va === vb ? 0 : va == null ? 1 : -1;
    return (sort.up ? 1 : -1) * (va < vb ? -1 : va > vb ? 1 : 0);
  });
  const idsIn = (k: string) => (only ? { ids: seen.time.filter(x => keys.time(x) === k).map(x => x.id) } : undefined);

  return (
    <div className={cn("space-y-4", isFetching && isPlaceholderData && "opacity-80 transition-opacity")}>
      {header}

      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm">
        {zoomed && <span className="font-semibold">{spanDates(zoomed.from, zoomed.to)}</span>}
        <div {...pair(res)}>{res ? <Sentence k="verdict" parts={{
          m1: <span className="font-semibold">{long(res[0].month)}</span>,
          m2: <span className="font-semibold">{long(res[2].month)}</span>,
          n: <Ltr className="font-semibold">{judged.filter(w => w === "better").length}</Ltr>,
          total: <Ltr>{judged.length}</Ltr>,
        }} /> : tx("verdictFew", { n: MIN_TRADES })}</div>
        <span className="ms-auto flex gap-1.5">
          {mine.length > 0 && <button type="button" onClick={() => zoomTo(mine[0].from, mine[mine.length - 1].to)} className={cn(small, "border-primary text-primary")}><ZoomIn className="h-3.5 w-3.5" />{finer ? say("Zoom in") : say("Open its report")}</button>}
          {zoomed && <button type="button" onClick={() => change(v => ({ zoom: v.zoom.slice(0, -1), picks: { ...v.picks, time: undefined } }))} className={small}><ZoomOut className="h-3.5 w-3.5" />{say("Zoom out")}</button>}
        </span>
      </div>

      <PickBar picks={picks} nameOf={nameOf} onRemove={(d, k) => (k == null ? clear(d)() : click(d)(k, true))} undo={undo} canUndo={canUndo} reset={() => change(() => ({ picks: {}, zoom: [] }))} canReset={!!zoomed || DIMS.some(d => picks[d]?.length)}>
        {trades && <><span className="text-muted-foreground">{say("Show only")}</span>{(["coin", "habit", "held", "side", "mood", "plan"] as const).map(menu)}</>}
      </PickBar>

      <div className="grid gap-3 md:grid-cols-2">
        {card(net ? tx("resultTitle") : say(NAMES[shown]), net ? "netPnl" : shown === "winRate" ? "winRate" : "netPnl", net ? ways[0] : null,
          net ? (res ? <Sentence k="resultLine" parts={{ a: <Money v={res[1]} />, b: <Money v={res[3]} />, m1: long(res[0].month), m2: long(res[2].month) }} /> : tooFew)
            : other ? <Fill text={say("{m1}: {a}. {m2}: {b}.")} parts={{ a: <Ltr className="font-semibold">{shown === "trades" || shown === "winRate" ? tickText(shown, other[1]) : tintedShort(other[1])}</Ltr>, b: <Ltr className="font-semibold">{shown === "trades" || shown === "winRate" ? tickText(shown, other[3]) : tintedShort(other[3])}</Ltr>, m1: capital(other[0].month), m2: capital(other[2].month) }} /> : tooFew,
          <Columns {...chart} value={value} colour={v => colourOf(shown, v)} text={v => tickText(shown, v)}
            body={p => <SumsTip name={label(p)} s={sumsOf.time.get(p.key)} all={all} hint={hint}>{inside("time")(p.key)}{few(p.key)}</SumsTip>} />,
          <select value={shown} onChange={e => { const m = e.target.value as Shown; change(() => ({ shown: m })); }} aria-label={say("What the charts show")} className="h-7 rounded-md border border-border bg-card px-1.5 text-xs font-medium">
            {SHOWN.map(m => <option key={m} value={m}>{say(NAMES[m])}</option>)}
          </select>)}

        {card(tx("habitsTitle"), "behaviouralCost", ways[1], hab
          ? (hab[1] < 0 && hab[3] < 0
            ? <Sentence k="habitsCostLine" parts={{ a: <Ltr className="font-semibold">{tinted(-hab[1])}</Ltr>, b: <Ltr className="font-semibold">{tinted(-hab[3])}</Ltr>, m1: long(hab[0].month), m2: long(hab[2].month) }} />
            : <Sentence k="habitsLine" parts={{ a: <Money v={hab[1]} />, b: <Money v={hab[3]} />, m1: long(hab[0].month), m2: long(hab[2].month) }} />)
          : tooFew,
          <Columns {...chart} value={k => (row(k).habitTrades ? row(k).habitsNet : null)} colour={v => colourOf("net", v)} text={scaleAmt}
            body={p => { const r = row(p.key); return (
              <TipBox title={label(p)} hint={hint} sub={!r.habitTrades && say("No trades with a habit")} lines={r.habitTrades ? [
                { name: tx("habits"), value: <Money v={r.habitsNet} /> }, { name: say("Trades"), value: <Ltr>{r.habitTrades}</Ltr> },
                { name: say("Everything else"), value: <Money v={r.net - r.habitsNet} /> }, { name: say("Net P&L"), value: <Money v={r.net} />, strong: true }] : []}>
                <Inside trades={seen.time.filter(x => x.habit && keys.time(x) === p.key)} skip={["time", "coin"]} />{few(p.key)}
              </TipBox>); }} />)}

        {card(tx("scoreTitle"), "disciplineScore", ways[2], sco
          ? <Sentence k="scoreLine" parts={{ a: <Ltr className="font-semibold">{Math.round(sco[1])}</Ltr>, b: <Ltr className="font-semibold">{Math.round(sco[3])}</Ltr>, m1: long(sco[0].month), m2: long(sco[2].month) }} />
          : tx("scoreNone"),
          months.some(m => m.score != null) && <Columns {...chart} line={100} value={k => byKey.get(k)!.score} colour={() => "var(--series-1)"} text={v => String(Math.round(v))}
            body={p => { const m = byKey.get(p.key)!, was = before1(p.key, x => x.score); return (
              <TipBox title={label(p)} hint={hint} sub={m.score == null && say("Not enough trades for a score")} lines={[
                m.score != null && { name: tx("score"), value: <Ltr>{Math.round(m.score)}/100</Ltr> }, was && { name: was.name, value: <Ltr>{Math.round(was.v)}</Ltr> }, { name: say("Trades"), value: <Ltr>{m.finished}</Ltr> }]}>
                <p className="text-muted-foreground">{say("100 means no habit was found that costs you.")}</p>
              </TipBox>); }} />, undefined, true)}

        {card(tx("sizeTitle"), "sizeRatio", ways[3], siz
          ? <Sentence k="sizeLine" parts={{ a: <Ltr className="font-semibold">{one(siz[1])}</Ltr>, b: <Ltr className="font-semibold">{one(siz[3])}</Ltr>, m1: long(siz[0].month), m2: long(siz[2].month) }} />
          : tx("sizeNone"),
          months.some(m => m.sizeAfterLoss != null) && <Columns {...chart} line={1} value={k => byKey.get(k)!.sizeAfterLoss} colour={() => "var(--series-1)"} text={v => (v ? `${one(v)}×` : "0")}
            body={p => { const m = byKey.get(p.key)!, was = before1(p.key, x => x.sizeAfterLoss); return (
              <TipBox title={label(p)} hint={hint} sub={m.sizeAfterLoss == null && say("Too few trades after a loss")} lines={[
                m.sizeAfterLoss != null && { name: tx("size"), value: <Ltr>{one(m.sizeAfterLoss)}×</Ltr> }, was && { name: was.name, value: <Ltr>{one(was.v)}×</Ltr> }, { name: say("Trades"), value: <Ltr>{m.finished}</Ltr> }]}>
                <p className="text-muted-foreground">{say("1× means the same size as your other trades.")}</p>
              </TipBox>); }} />, undefined, true)}
      </div>

      {!trades ? <Skeleton className="h-64 rounded-xl" /> : (
        <>
          {/* The pages behind these lines know nothing of a choice made here. */}
          {!DIMS.some(d => picks[d]?.length) && trades.length > 0 && <Behind trades={trades} from={from} to={to} />}
          {perPeriod.length > 0 && <CoinTable info={data} coins={perPeriod} />}
        </>
      )}

      <section className="rounded-xl border border-border bg-card overflow-x-auto">
        <h2 className="font-semibold px-4 pt-4 pb-2 sticky start-0 w-fit">{tx("table")}</h2>
        <table ref={cards} className="cards w-full text-sm">
          <thead>
            <tr className="text-muted-foreground">
              {(["month", ...COLUMNS.map(c => c.k)] as TrendsKey[]).map((k, i) => (
                <th key={k} aria-sort={sort.k === k ? (sort.up ? "ascending" : "descending") : "none"} className={cn("font-medium px-3 py-2 whitespace-nowrap", i === 0 ? "text-start ps-4" : "text-end")}>
                  <button type="button" title={say("Sort by this column")} onClick={() => setSort(s => ({ k, up: s.k === k ? !s.up : false }))} className={cn("hover:text-foreground", sort.k === k && "text-foreground")}>{tx(k)}{sort.k === k ? (sort.up ? " ↑" : " ↓") : ""}</button>{TERMS[k] && <Explain term={TERMS[k]}>{""}</Explain>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {listed.map(m => {
              const on = !!picks.time?.includes(m.month);
              return (
                <tr key={m.month} className={cn("border-t border-border/60 transition-colors hover:bg-muted/50", on && "bg-primary/10", !!picks.time?.length && !on && "opacity-50", m.finished < MIN_TRADES && "text-muted-foreground")}>
                  <td className="ps-3 px-3 py-1.5 whitespace-nowrap">
                    <button type="button" aria-pressed={on} onClick={e => pickTime([m.month], adds(e))} onDoubleClick={() => zoomTo(m.from, m.to)} {...tipFor(capital(m.month), sumsOf.time.get(m.month), hint, () => inside("time")(m.month), all)}
                      className="rounded px-1 py-0.5 text-start hover:bg-primary/10 hover:text-primary">{capital(m.month)}{m.partial && <span className="text-xs text-muted-foreground"> · {tx("soFar")}</span>}</button>
                  </td>
                  {COLUMNS.map(c => {
                    const v = c.of(m), fixed = !c.m && only;
                    return (
                      <td key={c.k} className={cn("px-3 py-1.5 text-end whitespace-nowrap last:pe-4", c.k === "result" && "card-net", fixed && "opacity-60")}>
                        {v == null ? <Dash /> : c.m && m.finished ? <Sourced m={c.m} name={tx(c.k)} about={capital(m.month)} from={m.from} to={m.to} where={idsIn(m.month)}>{c.show(v)}</Sourced>
                          : c.show(v)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <p className="text-xs text-muted-foreground">{tx("note", { n: MIN_TRADES })}{only && <> {say("The table follows what you chose: {n} trades.", { n: chosen.length })}</>}</p>
    </div>
  );
}

/** What is behind the result, one line each: the pages these lines open show it in full, for the same dates. */
function Behind({ trades, from, to }: { trades: SourceTrade[]; from: string; to: string }) {
  const { t } = useI18n(), names = useDimNames(), dates = `from=${from}&to=${to}`, keys = keysFor("month");
  const split = (d: Exclude<Dim, "time">) => [...sumsBy(trades, keys[d])].filter(([k]) => k !== "").map(([k, s]) => ({ key: k, name: names(d, k), v: s.net, n: s.trades })).sort((a, b) => b.v - a.v);
  const tip = (title: string, rows: { key: string; name: string; v: number }[]) => () => <TipBox title={title} hint={say("Click to look closer")}><BarRows most={8} rows={rows} /></TipBox>;
  const ends = (d: "held" | "side", icon: Line["icon"], href: string, page: string): Line | false => {
    const rows = split(d), top = rows[0], last = rows[rows.length - 1];
    return rows.length > 1 && { id: d, icon, name: say(DIM_TITLES[d]), href, to: page, tip: tip(say(DIM_TITLES[d]), rows),
      text: <Fill text={say("Best: {best}, {a}. Most room to improve: {last}, {b}.")} parts={{ best: top.name, a: <Amount v={top.v} />, last: last.name, b: <Amount v={last.v} /> }} /> };
  };
  const { habits, mood } = useBehaviorLines(useReviewData({ from, to }).data);
  return (
    <Block folds title={say("What made this result")} note={say("Each line opens the page that shows it in full, for the same dates.")}>
      <Lines rows={[
        habits,
        ends("held", Clock, `/trades?${dates}&made=held`, t("nav.trades")),
        ends("side", ArrowLeftRight, `/trades?${dates}&made=side`, t("nav.trades")),
        mood,
        { id: "all", icon: MousePointerClick, name: say("Side by side"), href: `/?tab=interactive&${dates}`, to: say("Interactive"), text: say("Click a coin, a habit or a time and see everything else change with it.") },
      ]} />
    </Block>
  );
}
