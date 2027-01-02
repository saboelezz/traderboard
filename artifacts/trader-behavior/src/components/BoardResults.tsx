import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { coinPage } from "@/lib/coins";
import { Fees } from "@/components/FeeParts";
import { hover } from "@/components/FollowTip";
import { SourceScope, Sourced } from "@/components/Sourced";
import { TradeTip, TradesTip } from "@/components/Tips";
import { Liquidated } from "@/components/MoneyMoves";
import { type BoardFilter } from "@/components/BoardControls";
import { AmountSide, ariaSort, SortButton, TradeSub, useSort } from "@/components/SortHead";
import TradeNotes from "@/components/TradeNotes";
import TradeWords from "@/components/TradeWords";
import { GAIN, OUT } from "@/components/Amount";
import { Ltr, Money, pct, tileName, useTileDates, type GroupBy, type GroupRow, type HabitId, type Tile } from "@/components/MoneyBoard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBoardText, type BoardKey } from "@/lib/board-text";
import { useReviewText } from "@/lib/review-text";
import { getJson } from "@/lib/get-json";
import { press } from "@/lib/press";
import { withMinus } from "@/lib/currency";
import type { OpenTrade } from "@/lib/open-trades";
import { say, spanText, when, percent } from "@/lib/say";
import { sorted, type SortValue } from "@/lib/sort";
import { type FeeParts, namedHabit, tradesLink, whereOf, type Where } from "@/lib/source";
import { useKept } from "@/lib/use-kept";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * The open card's results, trade by trade or added up by coin, market, exchange, side or day.
 * A trade has two thin lines: its details, and the trader's own mood, plan and notes, changed in
 * place. The list scrolls in its own box, with the headings and the total always
 * in view, so a busy quarter does not stretch the page. Trades that are still open come first, with their result so far;
 * the total counts the finished ones only.
 */
interface TradeRow {
  id: number; at: string; closedAt: string | null; symbol: string; market: string; exchange: string; side: "long" | "short"; leverage: number;
  /** Prices in the display currency, size in coins. */
  entry: number; exit: number | null; size: number; lots?: number | null;
  /** Still open: the price now stands in for the exit, and the results are those so far, null without a price. `amount`: what it is worth at the entry. */
  open?: boolean; amount?: number;
  gross: number | null; fees: number; feeParts?: FeeParts | null; funding?: number | null; net: number | null; habit: HabitId | null; habits: string[];
  mood: string | null; planFollowed: boolean | null; liquidated?: boolean; note: string | null; tags: string[];
}

const rowOf = (r: OpenTrade, rate: number): TradeRow => ({
  ...r, open: true, at: r.openedAt, closedAt: null, leverage: r.leverage ?? 1, entry: r.entryPrice * rate, exit: r.price == null ? null : r.price * rate, size: r.quantity, amount: r.size,
  gross: r.result == null ? null : r.result + r.fees, net: r.result, habit: null, habits: [],
});

const GROUPS: GroupBy[] = ["trade", "coin", "market", "side", "day"];
const STORE = "tb_board_by";
/** Drawing thousands of rows at once would make the page slow. */
const STEP = 200;
/** The dashboard starts with the first few; the Trades page is where the whole list lives. The compact view fills its screen. */
const FEW = 8;

const HEAD = "sticky top-0 z-10 bg-card border-b border-border py-1.5 font-medium whitespace-nowrap";
const CELL = "border-b border-border/50 py-1 whitespace-nowrap";
const FOOT = "sticky bottom-0 z-10 bg-muted border-t border-border py-1.5 font-semibold whitespace-nowrap";

/** `dense` is the compact view: one line for each trade, beside the list of periods. `open`: the card's open trades, whose prices are in dollars, and `rate` what a dollar is today. */
export default function BoardResults({ tile, filter, open, rate, dense = false }: { tile: Tile; filter: BoardFilter; open: OpenTrade[]; rate: number; dense?: boolean }) {
  const tx = useBoardText();
  const dates = useTileDates();
  const [by, setBy] = useState<GroupBy>(() => {
    const saved = localStorage.getItem(STORE) as GroupBy | null;
    return saved && GROUPS.includes(saved) ? saved : "trade";
  });
  const pick = (g: GroupBy) => { setBy(g); if (g === "trade") localStorage.removeItem(STORE); else localStorage.setItem(STORE, g); };
  const name = (g: GroupBy) => (g === "trade" ? say("Trade") : tx(`g_${g}` as BoardKey));
  return (
    <section className="rounded-xl border border-border bg-card p-4 flex flex-col gap-2 min-w-0 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{say("Results")}: {tileName(tx, tile)} <span className="text-sm font-normal text-muted-foreground max-md:block">{dates(tile.from, tile.to)}{open.length > 0 && <> · {tx("stillOpen", { n: open.length })}</>}</span></h2>
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label={tx("showBy")}>
          {GROUPS.map(g => (
            <button key={g} role="tab" aria-selected={by === g} onClick={() => pick(g)}
              className={cn("rounded-full border px-2.5 py-0.5 text-xs", by === g ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted")}>
              {name(g)}
            </button>
          ))}
        </div>
      </div>
      {tile.totals.finished === 0 && !(by === "trade" && open.length) ? <p className="text-sm text-muted-foreground">{tx("noTrades")}</p>
        : by === "trade" ? <Trades tile={tile} filter={filter} still={open} rate={rate} dense={dense} /> : <Groups key={by} tile={tile} filter={filter} by={by} heading={name(by)} />}
    </section>
  );
}

const Box = ({ children }: { children: ReactNode }) => (
  // Never taller than most of the screen, however many trades there are.
  <div className="max-h-[75vh] min-h-0 overflow-auto rounded-lg max-md:max-h-none border border-border" tabIndex={0} role="region" aria-label={say("Results")}>
    <table ref={cards} className="cards w-full text-[13px] leading-5 border-separate border-spacing-0">{children}</table>
  </div>
);

/** A price or a size with at most six telling digits: 87,213.5 or 0.0000123457. */
const plainNumber = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: Math.abs(n) >= 1000 ? 7 : 6 });
const Under = ({ children }: { children: ReactNode }) => <div className="text-[11px] leading-4 text-muted-foreground">{children}</div>;

const TRADE_SORTS = ["at", "coin", "amount", "side", "entry", "gross", "fees", "net", "habit", "mood", "plan", "notes"] as const;
type SortKey = (typeof TRADE_SORTS)[number];
const GROUP_SORTS = ["name", "trades", "winRate", "gross", "fees", "net", "habits"] as const;
type GroupSort = (typeof GROUP_SORTS)[number];

/** The whole period, for its totals line. */
function useTotalTip(tile: Tile, filter: BoardFilter) {
  const tx = useBoardText(), dates = useTileDates();
  return hover(() => <TradesTip title={tileName(tx, tile)} sub={dates(tile.from, tile.to)} from={tile.from} to={tile.to} where={whereOf(filter)} />);
}

function Trades({ tile, filter, still, rate, dense }: { tile: Tile; filter: BoardFilter; still: OpenTrade[]; rate: number; dense: boolean }) {
  const [, go] = useLocation(), total = useTotalTip(tile, filter);
  const tx = useBoardText();
  const rv = useReviewText();
  const query = new URLSearchParams({ tile: tile.id, ...filter }).toString();
  // The total in the key reloads the list when the card's own numbers change.
  const { data, isLoading, isError, refetch } = useQuery<{ trades: TradeRow[] }>({
    queryKey: ["board-trades", query, tile.totals.finished, tile.totals.net],
    queryFn: () => getJson(`/api/board/trades?${query}`),
    staleTime: 30_000,
  });
  const [sort, setSort] = useSort<SortKey>("tb_board_sort", TRADE_SORTS, { key: "at", down: true });
  const [steps, setSteps] = useState(STEP), [open, setOpen] = useKept("tb_board_all", false, x => (typeof x === "boolean" ? x : null));
  useEffect(() => setSteps(STEP), [query]);
  const rows = useMemo(() => {
    const of: Record<SortKey, (r: TradeRow) => SortValue> = {
      at: r => Date.parse(r.at), coin: r => r.symbol, amount: r => r.amount ?? r.size * r.entry, side: r => tx(r.side), entry: r => r.entry, gross: r => r.gross, fees: r => r.fees, net: r => r.net,
      habit: r => namedHabit(r) && rv(namedHabit(r) as HabitId), mood: r => r.mood, plan: r => (r.planFollowed == null ? null : Number(r.planFollowed)), notes: r => r.tags[0] ?? r.note,
    };
    return [still.map(r => rowOf(r, rate)), data?.trades ?? []].flatMap(list => sorted(list, of[sort.key], sort.down));
  }, [data, still, rate, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  // The trader's own tags, most used first, are offered on every trade.
  const known = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of data?.trades ?? []) for (const x of r.tags) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }, [data]);
  if (isLoading) return <Skeleton className="h-64 rounded-lg" />;
  if (isError) return <div className="text-sm space-y-2"><p>{tx("failed")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button></div>;
  const folds = (!dense || window.innerWidth < 768) && rows.length > FEW + 2, shown = folds && !open ? FEW : steps, list = tradesLink({ name: "", measure: "net", from: tile.from, to: tile.to, where: whereOf(filter) });
  const by = (key: SortKey, label: string, names = false) => <SortButton id={key} label={label} sort={sort} onSort={setSort} names={names} />;
  // A phone's rows show the coin, the date and the result, so it sorts by these.
  const head = (key: SortKey, label: string, start = false, names = start) => <th className={cn(HEAD, "px-1.5", start ? "text-start" : "text-end", !["at", "coin", "net"].includes(key) && "max-md:hidden!")} aria-sort={ariaSort(sort, key)}>{by(key, label, names)}</th>;
  const t = tile.totals;
  return (
    <>
      <Box>
        <thead className="text-xs text-muted-foreground">
          <tr>
            {head("at", say("Opened"), true, false)}
            {head("coin", tx("g_coin"), true)}
            <th className={cn(HEAD, "px-1.5 text-start max-md:hidden!")} aria-sort={ariaSort(sort, "amount", "side")}>{by("amount", say("Amount"))} <span aria-hidden>·</span> {by("side", tx("g_side"), true)}</th>
            {!dense && head("entry", say("Entry / exit"))}
            {!dense && <>{head("gross", say("Gross P&L"))}{head("fees", tx("fees"))}</>}{head("net", tx("result"))}
            {head("habit", say("Habit"), true)}{head("mood", say("Mood"), true)}{head("plan", say("On plan?"), true, false)}{head("notes", say("Notes"), true)}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, shown).map(r => {
            const move = r.exit != null && r.entry ? ((r.exit - r.entry) / r.entry) * 100 * (r.side === "long" ? 1 : -1) : null;
            return (
              <tr key={r.id} className={cn("group hover:bg-muted/40", r.open && "bg-primary/5")} {...hover(() => <TradeTip t={{ ...r, exit: r.open ? null : r.exit, gross: r.gross ?? 0, net: r.net ?? 0 }} hint={say("Click to open the trade")} />)} {...press(() => go(`/trade/${r.id}`))}>
                <td className={cn(CELL, "px-1.5")}>
                  {when(r.at, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {!dense && <Under>{r.open ? say("open for {time}", { time: spanText((Date.now() - Date.parse(r.at)) / 60_000) }) : r.closedAt ? say("held {time}", { time: spanText((Date.parse(r.closedAt) - Date.parse(r.at)) / 60_000) }) : "-"}</Under>}
                </td>
                <td className={cn(CELL, "card-lead px-1.5")}>
                  <Link href={`/trade/${r.id}`} className="font-medium text-primary hover:underline"><CoinLogo symbol={r.symbol} size={16} className="me-1.5" /><Ltr>{r.symbol}</Ltr></Link>
                  {r.open && <span className="ms-1.5 rounded-full bg-primary/15 px-1.5 py-px text-[10px] font-semibold text-primary">{say("Open")}</span>}
                  {!dense && <Under>{marketName(tx, r.market)}</Under>}
                </td>
                <td className={cn(CELL, "px-1.5")}>
                  <AmountSide value={r.amount ?? r.size * r.entry} side={tx(r.side)} leverage={r.leverage} size={r.size} lots={r.lots} line={dense} />
                </td>
                {!dense && <><td className={cn(CELL, "px-1.5 text-end")}><Ltr>{plainNumber(r.entry)}</Ltr><Under>{r.open && r.exit != null && <>{say("Now")} </>}<Ltr>{r.exit == null ? "-" : plainNumber(r.exit)}</Ltr></Under></td>
                <td className={cn(CELL, "px-1.5 text-end")}><Money v={r.gross} /></td>
                <td className={cn(CELL, "px-1.5 text-end")}>{r.liquidated && <Liquidated className="me-1" />}<Fees fees={r.fees} parts={r.feeParts} funding={r.funding}><Money v={-r.fees} /></Fees></td></>}
                <td className={cn(CELL, "card-net px-1.5 text-end")}>{dense && r.liquidated && <Liquidated className="me-1" />}<Money v={r.net} className="font-semibold" />{!dense && move != null && <Under><span title={say("How far the price moved for or against you")}><Ltr className={move < 0 ? OUT : GAIN}>{withMinus(move, percent(Math.abs(move).toFixed(1)))}</Ltr></span></Under>}</td>
                <td className={cn(CELL, dense ? "px-1.5 max-w-24 truncate text-xs text-muted-foreground" : "px-1.5 max-w-28 md:min-w-[6.5rem] whitespace-normal text-[11px] leading-[14px] text-muted-foreground")}><span className={dense ? undefined : "line-clamp-3 max-md:line-clamp-none"}>{namedHabit(r) ? rv(namedHabit(r) as HabitId) : "-"}</span></td>
                <td className={cn(CELL, "px-1 min-w-[6rem]")}><TradeWords short part="mood" id={r.id} symbol={r.symbol} mood={r.mood} planFollowed={r.planFollowed} /></td>
                <td className={cn(CELL, "px-1 min-w-[4rem]")}><TradeWords short part="plan" id={r.id} symbol={r.symbol} mood={r.mood} planFollowed={r.planFollowed} /></td>
                <td className={cn(CELL, "px-1 max-w-32 whitespace-normal")}><TradeNotes id={r.id} symbol={r.symbol} tags={r.tags} note={r.note} suggestions={known} /></td>
                <TradeSub side={r.open ? `${say("Open")} · ${tx(r.side)}` : tx(r.side)} at={r.at} />
              </tr>
            );
          })}
          {rows.length > shown && shown !== FEW && (
            <tr><td colSpan={dense ? 8 : 11} className="py-2 text-center"><button type="button" onClick={() => setSteps(n => n + STEP)} className="text-primary hover:underline">{say("Show more trades: {n} left", { n: rows.length - shown })}</button></td></tr>
          )}
        </tbody>
        {t.finished > 0 && <tfoot>
          <tr>
            <td colSpan={dense ? 3 : 4} {...total} className={cn(FOOT, "px-1.5")}>{say("Total")} · {tx("tradesN", { n: t.finished })} · {say("Win rate")} <Ltr>{pct(t.winRate)}</Ltr></td>
            {!dense && <><td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="gross" name={say("Gross P&L")}><Money v={t.gross} /></Sourced></td>
            <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="fees" name={tx("fees")}><Money v={-t.fees} /></Sourced></td></>}
            <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="net" name={tx("result")}><Money v={t.net} /></Sourced></td>
            <td colSpan={4} className={cn(FOOT, "px-1.5")}>{tile.habitTrades > 0 ? <>{tx("habits_col")}: <Sourced m="habits" name={tx("habits_col")}><Money v={tile.habitsNet} /></Sourced> ({tx("tradesN", { n: tile.habitTrades })})</> : null}</td>
          </tr>
        </tfoot>}
      </Box>
      {folds && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold text-primary">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="hover:underline">{open ? say("Show fewer") : say("Show all {n}", { n: rows.length.toLocaleString("en-US") })}</button>
          {list && <Link href={list} data-own-tip="" className="inline-flex items-center gap-1 hover:underline">{say("Open them in Trades")}<ArrowRight aria-hidden className="h-3.5 w-3.5 rtl:rotate-180" /></Link>}
        </div>
      )}
    </>
  );
}

function Groups({ tile, filter, by, heading }: { tile: Tile; filter: BoardFilter; by: Exclude<GroupBy, "trade">; heading: string }) {
  const tx = useBoardText();
  const label = (key: string): ReactNode => {
    if (by === "market") return marketName(tx, key);
    if (by === "side") return key === "long" ? tx("long") : tx("short");
    return when(key + "T12:00:00", { weekday: "short", day: "numeric", month: "short" });
  };
  const rows: (GroupRow & { market?: string })[] = by === "coin"
    ? tile.coins.map(c => ({ key: c.symbol, market: c.market, trades: c.trades, winRate: c.winRate, gross: c.gross, fees: c.fees, net: c.net, habitNet: c.habitNet, habitTrades: c.habitTrades }))
    : tile.groups?.[by] ?? [];
  const first = by === "day" ? { key: "name" as const, down: true } : { key: "net" as const, down: true };
  const [sort, setSort] = useSort<GroupSort>(`tb_board_sort_${by}`, GROUP_SORTS, first);
  const nameOf = (c: (typeof rows)[number]): string => (by === "side" ? tx(c.key as "long" | "short") : by === "market" ? marketName(tx, c.key) : c.key);
  const of_: Record<GroupSort, (c: (typeof rows)[number]) => SortValue> = { name: nameOf, trades: c => c.trades, winRate: c => c.winRate, gross: c => c.gross, fees: c => c.fees, net: c => c.net, habits: c => (c.habitTrades ? c.habitNet : null) };
  const head = (key: GroupSort, label: string) => <th key={key} className={cn(HEAD, "px-1.5", key === "name" ? "text-start" : "text-end")} aria-sort={ariaSort(sort, key)}><SortButton id={key} label={label} sort={sort} onSort={setSort} names={key === "name" && by !== "day"} /></th>;
  const t = tile.totals, total = useTotalTip(tile, filter);
  /** The trades one row counts. */
  const of = (c: (typeof rows)[number]): { from?: string; to?: string; where?: Where } => (by === "day" ? { from: c.key, to: c.key } : { where: by === "coin" ? { symbol: c.key, market: c.market } : { [by]: c.key } });
  return (
    <Box>
      <thead className="text-xs text-muted-foreground">
        <tr>
          {head("name", heading)}{head("trades", tx("trades"))}{head("winRate", tx("winRate"))}{head("gross", say("Gross P&L"))}{head("fees", tx("fees"))}{head("net", tx("result"))}{head("habits", tx("habits_col"))}
        </tr>
      </thead>
      <tbody>
        {sorted(rows, of_[sort.key], sort.down).map(c => (
          <tr key={c.key + (c.market ?? "")} className="hover:bg-muted/40" {...hover(() => { const o = of(c); return (
            <TradesTip title={by === "coin" ? <span className="flex items-center gap-1.5"><CoinLogo symbol={c.key} size={16} /><bdi>{c.key}</bdi></span> : label(c.key)} from={o.from ?? tile.from} to={o.to ?? tile.to} where={{ ...whereOf(filter), ...o.where }} skip={by === "side" ? ["side"] : undefined} />); })}>
            <td className={cn(CELL, "px-1.5 font-medium")}>
              {by === "coin" ? (
                <Link href={coinPage(coinOf(c.key), tile.from, tile.to)} className="text-primary hover:underline">
                  <CoinLogo symbol={c.key} size={16} className="me-1.5" /><Ltr>{c.key}</Ltr>
                </Link>
              ) : by === "day" ? <Link href={`/day/${c.key}`} className="text-primary hover:underline">{label(c.key)}</Link> : label(c.key)}
              {c.market && <span className="ms-1.5 text-xs font-normal text-muted-foreground">{marketName(tx, c.market)}</span>}
            </td>
            <td className={cn(CELL, "px-1.5 text-end")}><Sourced {...of(c)} m="trades" name={tx("trades")}><Ltr>{c.trades}</Ltr></Sourced></td>
            <td className={cn(CELL, "px-1.5 text-end")}><Sourced {...of(c)} m="winRate" name={tx("winRate")}><Ltr>{pct(c.winRate)}</Ltr></Sourced></td>
            <td className={cn(CELL, "px-1.5 text-end")}><Sourced {...of(c)} m="gross" name={say("Gross P&L")}><Money v={c.gross} /></Sourced></td>
            <td className={cn(CELL, "px-1.5 text-end")}><Sourced {...of(c)} m="fees" name={tx("fees")}><Money v={-c.fees} /></Sourced></td>
            <td className={cn(CELL, "card-net px-1.5 text-end font-semibold")}><Sourced {...of(c)} m="net" name={tx("result")}><Money v={c.net} /></Sourced></td>
            <td className={cn(CELL, "px-1.5 text-end")}>{c.habitTrades ? <Sourced {...of(c)} m="habits" name={tx("habits_col")}><Money v={c.habitNet} /></Sourced> : <span className="text-muted-foreground">-</span>}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td {...total} className={cn(FOOT, "px-1.5")}>{say("Total")}</td>
          <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="trades" name={tx("trades")}><Ltr>{t.finished}</Ltr></Sourced></td>
          <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="winRate" name={tx("winRate")}><Ltr>{pct(t.winRate)}</Ltr></Sourced></td>
          <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="gross" name={say("Gross P&L")}><Money v={t.gross} /></Sourced></td>
          <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="fees" name={tx("fees")}><Money v={-t.fees} /></Sourced></td>
          <td className={cn(FOOT, "px-1.5 text-end")}><Sourced m="net" name={tx("result")}><Money v={t.net} /></Sourced></td>
          <td className={cn(FOOT, "px-1.5 text-end")}>{tile.habitTrades ? <Sourced m="habits" name={tx("habits_col")}><Money v={tile.habitsNet} /></Sourced> : "-"}</td>
        </tr>
      </tfoot>
    </Box>
  );
}

function marketName(tx: (k: BoardKey) => string, market: string) {
  const m = market.toLowerCase();
  return m === "spot" || m === "futures" || m === "options" ? tx(m) : m === "margin" ? say("Margin") : market;
}
