import { Fill } from "@/components/Fill";
import { CoinLogo } from "@/components/CoinLogo";
import { hover } from "@/components/FollowTip";
import { Figure } from "@/components/Panel";
import { ProfitLossHead } from "@/components/ProfitLoss";
import { Sourced } from "@/components/Sourced";
import { TradesTip } from "@/components/Tips";
import { coinPage, perCoin } from "@/lib/coins";
import type { FeeParts, MeasureKey, Where } from "@/lib/source";
import { say, percent } from "@/lib/say";
import { StillNeeded, useEarly } from "@/components/HabitCheck";
import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Download } from "lucide-react";
import PnlReport from "@/components/PnlReport";
import { tinted, LEAST } from "@/lib/currency";
import { Link } from "wouter";
import { LatestTrades } from "@/components/LatestTrades";
import { around } from "@/lib/dates";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getJson } from "@/lib/get-json";
import { usePnlTemplate, usePnlText, type PnlKey } from "@/lib/pnl-text";
import { useReviewText } from "@/lib/review-text";
import SpanPicker, { useNewestInView } from "@/components/SpanPicker";
import { periodHead, spanDates, spanQuery, useSpan, type SpanInfo } from "@/lib/span";
import { oneOf, someOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * Profit & Loss, as a statement: "Where did my money come from, and where did it go?" A profit-and-loss
 * statement with one column per week, month, quarter or year: winning trades, losing trades and fees, each of which
 * opens into its coins (spot and futures of a coin together), and the result, which does too. The same result split by habit is a view of its own, shown
 * only when it is chosen (`?view=behaviour` opens it).
 * Numbers come from GET /api/pnl-breakdown (api-python/traderboard/statement.py).
 * Charts (components/PnlReport.tsx), the full table, and a file to download.
 * What is open and closed is kept on this device, so it comes back the way it was left.
 */

type HabitId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "late_night" | "busy_days" | "chasing" | "lottery" | "liquidated";
/** What one symbol, or one coin, adds to a column: `won` and `lost` before fees. */
interface CoinLine { symbol: string; trades: number; won: number; lost: number; fees: number }
export interface Column {
  month: string; from: string; to: string; partial: boolean; cut?: boolean;
  finished: number; open: number; wins: number; winRate: number | null;
  winTrades: number; winGross: number; lossTrades: number; lossGross: number;
  coins: CoinLine[]; feesTotal: number; feeParts: Required<FeeParts>; net: number;
  habits: { id: HabitId; trades: number; net: number }[];
  habitsNet: number; habitTrades: number;
  other: { trades: number; net: number };
  tradingDays: number;
}
export interface Breakdown extends SpanInfo { today: string; months: Column[]; total: Column; hasTrades: boolean }

const money = (n: number, _sign = true) =>
  tinted(n);
const tone = (n: number | null | undefined) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");
const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const Money = ({ v, className }: { v: number; className?: string }) => <Ltr className={cn(tone(v), className)}>{money(v)}</Ltr>;
const Dash = () => <span className="text-muted-foreground">-</span>;
/** So many coins stand under a line, the biggest amounts first, before the others share one. */
const FIRST = 5;
const inCoins = (lines: CoinLine[]) => new Map(perCoin(lines, (symbol): CoinLine => ({ symbol, trades: 0, won: 0, lost: 0, fees: 0 }), (all, l) => { all.trades += l.trades; all.won += l.won; all.lost += l.lost; all.fees += l.fees; }).map(c => [c.symbol, c]));

const Sentence = ({ k, parts }: { k: PnlKey; parts: Record<string, ReactNode> }) => <Fill text={usePnlTemplate()(k)} parts={parts} />;

interface Row {
  key: string;
  label: string;
  /** How the label looks, when that is more than its words. */
  look?: ReactNode;
  /** Its name in the panel a click opens. */
  name?: string;
  cell: (c: Column) => ReactNode;
  /** The row's amount of money, or null for an empty period. Rows with one can be heat coloured. */
  amount?: (c: Column) => number | null;
  strong?: boolean;
  /** A row that is not money, as a plain number for the downloaded file. */
  value?: (c: Column) => number | null;
  /** What the number counts, for the panel a click opens. */
  src?: { m: MeasureKey; where?: Where; from?: string };
  /** Indented under the row above. */
  sub?: boolean;
  /** The row this one is a part of; it shows when that row is open. */
  of?: string;
  /** Indented once more. */
  deep?: boolean;
}

const HEAT_STORE = "tb_pnl_heat";
/** Rows whose number is one of lib/source.ts as it is. */
const SRC: Record<string, { m: MeasureKey; where?: Where; from?: string }> = {
  win: { m: "won" }, loss: { m: "lost" }, gross: { m: "gross" }, fees: { m: "fees" }, net: { m: "net" }, net2: { m: "net" }, habits: { m: "habits" }, finished: { m: "trades" },
  winrate: { m: "winRate" }, days: { m: "days" }, avg: { m: "avg" }, avgWin: { m: "avgWin" }, avgLoss: { m: "avgLoss" }, avgFee: { m: "avgFee" }, factor: { m: "factor" }, feeShare: { m: "feeShare" },
};

type View = "statement" | "behaviour";
const toggled = (list: string[], k: string) => (list.includes(k) ? list.filter(x => x !== k) : [...list, k]);

export default function PnlBreakdown() {
  const [heat, setHeat] = useState(() => localStorage.getItem(HEAT_STORE) !== "off");
  const flipHeat = () => { const on = !heat; setHeat(on); if (on) localStorage.removeItem(HEAT_STORE); else localStorage.setItem(HEAT_STORE, "off"); };
  const [shutList, setShut] = useKept<string[]>("tb_pnl_shut", [], someOf), shut = new Set(shutList);
  const [keptView, setKeptView] = useKept<View>("tb_pnl_view", "statement", oneOf(["statement", "behaviour"]));
  const [asked, setAsked] = useState(() => (new URLSearchParams(window.location.search).get("view") === "behaviour" ? "behaviour" as const : null));
  const view = asked ?? keptView, setView = (v: View) => { setAsked(null); setKeptView(v); };
  /** The rows that show their coins ("win"), and all of them ("win-all"). */
  const [openList, setOpen] = useKept<string[]>("tb_pnl_rows", [], someOf), open = new Set(openList);
  const behaviour = view === "behaviour";
  const tx = usePnlText();
  const rv = useReviewText();
  const time = useSpan("pnl"), span = time.span;
  const query = spanQuery(span);
  const early = !!useEarly();
  const { data, isLoading, isError, refetch } = useQuery<Breakdown>({
    queryKey: ["pnl-breakdown", query],
    queryFn: () => getJson(`/api/pnl-breakdown?${query}`),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const table = useNewestInView(data);

  const coins = useMemo(() => new Map([...(data?.months ?? []), ...(data ? [data.total] : [])].map(c => [c.month, inCoins(c.coins)])), [data]);

  const views = (
    <div className="seg text-sm" role="group" aria-label={say("What the statement shows")}>
      {([["statement", say("Gains and costs")], ["behaviour", say("By behavior")]] as const).map(([k, label]) => (
        <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={cn("rounded-md px-3 py-1", view === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{label}</button>
      ))}
    </div>
  );
  const header = (
    <ProfitLossHead question={tx("question")}>
      <div className="flex flex-wrap items-center gap-3">
      {views}
      <button type="button" role="switch" aria-checked={heat} onClick={flipHeat} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <span aria-hidden className={cn("flex h-5 w-9 items-center rounded-full p-0.5 transition-colors", heat ? "bg-primary justify-end" : "bg-muted-foreground/40 justify-start")}><span className="h-4 w-4 rounded-full bg-white shadow" /></span>
        {say("Heat colors")}
      </button>
      <SpanPicker value={time} info={data} />
      </div>
    </ProfitLossHead>
  );

  if (isLoading) {
    return <div className="space-y-6">{header}<Skeleton className="h-24 rounded-xl" /><Skeleton className="h-[480px] rounded-xl" /></div>;
  }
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
  if (!data.hasTrades || data.total.finished === 0) {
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

  const { months, total } = data;
  const columns = [...months, total];
  const empty = (c: Column) => c.finished === 0;
  const moneyRow = (amount: (c: Column) => number | null): Pick<Row, "amount" | "cell"> => ({
    amount, cell: c => { const v = amount(c); return v == null ? <Dash /> : <Money v={v} />; },
  });
  const whole = (pick: (c: Column) => number) => moneyRow(c => (empty(c) ? null : pick(c)));
  const per = (pick: (c: Column) => number, n: (c: Column) => number) => moneyRow(c => (n(c) ? pick(c) / n(c) : null));
  let sum = 0;
  const running = new Map(months.map(c => [c.month, sum += c.net]));
  const factor = (c: Column) => (c.lossGross ? c.winGross / -c.lossGross : null);
  const countCell = (pick: (c: Column) => number) => (c: Column) => (empty(c) && pick(c) === 0 ? <Dash /> : <Ltr>{pick(c)}</Ltr>);

  // Habit lines that appear in any month, in the order of the total column.
  const habitIds = total.habits.filter(h => h.trades > 0).map(h => h.id);
  const worst = total.habits.filter(h => h.trades > 0 && h.net < 0).sort((a, b) => a.net - b.net)[0];

  /** A line for each coin under `of`, the biggest amounts first. With only one coin it would repeat the row above. */
  const byCoin = (every: boolean) => (of: string, name: string, m: MeasureKey, pick: (c: CoinLine) => number): Row[] => {
    const mine = [...coins.get("total")!.values()].filter(c => Math.abs(pick(c)) >= LEAST).sort((a, b) => Math.abs(pick(b)) - Math.abs(pick(a)));
    if (mine.length < 2) return [];
    const all = `${of}-all`, long = mine.length > FIRST + 1, shown = every || !long || open.has(all) ? mine : mine.slice(0, FIRST), rest = mine.slice(shown.length);
    const amount = (c: Column, list: CoinLine[]) => { const here = list.flatMap(x => coins.get(c.month)!.get(x.symbol) ?? []); return here.some(x => pick(x)) ? here.reduce((a, x) => a + pick(x), 0) : null; };
    const flipAll = (text: string) => <button type="button" onClick={() => setOpen(l => toggled(l, all))} className="text-start text-primary hover:underline">{text}</button>;
    return [
      ...shown.map((x): Row => ({
        key: `${of}-${x.symbol}`, of, label: x.symbol, name: `${x.symbol} · ${name}`, sub: true, src: { m, where: { coin: x.symbol } }, ...moneyRow(c => amount(c, [x])),
        look: <Link href={coinPage(x.symbol, data.from, data.to)} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"><CoinLogo symbol={x.symbol} size={16} /><bdi dir="ltr">{x.symbol}</bdi></Link>,
      })),
      ...(rest.length ? [{ key: `${of}-rest`, of, label: say("{n} other coins", { n: rest.length }), look: flipAll(say("{n} other coins", { n: rest.length })), sub: true, ...moneyRow(c => amount(c, rest)) } as Row]
        : long && !every ? [{ key: `${of}-few`, of, label: "", look: flipAll(say("Show fewer coins")), sub: true, cell: () => null } as Row] : []),
    ];
  };
  /** What the fees were for. Without a single trade that says so, the coins are all there is to open. */
  type Kind = keyof FeeParts;
  const split = (["taker", "maker", "rebate", "other", "liquidation"] as const).some(k => Math.abs(total.feeParts[k]) >= LEAST);
  const feeRowsOf = (kinds: [Kind, MeasureKey, string][]): Row[] => (!split ? [] : kinds.filter(([k]) => Math.abs(total.feeParts[k]) >= LEAST)
    .map(([k, m, label]): Row => ({ key: m, of: "fees", label, name: `${say("Fees")} · ${label}`, sub: true, src: { m }, ...moneyRow(c => (Math.abs(c.feeParts[k]) >= LEAST ? -c.feeParts[k] : null)) })));
  const feeRows = feeRowsOf([["taker", "feeTaker", say("Taker fees")], ["maker", "feeMaker", say("Maker fees")], ["rebate", "feeRebate", say("Maker rebates")], ["other", "feeOther", say("Other trading fees")],
      ["liquidation", "feeLiquidation", say("Liquidation clearance fees")], ["unknown", "feeUnknown", say("Not split")]]);
  const byCoinToo = (rows: Row[]): Row[] => (!rows.length ? [] : split ? [{ key: "feesCoins", of: "fees", label: say("By coin"), sub: true, cell: () => null }, ...rows.map(r => ({ ...r, deep: true }))] : rows.map(r => ({ ...r, of: "fees" })));
  const sectionsOf = (parts: ReturnType<typeof byCoin>): { id: string; title: string; rows: Row[] }[] => (behaviour ? [
    {
      id: "habits", title: tx("secHabits"),
      rows: [
        ...habitIds.map((id): Row => ({
          key: "habit-" + id, label: rv(id), sub: true, src: { m: "net", where: { habit: id } },
          ...moneyRow(c => { const h = c.habits.find(x => x.id === id)!; return h.trades ? h.net : null; }),
        })),
        { key: "habits", label: tx("habitsTotal"), ...moneyRow(c => (c.habitTrades ? c.habitsNet : null)) },
        { key: "other", label: tx("otherRow"), src: { m: "net", where: { habit: "none" } }, ...moneyRow(c => (c.other.trades ? c.other.net : null)) },
        { key: "net2", label: tx("netRow"), ...whole(c => c.net), strong: true },
      ],
    },
  ] : [
    {
      id: "money", title: tx("secMoney"),
      rows: [
        { key: "win", label: tx("winRow"), ...whole(c => c.winGross) },
        ...parts("win", say("Gross profit"), "won", c => c.won),
        { key: "loss", label: tx("lossRow"), ...whole(c => c.lossGross) },
        ...parts("loss", say("Gross loss"), "lost", c => c.lost),
        { key: "gross", label: tx("grossRow"), ...whole(c => c.winGross + c.lossGross), strong: true },
        { key: "fees", label: tx("feesTotal"), ...whole(c => -c.feesTotal) },
        ...feeRows,
        ...byCoinToo(parts("feesCoins", say("Fees"), "fees", c => -c.fees)),
        { key: "net", label: tx("netRow"), ...whole(c => c.net), strong: true },
        ...parts("net", say("Net P&L"), "net", c => c.won + c.lost - c.fees),
        { key: "running", label: say("Net P&L, running total"), src: { m: "net", from: data.from }, cell: c => <Money v={running.get(c.month) ?? total.net} />, value: c => running.get(c.month) ?? total.net },
      ],
    },
    {
      id: "trading", title: tx("secTrading"),
      rows: [
        { key: "finished", label: tx("finishedRow"), cell: countCell(c => c.finished), value: c => c.finished },
        { key: "winrate", label: tx("winRateRow"), cell: c => (c.winRate == null ? <Dash /> : <Ltr>{percent(Math.round(c.winRate * 100))}</Ltr>), value: c => c.winRate },
        { key: "days", label: tx("daysRow"), cell: countCell(c => c.tradingDays), value: c => c.tradingDays },
        { key: "open", label: tx("openRow"), cell: c => (c.month === "total" ? <Dash /> : c.open ? <Link href={`/trades?from=${c.from}&to=${c.to}&result=open`} title={say("Click to see these trades")} className="src"><Ltr>{c.open}</Ltr></Link> : countCell(x => x.open)(c)), value: c => c.open },
      ],
    },
    {
      id: "each", title: say("Per trade"),
      rows: [
        { key: "avg", label: say("Average trade"), ...per(c => c.net, c => c.finished), strong: true },
        { key: "avgWin", label: say("Average win, before fees"), ...per(c => c.winGross, c => c.winTrades) },
        { key: "avgLoss", label: say("Average loss, before fees"), ...per(c => c.lossGross, c => c.lossTrades) },
        { key: "avgFee", label: say("Average fee"), ...per(c => -c.feesTotal, c => c.finished) },
        { key: "factor", label: say("Profit factor"), cell: c => { const f = factor(c); return f == null ? <Dash /> : <Ltr>{f.toFixed(2)}</Ltr>; }, value: factor },
        { key: "feeShare", label: say("Fees out of gross profit"), cell: c => (c.winGross > 0 ? <Ltr>{percent(Math.round((c.feesTotal / c.winGross) * 100))}</Ltr> : <Dash />), value: c => (c.winGross > 0 ? c.feesTotal / c.winGross : null) },
      ],
    },
  ]);
  const sections = sectionsOf(byCoin(false));

  /** Each row is coloured against its own largest month, so small fees show their pattern as well as big losses do. */
  const heatOf = (r: Row) => {
    if (!heat || !r.amount) return () => undefined;
    const top = Math.max(...months.map(c => Math.abs(r.amount!(c) ?? 0)));
    return (c: Column): { className: string; style: CSSProperties; text: string } | undefined => {
      const v = c.month === "total" ? null : r.amount!(c);
      if (v == null || Math.abs(v) < LEAST) return undefined;
      return { className: v > 0 ? "heat-up" : "heat-down", style: { "--heat": Math.abs(v) / top } as CSSProperties, text: money(v) };
    };
  };
  /** The table as a file for a spreadsheet, with plain numbers in the currency on screen. */
  const download = () => {
    const text = (s: string) => `"${s.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const number = (v: number | null) => (v == null ? "" : String(Number(v.toFixed(8))));
    const lines = [
      ["", ...columns.map(c => (c.month === "total" ? tx("total") : `${c.from} – ${c.to}`))].map(text).join(","),
      ...sectionsOf(byCoin(true)).flatMap(s => [text(s.title), ...s.rows.map(r => [text(r.label), ...columns.map(c => number(r.amount ? r.amount(c) : r.value?.(c) ?? null))].join(","))]),
    ];
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `pnl-${behaviour ? "by-behaviour" : "statement"}-${data.from}-${data.to}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  /** A number of the statement that opens its trades. An empty one is no number. */
  const sourced = (r: Row, c: Column, shown: ReactNode) => {
    const v = r.amount ? r.amount(c) : r.value?.(c), src = r.src ?? SRC[r.key];
    return src && v != null && c.finished ? <Sourced m={src.m} where={src.where} name={r.name ?? r.label} from={src.from ?? c.from} to={c.to}>{shown}</Sourced> : shown;
  };
  /** A row shows when every row it is a part of is open. */
  const shows = (rows: Row[], r: Row): boolean => !r.of || (open.has(r.of) && shows(rows, rows.find(x => x.key === r.of)!));
  const inside = [...new Set(sections.flatMap(s => s.rows.flatMap(r => r.of ?? [])))], anyOpen = inside.some(k => open.has(k));
  const flipRows = () => { setOpen(anyOpen ? [] : inside); if (!anyOpen) setShut([]); };
  const stickyCell = "sticky start-0 z-10 bg-card";
  // A closed section keeps only its total lines.
  const flip = (id: string) => setShut(l => toggled(l, id));

  const habitCost = (
    <p {...(total.habitTrades ? hover(() => <TradesTip title={say("Trades with a habit")} from={data.from} to={data.to} where={{ habit: "any" }} skip={["coin", "time"]} />) : {})} className={cn("rounded-lg px-3 py-2 text-sm", total.habitTrades && total.habitsNet < 0 && !early ? "bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200" : "bg-muted")}>
      {total.habitTrades === 0 ? tx("habitNone")
        : early ? say("A habit showed in some of these trades. It is too early to say whether it is really your habit or just chance.")
        : total.habitsNet < 0 && worst ? (
          <Sentence k="habitCost" parts={{
            v: <Ltr className="font-semibold">{money(-total.habitsNet, false)}</Ltr>,
            n: <Ltr>{total.habitTrades}</Ltr>,
            habit: <span className="font-semibold">{rv(worst.id)}</span>,
            hv: <Money v={worst.net} className="font-semibold" />,
          }} />
        ) : (
          <Sentence k="habitGain" parts={{ v: <Money v={total.habitsNet} className="font-semibold" />, n: <Ltr>{total.habitTrades}</Ltr> }} />
        )}
    </p>
  );

  return (
    <div className="space-y-6">
      {header}

      <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3", !behaviour && "xl:grid-cols-6")}>
        {[
          { m: "net" as const, label: say("Net P&L"), term: "netPnl" as const, v: <Money v={total.net} />, sub: spanDates(data.from, data.to) },
          { m: "gross" as const, label: say("Gross P&L"), term: "grossPnl" as const, v: <Money v={total.winGross + total.lossGross} />, sub: say("Before costs") },
          { m: "fees" as const, label: say("Total fees"), term: "fees" as const, v: <Ltr className="text-red-600 dark:text-red-400">{money(-total.feesTotal)}</Ltr>,
            sub: total.winGross > 0 ? say("{pct}% of gross profit", { pct: Math.round((total.feesTotal / total.winGross) * 100) }) : "" },
          { m: "avg" as const, label: say("Average trade"), term: "expectancy" as const, v: total.finished ? <Money v={total.net / total.finished} /> : <Dash />, sub: say("Trades: {n}", { n: total.finished }) },
          { m: "habits" as const, label: early ? say("Trades with a habit") : say("Behavioral cost"), term: "behaviouralCost" as const, v: total.habitTrades ? <Money v={total.habitsNet} /> : <Dash />, sub: say("Trades: {n}", { n: total.habitTrades }) + (early ? ` · ${say("Too early to tell")}` : "") },
          { m: "winRate" as const, label: say("Win rate"), term: "winRate" as const, v: total.winRate == null ? <Dash /> : <Ltr>{percent(Math.round(total.winRate * 100))}</Ltr>, sub: say("{a} of {b}", { a: total.wins, b: total.finished }) },
          { m: "factor" as const, label: say("Profit factor"), term: "profitFactor" as const, v: total.lossGross ? <Ltr>{(total.winGross / Math.abs(total.lossGross)).toFixed(2)}</Ltr> : <Dash />, sub: say("Gross profit ÷ gross loss") },
        ].filter(k => (behaviour ? ["net", "habits", "winRate"] : ["net", "gross", "fees", "avg", "winRate", "factor"]).includes(k.m)).map(k => (
          <Figure key={k.label} label={k.label} term={k.term} value={total.finished ? <Sourced m={k.m} name={k.label} from={data.from} to={data.to}>{k.v}</Sourced> : k.v} sub={k.sub} />
        ))}
      </div>

      {behaviour && habitCost}

      <PnlReport data={data} query={query} behaviour={behaviour} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{behaviour ? say("The same result, by behavior") : say("The full statement")}</h2><span className="flex flex-wrap items-center gap-2">{inside.length > 0 && <Button size="sm" variant="outline" onClick={flipRows} className="gap-1.5">{anyOpen ? <ChevronsDownUp className="h-4 w-4" /> : <ChevronsUpDown className="h-4 w-4" />}{anyOpen ? say("Close all rows") : say("Open all rows")}</Button>}<Button size="sm" variant="outline" onClick={download} className="gap-1.5"><Download className="h-4 w-4" />{say("Download for a spreadsheet")}</Button></span>
      </div>
      <div ref={table} className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm border-separate border-spacing-0">
          <thead>
            <tr>
              <th className={cn(stickyCell, "min-w-[11rem] sm:min-w-[15rem] border-b border-border")} />
              {columns.map(c => {
                const isTotal = c.month === "total";
                const h = isTotal ? null : periodHead(data.by, c);
                return (
                  <th key={c.month} className={cn("px-3 py-2 text-end font-medium whitespace-nowrap border-b border-border align-bottom", isTotal && "sticky end-0 z-10 bg-muted border-s")}>
                    {isTotal ? tx("total") : (
                      <Link href={`/review?from=${c.from}&to=${c.to}`} title={tx("openReview")} className="hover:underline hover:text-primary">
                        <div>{h!.top}</div>
                        <div className="text-[11px] text-muted-foreground font-normal">{h!.sub || "\u00a0"}</div>
                      </Link>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sections.map(s => (
              <Fragment key={s.id}>
                <tr>
                  <td colSpan={columns.length + 1} className="pt-4 pb-1 px-3">
                    <button onClick={() => flip(s.id)} aria-expanded={!shut.has(s.id)}
                      className="inline-flex items-center gap-1 sticky start-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground">
                      <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", shut.has(s.id) && "-rotate-90 rtl:rotate-90")} />{s.title}
                    </button>
                  </td>
                </tr>
                {s.rows.filter(r => (shut.has(s.id) ? r.strong : shows(s.rows, r))).map(r => { const hot = heatOf(r); return (
                  <tr key={r.key} className={cn(r.strong && "font-semibold")}>
                    <td className={cn(stickyCell, "py-1.5 pe-3 border-t border-border/60", r.deep ? "ps-10 text-muted-foreground" : r.sub ? "ps-6 text-muted-foreground" : "ps-3", r.strong && "bg-muted")}>
                      {s.rows.some(x => x.of === r.key) ? (
                        <button type="button" aria-expanded={open.has(r.key)} onClick={() => setOpen(o => toggled(o, r.key))} className="inline-flex items-center gap-1 text-start hover:text-primary">
                          {r.look ?? r.label}<ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", !open.has(r.key) && "-rotate-90 rtl:rotate-90")} />
                        </button>
                      ) : r.look ?? r.label}
                    </td>
                    {columns.map(c => {
                      const h = hot(c);
                      return (
                        <td key={c.month} style={h?.style} className={cn("px-3 py-1.5 text-end whitespace-nowrap border-t border-border/60",
                          h ? h.className : cn(c.month === "total" && "sticky end-0 z-10 bg-muted border-s border-border", r.strong && "bg-muted"))}>
                          {sourced(r, c, h ? <Ltr>{h.text}</Ltr> : r.cell(c))}
                        </td>
                      );
                    })}
                  </tr>
                ); })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="text-xs text-muted-foreground space-y-1.5">
        {heat && <p>{say("Heat colors: green is money made, red is money lost or paid. The stronger the color, the bigger the amount against the other periods in the same row.")}</p>}
        {behaviour ? <><p>{tx("noteHabits")}</p><Link href="/behavior?look=habits" className="text-sm text-primary hover:underline">{tx("howFound")}</Link></> : <p>{tx("noteBefore")}</p>}
      </div>
    </div>
  );
}
