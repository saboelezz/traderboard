import { Fill } from "@/components/Fill";
import DateChooser from "@/components/DateChooser";
import { DATE_KEYS, named } from "@/lib/dates";
import { DayBars, OnePeriod, SideBySide } from "@/components/BoardViews";
import { useDensity } from "@/lib/density";
import BoardResults from "@/components/BoardResults";
import BoardControls, { NO_FILTER, isFiltered, useBoardFilter, useCompare, type BoardFilter, type Choices, type Compare } from "@/components/BoardControls";
import { Label as Explain } from "@/components/Info";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { openMonth } from "@/lib/example";
import { useGuide } from "@/lib/guide";
import { useEarly } from "@/components/HabitCheck";
import { LatestTrades } from "@/components/LatestTrades";
import { cardsUpTo } from "@/lib/dates";
import { say, when, percent } from "@/lib/say";
import DashboardHealth, { HealthChips } from "@/components/DashboardHealth";
import { tintedWhole, LEAST } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import { parseISO } from "date-fns";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { getJson } from "@/lib/get-json";
import { useBoardTemplate, useBoardText, type BoardKey } from "@/lib/board-text";
import { cn } from "@/lib/utils";
import { hover } from "@/components/FollowTip";
import { SourceScope, Sourced } from "@/components/Sourced";
import { TipBox, TradesTip, VersusTip } from "@/components/Tips";
import { coinOf } from "@/components/CoinLogo";
import { useDimNames } from "@/lib/dim-names";
import { openIn, soFar, useOpenTrades, type OpenTrade } from "@/lib/open-trades";
import { whereOf } from "@/lib/source";

/**
 * The dashboard's money view, laid out like a seller's profit dashboard: a tile per period,
 * then the open period's results, trade by trade or added up (BoardResults). Numbers come from GET /api/board.
 */

export type HabitId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "late_night" | "busy_days" | "chasing" | "lottery" | "liquidated";
interface Totals { trades: number; finished: number; open: number; wins: number; losses: number; gross: number | null; fees: number; net: number; winRate: number | null }
interface Coin { symbol: string; market: string; trades: number; wins: number; winRate: number | null; gross: number; fees: number; net: number; habitNet: number; habitTrades: number }
type TileKey = "today" | "yesterday" | "last7" | "last30" | "week" | "lastWeek" | "month" | "lastMonth"
  | "quarter" | "lastQuarter" | "year" | "lastYear" | "weekAgo" | "monthAgo" | "quarterAgo" | "custom";
export type GroupBy = "trade" | "coin" | "market" | "exchange" | "side" | "day";
export interface GroupRow { key: string; trades: number; winRate: number | null; gross: number; fees: number; net: number; habitNet: number; habitTrades: number }
export interface Tile {
  id: string; key: TileKey; partial: boolean;
  from: string; to: string; prevFrom: string; prevTo: string;
  groups?: Record<Exclude<GroupBy, "trade" | "coin">, GroupRow[]>;
  totals: Totals;
  habits: { id: HabitId; trades: number; net: number }[];
  habitsNet: number; habitTrades: number;
  other: { trades: number; net: number };
  coins: Coin[];
  /** Null when the cards are compared with nothing. */
  previous: { totals: Totals; habitsNet: number; habitTrades: number } | null;
}

/** Tile header shades, darkest first; index.css .tile-head-*. */
const HEAD = ["tile-head-0", "tile-head-1", "tile-head-2", "tile-head-3", "tile-head-4"];
const DEFAULT_TILES = ["today", "yesterday", "last7", "month", "lastMonth"];
const STORE = "tb_board_tiles", JUMP = "tb_board_latest";

/**
 * The periods the customer picked for the cards, kept on this device. `visit` shows other ones, those of the latest trades, for this visit
 * only, like dates chosen on any page. Choosing periods or a newer finished trade ends it.
 */
function useTileChoice() {
  const [ids, setIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
      if (Array.isArray(saved) && saved.length === DEFAULT_TILES.length && saved.every(x => typeof x === "string")) return saved;
    } catch { /* fall back to the default */ }
    return DEFAULT_TILES;
  });
  const last = useGuide().data?.lastFinished;
  const [jump, setJump] = useState<{ ids: string[]; last: string } | null>(() => { try { return JSON.parse(sessionStorage.getItem(JUMP) ?? "null"); } catch { return null; } });
  const visit = (next: string[] | null) => {
    const j = next && last ? { ids: next, last } : null;
    setJump(j);
    try { if (j) sessionStorage.setItem(JUMP, JSON.stringify(j)); else sessionStorage.removeItem(JUMP); } catch { /* private mode */ }
  };
  const save = (next: string[]) => {
    visit(null);
    setIds(next);
    if (next.join() === DEFAULT_TILES.join()) localStorage.removeItem(STORE); else localStorage.setItem(STORE, JSON.stringify(next));
  };
  return [jump && jump.last === last ? jump.ids : ids, save, visit] as const;
}
/** A card's period in words. Periods further back go by their own name, such as "October". */
export function tileName(tx: (k: BoardKey) => string, tile: Tile): string {
  const from = tile.from + "T12:00:00";
  if (tile.key === "weekAgo") return say("{n} weeks ago", { n: tile.id.split("-")[1] });
  if (tile.key === "monthAgo") return when(from, tile.from.slice(0, 4) === String(new Date().getFullYear()) ? { month: "long" } : { month: "short", year: "numeric" });
  if (tile.key === "quarterAgo") return say("Q{q} {year}", { q: Math.floor((Number(tile.from.slice(5, 7)) - 1) / 3) + 1, year: tile.from.slice(0, 4) });
  return tx(tile.key);
}

export const pct = (r: number | null) => (r == null ? "-" : percent(Math.round(r * 100)));
const tone = (n: number | null | undefined) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");
export const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
/** `said`: the words beside it already say it is a loss, so it needs no minus. */
export const Money = ({ v, said, className }: { v: number | null; said?: boolean; className?: string }) => <Ltr className={cn(tone(v), className)}>{v == null ? "-" : tintedWhole(said ? Math.abs(v) : v)}</Ltr>;

const Sentence = ({ k, parts }: { k: BoardKey; parts: Record<string, ReactNode> }) => <Fill text={useBoardTemplate()(k)} parts={parts} />;

export function useTileDates() {
  const { lang } = useI18n();
  return useMemo(() => {
    const f = new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { day: "numeric", month: "short" });
    // Each end is its own isolated piece: in right-to-left text a dash between two bare
    // numbers would show "19-1" for "1-19".
    return (a: string, b: string): ReactNode => (a === b ? <bdi>{f.format(parseISO(a))}</bdi>
      : <><bdi>{f.format(parseISO(a))}</bdi> – <bdi>{f.format(parseISO(b))}</bdi></>);
  }, [lang]);
}

/** The numbers of the cards. */
function useNumbers(ids: string[], compare: Compare, filter: BoardFilter) {
  const query = new URLSearchParams({ tiles: ids.join(","), compare, ...filter }).toString();
  return useQuery<{ today: string; tiles: Tile[]; choices?: Choices }>({
    queryKey: ["board", query],
    queryFn: () => getJson(`/api/board?${query}`),
    staleTime: 30_000,
    placeholderData: prev => prev,
  });
}
/** Asks for them before the board is there to show them (pages/Dashboard.tsx). */
export function useBoardAhead(): void { useNumbers(useTileChoice()[0], useCompare()[0], useBoardFilter()[0]); }

export default function MoneyBoard() {
  const tx = useBoardText();
  const [ids, setIds, visit] = useTileChoice();
  const [open, setOpen] = useState<number | null>(() => Math.max(0, ids.indexOf(openMonth)));
  const [filter, setFilter] = useBoardFilter();
  const [compare, setCompare] = useCompare();
  const view = useDensity();
  const { data, isLoading, isError, refetch } = useNumbers(ids, compare, filter);
  // Asked for after the cards, so that they come first, and only when one of them has open trades.
  const anyOpen = !!data?.tiles.some(x => x.totals.open > 0), { data: still } = useOpenTrades(anyOpen);
  const opens = useMemo(() => data?.tiles.map(x => (anyOpen && still ? openIn(still.open, x, filter) : [])) ?? [], [data, anyOpen, still, filter]);
  const choose = (i: number, id: string) => { const next = [...ids]; next[i] = id; setIds(next); setOpen(i); };
  // On a phone the tiles scroll sideways: start at the open one, not at an empty "today".
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const tile = el.querySelector<HTMLElement>('[data-open="true"]')?.getBoundingClientRect();
    if (!tile) return;
    // Moves the row only. scrollIntoView would also pull the page down, past the guide above it.
    const box = el.getBoundingClientRect();
    el.scrollLeft += getComputedStyle(el).direction === "rtl" ? tile.right - box.right : tile.left - box.left;
  }, [data]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="rounded-xl border border-border p-6 text-sm space-y-3">
        <p>{tx("failed")}</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button>
      </div>
    );
  }
  const filtered = isFiltered(filter);
  const shown = opens.some(x => x.length) ? opens : null; // on every card or on none, so their lines stay level
  const at = view === "standard" ? open ?? -1 : open ?? 0, selected = data.tiles[at] ?? null, list = { open: opens[at] ?? [], rate: still?.rate ?? 1 };
  return (
    <div className="space-y-5">
      <BoardControls tiles={ids} onTiles={next => { setIds(next); setOpen(Math.max(0, next.indexOf("month"))); }}
        filter={filter} onFilter={setFilter} compare={compare} onCompare={setCompare} choices={data.choices} />
      {filtered && data.tiles.every(x => x.totals.trades === 0) && (
        <p role="status" className="rounded-lg border border-border bg-card px-4 py-3 text-sm">
          {say("No trades match this filter in these periods.")} <button type="button" onClick={() => setFilter(NO_FILTER)} className="text-primary hover:underline">{say("Show all trades")}</button>
        </p>
      )}
      {!filtered && data.tiles.every(x => x.totals.finished === 0) && <LatestTrades onGo={d => { visit(cardsUpTo(d, data.today)); setOpen(0); }} />}
      {view === "compact" ? (
        <SideBySide filter={filter} opens={shown} tiles={data.tiles} open={open ?? 0} today={data.today} compare={compare} onChoose={choose} onOpen={setOpen}>
          {selected && <BoardResults dense tile={selected} filter={filter} {...list} />}
        </SideBySide>
      ) : view === "comfortable" ? (
        <OnePeriod filter={filter} opens={shown} tiles={data.tiles} open={open ?? 0} today={data.today} compare={compare} filtered={filtered} onChoose={choose} onOpen={setOpen} />
      ) : (
      <div ref={row} className="flex xl:grid xl:grid-cols-5 gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 md:scroll-px-0 pb-1 -mx-4 px-4 md:mx-0 md:px-0 no-scrollbar">
        {data.tiles.map((tile, i) => (
          <TileCard key={i} open={shown?.[i]} tile={tile} head={HEAD[i % HEAD.length]} active={open === i} today={data.today} compare={compare} filter={filter} filtered={filtered}
            onChoose={id => choose(i, id)} onToggle={() => setOpen(open === i ? null : i)} />
        ))}
      </div>
      )}
      {view !== "compact" && selected && !filtered && <DashboardHealth from={selected.from} to={selected.to} />}
      {view !== "compact" && selected && <BoardResults tile={selected} filter={filter} {...list} />}
    </div>
  );
}

/** The period of a card, as a button that opens the date chooser, with its dates under it. `plain` is for a light background. */
export function PeriodSelect({ tile, today, onChoose, plain = false }: { tile: Tile; today: string; onChoose: (id: string) => void; plain?: boolean }) {
  const tx = useBoardText();
  const dates = useTileDates();
  const key = DATE_KEYS.find(k => k === tile.key);
  return (
    <>
      <DateChooser look={plain ? "card" : "tile"} without={["all"]} value={key ? { from: tile.from, to: tile.to, preset: key } : named(tile.from, tile.to, today || undefined)}
        name={tile.key.endsWith("Ago") ? tileName(tx, tile) : undefined} onChange={r => onChoose(r.preset === "custom" ? `custom:${r.from}:${r.to}` : r.preset)} />
      <div className={cn("text-xs mt-1", plain ? "text-muted-foreground" : "opacity-95")}>{dates(tile.from, tile.to)}</div>
    </>
  );
}

/** A period's five figures and the coins behind them. */
export const PeriodTip = ({ tile, title, sub, filter, hint }: { tile: Tile; title: string; sub: ReactNode; filter: BoardFilter; hint?: string }) => <TradesTip title={title} sub={sub} from={tile.from} to={tile.to} where={whereOf(filter)} hint={hint} />;

/** The period this one is compared with, and how much better or worse this one is. */
export function Before({ tile, compare, className }: { tile: Tile; compare: Compare; className?: string }) {
  const tx = useBoardText(), prev = tile.previous?.totals;
  if (!prev) return null;
  const now = tile.totals, change = prev.finished && now.finished ? now.net - prev.net : null;
  const before = <Money v={prev.finished ? prev.net : null} />;
  return (
    <div className={cn("tipped text-muted-foreground", className)} {...hover(() => (
      <VersusTip title={tileName(tx, tile)} names={[compare === "year" ? say("Last year") : say("Before"), say("Now")]} rows={[
        [say("Net P&L"), "money", prev.finished ? prev.net : null, now.finished ? now.net : null], [say("Trades"), "count", prev.finished, now.finished],
        [say("Win rate"), "pct", prev.winRate, now.winRate], [say("Fees"), "money", prev.finished ? -prev.fees : null, now.finished ? -now.fees : null]]} />
    ))}>
      <div>{compare === "year" ? <>{say("Same dates last year")}: {before}</>
        : <Sentence k={!tile.partial ? "before" : tile.key === "month" ? "sameDays" : "sameBefore"} parts={{ v: before }} />}</div>
      {change != null && Math.abs(change) >= LEAST && <div>{say(change > 0 ? "Better by" : "Worse by")} <Money v={change} said /></div>}
    </div>
  );
}

/**
 * The open trades of a card: how many, and how they are doing together. They stand on their own: the card's result counts finished trades only.
 * Two lines for the card's list of figures, drawn by `line`.
 */
export function useOpenFigures(open: OpenTrade[] | undefined): [key: string, name: string, value: ReactNode][] {
  const names = useDimNames();
  if (!open) return [];
  const sum = soFar(open), tip = open.length ? hover(() => (
    <TipBox title={say("Open now")} hint={say("The result so far is after the fees paid until now. It joins your net P&L when the trade closes.")}
      lines={[...open.slice(0, 8).map(r => ({ name: <><bdi>{coinOf(r.symbol)}</bdi> · {names("side", r.side)}</>, value: <Money v={r.result} /> })), open.length > 1 && { name: say("Result so far"), value: <Money v={sum} />, strong: true }]} />
  )) : {};
  return [["open", say("Open now"), <span {...tip}><Ltr>{open.length}</Ltr></span>], ["soFar", say("Result so far"), <span {...tip}><Money v={sum} /></span>]];
}

/** The same in one small line, for a period that is not the chosen one. */
export const OpenLine = ({ open }: { open?: OpenTrade[] }) => (!open?.length ? null
  : <span className="flex justify-between gap-2 text-[11px] leading-4 text-muted-foreground"><span>{say("Open now")} <Ltr>{open.length}</Ltr></span><Money v={soFar(open)} /></span>);

function TileCard({ open, tile, head, active, today, compare, filter, filtered, onChoose, onToggle }: {
  open?: OpenTrade[]; tile: Tile; head: string; active: boolean; today: string; compare: Compare; filter: BoardFilter; filtered: boolean; onChoose: (id: string) => void; onToggle: () => void;
}) {
  const tx = useBoardText(), dates = useTileDates();
  const t = tile.totals, still = useOpenFigures(open);
  // With few trades a habit may have shown, but it is too early to call it a cost of theirs.
  const early = !!useEarly();
  const habitLabel = early ? say("Trades with a habit") : tx("habitTrades");
  return (
    <SourceScope from={t.finished ? tile.from : ""} to={tile.to} where={whereOf(filter)}>
    <div data-open={active} {...hover(() => <PeriodTip tile={tile} title={tileName(tx, tile)} sub={dates(tile.from, tile.to)} filter={filter} />)} className={cn("snap-start shrink-0 w-[78%] sm:w-[46%] lg:w-[31%] xl:w-auto rounded-xl border bg-card overflow-hidden flex flex-col transition-shadow",
      active ? "border-primary ring-2 ring-primary/30 shadow-md" : "border-border")}>
      {/* Five cards on a small laptop leave each one little room: less space at the sides keeps the long names of some languages whole. */}
      <div className={cn("px-4 py-3 text-white xl:max-[1399px]:px-3 xl:max-[1399px]:[&_button_*]:text-sm", head)}>
        <PeriodSelect tile={tile} today={today} onChoose={onChoose} />
      </div>
      <div className="p-4 space-y-3 flex-1 xl:max-[1399px]:px-3">
        <div>
          <div className="text-xs text-muted-foreground"><Explain term="netPnl">{tx("result")}</Explain></div>
          <div className="text-2xl font-bold"><Sourced m="net" name={tx("result")}><Money v={t.finished ? t.net : null} /></Sourced></div>
          <Before tile={tile} compare={compare} className="text-[11px] leading-4 mt-0.5 min-h-8" />
          <div className="mt-2"><DayBars tile={tile} /></div>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm border-t border-border pt-3 xl:max-[1399px]:gap-x-1.5 xl:max-[1399px]:[&_[data-info]]:p-0">
          <div><dt className="text-[11px] text-muted-foreground">{tx("trades")}</dt><dd><Sourced m="trades" name={tx("trades")}><Ltr>{t.finished}</Ltr></Sourced></dd></div>
          <div><dt className="text-[11px] text-muted-foreground"><Explain term="winRate">{tx("winRate")}</Explain></dt><dd><Sourced m="winRate" name={tx("winRate")}><Ltr>{pct(t.winRate)}</Ltr></Sourced></dd></div>
          <div><dt className="text-[11px] text-muted-foreground"><Explain term="fees">{tx("fees")}</Explain></dt><dd><Sourced m="fees" name={tx("fees")}><Money v={t.finished ? -t.fees : null} /></Sourced></dd></div>
          <div><dt className="text-[11px] text-muted-foreground"><Explain wrap term="behaviouralCost">{habitLabel}</Explain></dt><dd><Sourced m="habits" name={habitLabel}><Money v={tile.habitTrades ? tile.habitsNet : null} /></Sourced>{early && tile.habitTrades > 0 && <span className="block text-[11px] leading-4 text-muted-foreground">{say("Too early to tell")}</span>}</dd></div>
          {still.map(([k, name, value]) => <div key={k}><dt className="text-[11px] text-muted-foreground">{name}</dt><dd>{value}</dd></div>)}
        </dl>
        {/* Scores are worked out from every trade, so they would not match filtered cards. */}
        {!filtered && <HealthChips from={tile.from} to={tile.to} />}
      </div>
      <button onClick={onToggle} aria-expanded={active}
        className={cn("flex items-center justify-center gap-1 py-2 text-sm font-medium border-t border-border transition-colors",
          active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted")}>
        {active ? tx("less") : tx("more")}
        {active ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
    </div>
    </SourceScope>
  );
}
