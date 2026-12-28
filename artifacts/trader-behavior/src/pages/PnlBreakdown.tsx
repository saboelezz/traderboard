import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { CoinLogo } from "@/components/CoinLogo";
import { expenseRows } from "@/components/ExpenseRows";
import { hover } from "@/components/FollowTip";
import { useEarly } from "@/components/HabitCheck";
import { LatestTrades } from "@/components/LatestTrades";
import { Sourced } from "@/components/Sourced";
import SpanPicker from "@/components/SpanPicker";
import { StatementOptions, StatementsHead } from "@/components/Statements";
import StatementTable, { Dash, FIRST, Ltr, leaveOut, money, opens, plainText, saveStatement, toggled, tone, type Row as TableRow } from "@/components/StatementTable";
import { TradeByIdTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { coinPage, perCoin } from "@/lib/coins";
import { LEAST } from "@/lib/currency";
import { around, localDay } from "@/lib/dates";
import { useDimNames } from "@/lib/dim-names";
import { getJson } from "@/lib/get-json";
import { DETAIL_DIMS, detailOf, groupsOf, type Detail, type DetailDim, type Tally } from "@/lib/pnl-details";
import { usePnlText } from "@/lib/pnl-text";
import type { Unit } from "@/lib/report";
import { useStatementOptions } from "@/lib/results-options";
import { useReviewText } from "@/lib/review-text";
import { say, when } from "@/lib/say";
import { MEASURES, behind, partOf, type FeeParts, type MeasureKey, type Where } from "@/lib/source";
import { spanQuery, useSpan, type SpanInfo } from "@/lib/span";
import { useExpenses } from "@/lib/use-expenses";
import { isPhone } from "@/lib/cards";
import { someOf, useKept } from "@/lib/use-kept";
import { useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/**
 * Profit & Loss, as a statement: "Where did my money come from, and where did it go?" A profit-and-loss
 * statement with one column per week, month, quarter or year: winning trades, losing trades and fees, each of which
 * opens into its coins (spot and futures of a coin together), markets, sides, times held and exchanges, and the result, which does
 * too, and opens into the habits it was made with.
 * Numbers come from GET /api/pnl-breakdown (api-python/traderboard/statement.py); what only single trades can tell comes from
 * the trades (lib/pnl-details.ts).
 * The trades and the trading days come first, then profit and loss up to the cumulative result. What a line is made of, its number
 * of trades and its average open right under it, smaller than the line itself. Every line, and every part of one, opens down to its
 * single trades, the biggest first. All of it is in the one table (components/StatementTable.tsx). How the balance moved is a statement of
 * its own (pages/CashFlow.tsx). What the customer pays to run their trading is taken off at the end (components/ExpenseRows.tsx). What is open and closed is kept on this device, so it comes back the way it was left.
 */

type HabitId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "late_night" | "busy_days" | "chasing" | "lottery" | "liquidated";
/** What one symbol, or one coin, adds to a column: `won` and `lost` before fees. */
interface CoinLine { symbol: string; trades: number; won: number; lost: number; fees: number }
interface Column {
  month: string; from: string; to: string; partial: boolean; cut?: boolean;
  finished: number; open: number; wins: number; winRate: number | null;
  winTrades: number; winGross: number; lossTrades: number; lossGross: number;
  coins: CoinLine[]; feesTotal: number; feeParts: Required<FeeParts>; net: number;
  habits: { id: HabitId; trades: number; net: number }[];
  habitsNet: number; habitTrades: number;
  other: { trades: number; net: number };
  tradingDays: number;
  /** What all finished trades were worth when they were opened. */
  volume: number;
}
interface Breakdown extends SpanInfo { today: string; months: Column[]; total: Column; hasTrades: boolean }

const Money = ({ v, className }: { v: number; className?: string }) => <Ltr className={cn(tone(v), className)}>{money(v)}</Ltr>;
const inCoins = (lines: CoinLine[]) => new Map(perCoin(lines, (symbol): CoinLine => ({ symbol, trades: 0, won: 0, lost: 0, fees: 0 }), (all, l) => { all.trades += l.trades; all.won += l.won; all.lost += l.lost; all.fees += l.fees; }).map(c => [c.symbol, c]));

interface Row extends TableRow<Column> {
  /** What the number counts, for the panel a click opens. */
  src?: { m: MeasureKey; where?: Where; from?: string };
}

/** Rows whose number is one of lib/source.ts as it is. */
const SRC: Record<string, { m: MeasureKey; where?: Where; from?: string }> = {
  win: { m: "won" }, loss: { m: "lost" }, gross: { m: "gross" }, fees: { m: "fees" }, net: { m: "net" }, habits: { m: "habits" },
};

const srcOf = (r: Row) => r.src ?? SRC[r.key];

/** What GET /api/positions-view says of trades without a result. */
interface Held { open: { id: number; symbol: string; side: string; openedAt: string; result: number | null }[]; gone: { openedAt: string }[] }

export default function PnlBreakdown() {
  const options = useStatementOptions();
  /** The rows that show what they are made of. */
  const [openList, setOpen] = useKept<string[]>("tb_pnl_rows", isPhone() ? [] : ["trades", "days", "open", "win", "loss", "fees", "net", "exp"], someOf), open = new Set(openList);
  /** How many single trades a line shows, when more than the first few were asked for. */
  const [shownOf, setShownOf] = useState<Record<string, number>>({});
  const tx = usePnlText();
  const rv = useReviewText(), names = useDimNames();
  const time = useSpan("pnl"), span = time.span;
  const query = spanQuery(span);
  const early = !!useEarly();
  const { data, isLoading, isError, refetch } = useQuery<Breakdown>({
    queryKey: ["pnl-breakdown", query],
    queryFn: () => getJson(`/api/pnl-breakdown?${query}`),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const { data: held } = useQuery<Held>({ queryKey: ["positions-view"], queryFn: () => getJson("/api/positions-view"), staleTime: 15_000 });
  const { trades, from: first } = useTrades(data?.from ?? "", data?.to ?? "", !!data?.hasTrades);
  const { data: costs } = useExpenses(data?.from, data?.to, !!data);
  /** Periods before the oldest trade that is loaded have none. */
  const details = useMemo(() => new Map<string, Detail>(!data || !trades ? [] : [...data.months, data.total].filter(c => c.from >= first).map(c => [c.month, detailOf(trades.filter(t => t.day >= c.from && t.day <= c.to))])), [data, trades, first]);

  const coins = useMemo(() => new Map([...(data?.months ?? []), ...(data ? [data.total] : [])].map(c => [c.month, inCoins(c.coins)])), [data]);

  const header = <StatementsHead question={tx("question")}><SpanPicker value={time} info={data} /><StatementOptions of="pnl" options={options} /></StatementsHead>;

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
  let sum = 0;
  const running = new Map(months.map(c => [c.month, sum += c.net]));
  /**
   * The small rows under a line. `v` is null where there is nothing to count. `name` is what it is called away from its line.
   * They are never green: only a loss is red, because no minus is written. `plain`: the line itself already says it was lost or paid.
   */
  const note = (under: string, key: string, unit: Unit, label: string, name: string, v: (c: Column) => number | null, more: Partial<Row> & { plain?: boolean; href?: (c: Column) => string | null } = {}): Row => {
    const { plain, href, ...rest } = more;
    return {
      key, under, of: under, unit, label, name, value: v,
      cell: c => {
        const x = v(c), to = href?.(c);
        if (x == null) return <Dash />;
        const text = <Ltr className={cn(!plain && x < 0 && tone(x))}>{plainText(unit, x)}</Ltr>;
        return to ? <Link href={to} title={say("Click to look closer")} className="src">{text}</Link> : text;
      },
      ...rest,
    };
  };
  const over = (a: number, b: number) => (b ? a / b : null), some = (n: number, c: Column) => (empty(c) ? null : n);
  const COUNT = say("Number of trades"), EACH = say("Average per trade");
  /** Trades without a result: still open, or their coins left the account without a sale. */
  const all = (c: Column, n: (c: Column) => number) => (c.month === "total" ? months.reduce((a, x) => a + n(x), 0) : n(c));
  const inside = (c: Column, at: string) => { const d = localDay(new Date(at)); return d >= c.from && d <= c.to; };
  const moved = (c: Column) => (held?.gone ?? []).filter(g => inside(c, g.openedAt)).length, stillOpen = (c: Column) => Math.max(0, all(c, x => x.open) - moved(c));
  const soFar = (c: Column) => { const mine = (held?.open ?? []).filter(o => o.result != null && inside(c, o.openedAt)); return mine.length ? mine.reduce((a, o) => a + o.result!, 0) : null; };
  const toOpen = (c: Column, n: number) => (n ? <Link href="/positions" title={say("Click to see these trades")} className="src"><Ltr>{n}</Ltr></Link> : <Ltr>0</Ltr>);
  const more = (pick: (d: Detail) => number | null) => (c: Column) => { const d = details.get(c.month); return d && !empty(c) ? pick(d) : null; };
  const dayLink = (pick: (d: Detail) => { day: string } | null) => (c: Column) => { const d = details.get(c.month), top = d && pick(d); return top ? `/day/${top.day}` : null; };
  const tradeLink = (pick: (d: Detail) => { id: number } | null) => (c: Column) => { const d = details.get(c.month), top = d && pick(d); return top ? `/trade/${top.id}` : null; };
  const HOLD = say("Average time held"), TOP = say("Largest trade");
  const counted = (pick: (c: Column) => number | null): Pick<Row, "value" | "cell"> => ({ value: pick, cell: c => { const n = pick(c); return n == null ? <Dash /> : <Ltr>{n.toLocaleString("en-US")}</Ltr>; } });

  /** A line for each coin under `of`, the biggest amounts first. With only one coin it would repeat the row above. */
  const byCoin = (every: boolean) => (line: string, name: string, m: MeasureKey, pick: (c: CoinLine) => number, show: (f: (c: Column) => number | null) => Partial<Row> & Pick<Row, "cell"> = moneyRow): Row[] => {
    const of = `${line}Coins`, mine = [...coins.get("total")!.values()].filter(c => Math.abs(pick(c)) >= LEAST).sort((a, b) => Math.abs(pick(b)) - Math.abs(pick(a)));
    if (mine.length < 2) return [];
    const all = `${of}-all`, long = mine.length > FIRST + 1, shown = every || !long || open.has(all) ? mine : mine.slice(0, FIRST), rest = mine.slice(shown.length);
    const amount = (c: Column, list: CoinLine[]) => { const here = list.flatMap(x => coins.get(c.month)!.get(x.symbol) ?? []); return here.some(x => pick(x)) ? here.reduce((a, x) => a + pick(x), 0) : null; };
    const flipAll = (text: string) => <button type="button" onClick={() => setOpen(l => toggled(l, all))} className="text-start text-primary hover:underline">{text}</button>;
    return [
      opens(of, line, say("By coin")),
      ...shown.map((x): Row => ({
        key: `${of}-${x.symbol}`, of, label: x.symbol, name: `${name} · ${x.symbol}`, src: { m, where: { coin: x.symbol } }, ...show(c => amount(c, [x])),
        look: <Link href={coinPage(x.symbol, data.from, data.to)} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"><CoinLogo symbol={x.symbol} size={14} /><bdi dir="ltr">{x.symbol}</bdi></Link>,
      })),
      ...(rest.length ? [{ key: `${of}-rest`, of, label: say("{n} other coins", { n: rest.length }), look: flipAll(say("{n} other coins", { n: rest.length })), ...show(c => amount(c, rest)) } as Row]
        : long && !every ? [{ key: `${of}-few`, of, label: "", look: flipAll(say("Show fewer coins")), group: true, cell: () => null } as Row] : []),
    ];
  };
  const DIM_ROWS: Record<DetailDim, string> = { market: say("By market"), side: say("Long and short"), held: say("By time held"), exchange: say("By exchange") };
  /** The same line by market, side, time held and exchange, each behind a row of its own. */
  const byKind = (line: string, name: string, m: MeasureKey, pick: (t: Tally) => number, dims: readonly DetailDim[] = DETAIL_DIMS, show: (f: (c: Column) => number | null) => Partial<Row> & Pick<Row, "cell"> = moneyRow): Row[] => {
    const all = details.get("total");
    return !all ? [] : dims.flatMap((d): Row[] => {
      const of = `${line}-by-${d}`, keys = groupsOf(all, d, pick);
      return keys.length < 2 ? [] : [opens(of, line, DIM_ROWS[d]), ...keys.map((k): Row => ({
        key: `${of}-${k}`, of, label: names(d, k), name: `${name} · ${names(d, k)}`, src: k ? { m, where: { [d]: k } } : undefined,
        ...show(c => { const t = details.get(c.month)?.by[d].get(k); return t && pick(t) ? pick(t) : null; }),
      }))];
    });
  };
  const tradeRows = (coinRows: ReturnType<typeof byCoin>): Row[] => [
    { key: "trades", label: say("All closed trades"), src: { m: "trades" }, ...counted(c => c.finished) },
    note("trades", "winRate", "pct", say("Win rate"), tx("winRateRow"), c => c.winRate, { src: { m: "winRate" }, term: "winRate" }),
    note("trades", "factor", "ratio", say("Profit factor"), say("Profit factor"), c => over(c.winGross, -c.lossGross), { src: { m: "factor" }, term: "profitFactor" }),
    note("trades", "payoff", "ratio", say("Payoff ratio"), say("Payoff ratio"), c => { const win = over(c.winGross, c.winTrades), loss = over(-c.lossGross, c.lossTrades); return win && loss ? win / loss : null; }, { tip: say("Your average win divided by your average loss. Above 1, a win brings more than a loss takes.") }),
    note("trades", "held", "time", HOLD, HOLD, more(d => d.held)),
    note("trades", "volume", "money", say("Traded volume"), say("Traded volume"), c => some(c.volume, c), { tip: say("What all these trades were worth when they were opened.") }),
    ...coinRows("trades", say("All closed trades"), "trades", c => c.trades, counted), ...byKind("trades", say("All closed trades"), "trades", t => t.trades, DETAIL_DIMS, counted),
    { key: "days", label: tx("daysRow"), src: { m: "days" }, ...counted(c => some(c.tradingDays, c)) },
    ...(!details.size ? [] : [
      note("days", "days-up", "count", say("Winning days"), say("Winning days"), more(d => d.upDays)),
      note("days", "days-down", "count", say("Losing days"), say("Losing days"), more(d => d.downDays)),
    ]),
    note("days", "days-trades", "ratio", say("Trades per trading day"), say("Trades per trading day"), c => over(c.finished, c.tradingDays), { src: { m: "perDay" } }),
    note("days", "days-avg", "money", say("Average per trading day"), say("Average per trading day, after fees"), c => over(c.net, c.tradingDays), { src: { m: "netDay" } }),
    ...(!details.size ? [] : [
      note("days", "days-best", "money", say("Best day"), say("Best day, after fees"), more(d => d.best && d.best.v), { href: dayLink(d => d.best) }),
      note("days", "days-worst", "money", say("Toughest day"), say("Toughest day, after fees"), more(d => d.worst && d.worst.v), { href: dayLink(d => d.worst) }),
    ]),
    { key: "open", label: say("Open trades, not counted yet"), value: stillOpen, cell: c => toOpen(c, stillOpen(c)) },
    ...(soFar(total) == null ? [] : [note("open", "open-now", "money", say("Result so far"), `${say("Open trades")} · ${say("Result so far")}`, soFar)]),
    ...(moved(total) ? [note("open", "open-moved", "count", say("Moved away without a sale"), say("Moved away without a sale"), moved, { cell: c => toOpen(c, moved(c)) })] : []),
  ];

  // Habit lines that appear in any month, in the order of the total column.
  const habitIds = total.habits.filter(h => h.trades > 0).map(h => h.id);

  /** What the fees were for, where the trades say so. */
  type Kind = keyof FeeParts;
  const split = (["taker", "maker", "rebate", "other", "liquidation"] as const).some(k => Math.abs(total.feeParts[k]) >= LEAST);
  const feeRowsOf = (kinds: [Kind, MeasureKey, string][]): Row[] => (!split ? [] : kinds.filter(([k]) => Math.abs(total.feeParts[k]) >= LEAST)
    .map(([k, m, label]): Row => ({ key: m, of: "fees", label, name: `${say("Fees")} · ${label}`, src: { m }, ...moneyRow(c => (Math.abs(c.feeParts[k]) >= LEAST ? -c.feeParts[k] : null)) })));
  const feeRows = feeRowsOf([["taker", "feeTaker", say("Taker fees")], ["maker", "feeMaker", say("Maker fees")], ["rebate", "feeRebate", say("Maker rebates")], ["other", "feeOther", say("Other trading fees")],
      ["liquidation", "feeLiquidation", say("Liquidation clearance fees")], ["unknown", "feeUnknown", say("Not split")]]);
  const cumulative: Row = { key: "running", label: say("Cumulative P&L"), tip: say("Each period is added to the ones before it, from the first one shown."), src: { m: "net", from: data.from }, ...moneyRow(c => running.get(c.month) ?? total.net), strong: true, running: true };
  /** The result by habit: every trade is counted once, so these lines add up to it as well. */
  const behaviour = (): Row[] => (!habitIds.length ? [] : [
    { ...opens<Column>("behaviour", "net", say("By behavior")), tip: tx("noteHabits") },
    { key: "habits", of: "behaviour", label: tx("habitsTotal"), term: "behaviouralCost", tip: early ? say("A habit showed in some of these trades. It is too early to say whether it is really your habit or just chance.") : undefined, ...moneyRow(c => (c.habitTrades ? c.habitsNet : null)) },
    note("habits", "habits-n", "count", COUNT, say("Trades with a habit"), c => some(c.habitTrades, c), { src: { m: "trades", where: { habit: "any" } } }),
    note("habits", "habits-avg", "money", EACH, `${tx("habitsTotal")} · ${EACH}`, c => over(c.habitsNet, c.habitTrades), { src: { m: "avg", where: { habit: "any" } } }),
    ...habitIds.flatMap((id): Row[] => {
      const key = "habit-" + id, of = (c: Column) => c.habits.find(x => x.id === id)!, where = { habit: id };
      return [
        { key, of: "habits", label: rv(id), src: { m: "net", where }, ...moneyRow(c => { const h = of(c); return h.trades ? h.net : null; }), look: <Link href="/behavior?look=habits" title={tx("howFound")} className="hover:text-primary hover:underline">{rv(id)}</Link> },
        note(key, key + "-n", "count", COUNT, `${rv(id)} · ${COUNT}`, c => of(c).trades || null, { src: { m: "trades", where } }),
        note(key, key + "-avg", "money", EACH, `${rv(id)} · ${EACH}`, c => over(of(c).net, of(c).trades), { src: { m: "avg", where } }),
      ];
    }),
    { key: "other", of: "behaviour", label: tx("otherRow"), src: { m: "net", where: { habit: "none" } }, ...moneyRow(c => (c.other.trades ? c.other.net : null)) },
    note("other", "other-n", "count", COUNT, `${tx("otherRow")} · ${COUNT}`, c => some(c.other.trades, c), { src: { m: "trades", where: { habit: "none" } } }),
    note("other", "other-avg", "money", EACH, `${tx("otherRow")} · ${EACH}`, c => over(c.other.net, c.other.trades), { src: { m: "avg", where: { habit: "none" } } }),
  ]);
  const rowsOf = (parts: ReturnType<typeof byCoin>): Row[] => [
    ...tradeRows(parts),
    { key: "win", part: true, label: tx("winRow"), name: say("Gross profit"), ...whole(c => c.winGross) },
    note("win", "win-n", "count", COUNT, say("Winning trades"), c => some(c.winTrades, c), { src: { m: "wonTrades" } }),
    note("win", "win-avg", "money", EACH, say("Average win, before fees"), c => over(c.winGross, c.winTrades), { src: { m: "avgWin" }, plain: true }),
    ...(!details.size ? [] : [
      note("win", "win-top", "money", TOP, say("Largest win, before fees"), more(d => d.topWin && d.topWin.v), { href: tradeLink(d => d.topWin) }),
      note("win", "win-held", "time", HOLD, say("Average time a winning trade was held"), more(d => d.heldWon)),
    ]),
    ...parts("win", say("Gross profit"), "won", c => c.won), ...byKind("win", say("Gross profit"), "won", t => t.won),
    { key: "loss", label: tx("lossRow"), name: say("Gross loss"), ...whole(c => c.lossGross) },
    note("loss", "loss-n", "count", COUNT, say("Losing trades"), c => some(c.lossTrades, c), { src: { m: "lostTrades" } }),
    note("loss", "loss-avg", "money", EACH, say("Average loss, before fees"), c => over(c.lossGross, c.lossTrades), { src: { m: "avgLoss" }, plain: true }),
    ...(!details.size ? [] : [
      note("loss", "loss-top", "money", TOP, say("Largest loss, before fees"), more(d => d.topLoss && d.topLoss.v), { href: tradeLink(d => d.topLoss), plain: true }),
      note("loss", "loss-held", "time", HOLD, say("Average time a losing trade was held"), more(d => d.heldLost)),
    ]),
    ...parts("loss", say("Gross loss"), "lost", c => c.lost), ...byKind("loss", say("Gross loss"), "lost", t => t.lost),
    { key: "gross", label: tx("grossRow"), term: "grossPnl", ...whole(c => c.winGross + c.lossGross), strong: true },
    { key: "fees", part: true, label: tx("feesTotal"), term: "fees", ...whole(c => -c.feesTotal) },
    note("fees", "fees-avg", "money", EACH, say("Average fee"), c => over(-c.feesTotal, c.finished), { src: { m: "avgFee" }, plain: true }),
    note("fees", "fees-share", "pct", say("% of total gross profit"), say("Fees out of gross profit"), c => over(c.feesTotal, c.winGross), { src: { m: "feeShare" }, tip: say("Out of everything your winning trades made, this part went to fees.") }),
    ...feeRows,
    ...parts("fees", say("Fees"), "fees", c => -c.fees), ...byKind("fees", say("Fees"), "fees", t => -t.fees),
    { key: "net", label: tx("netRow"), term: "netPnl", ...whole(c => c.net), strong: true },
    ...parts("net", say("Net P&L"), "net", c => c.won + c.lost - c.fees), ...byKind("net", say("Net P&L"), "net", t => t.won + t.lost - t.fees),
    ...behaviour(),
    cumulative,
    ...expenseRows({ data: costs, columns, before: c => c.net, share: say("% of net P&L"), after: { label: say("Net P&L after expenses"), tip: say("Net P&L, less your operating expenses."), running: say("Cumulative P&L after expenses") } }),
  ];

  /** The single trades under a row, the biggest amounts first; the others share a row that brings the next ones. */
  interface One { id: number; symbol: string; side: string; at: string; day: string; v: number | null }
  const eachTrade = (of: string, name: string, list: One[], every: boolean): Row[] => {
    const order = [...list].sort((a, b) => Math.abs(b.v ?? 0) - Math.abs(a.v ?? 0)), n = every ? order.length : shownOf[of] ?? FIRST, shown = order.slice(0, n), rest = order.slice(n);
    const within = (c: Column, t: One) => t.day >= c.from && t.day <= c.to, long = data.from.slice(0, 4) !== data.to.slice(0, 4);
    const sumOf = (c: Column) => { const here = rest.filter(t => within(c, t)); return here.length ? here.reduce((a, t) => a + (t.v ?? 0), 0) : null; };
    return [
      ...shown.map((t): Row => {
        const label = `${t.symbol} · ${names("side", t.side)} · ${when(t.at, { day: "numeric", month: "short", year: long ? "numeric" : undefined })}`, tip = hover(() => <TradeByIdTip id={t.id} />);
        return {
          key: `${of}-t${t.id}`, of, label, name: `${name} · ${label}`, value: c => (within(c, t) ? t.v : null),
          look: <Link href={`/trade/${t.id}`} {...tip} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"><CoinLogo symbol={t.symbol} size={12} /><bdi>{label}</bdi></Link>,
          cell: c => (!within(c, t) ? null : t.v == null ? <Dash /> : <Link href={`/trade/${t.id}`} {...tip} className="src"><Money v={t.v} /></Link>),
        };
      }),
      ...(!rest.length ? [] : [{
        key: `${of}-more`, of, label: say("{n} more trades", { n: rest.length }), value: sumOf, cell: (c: Column) => { const x = sumOf(c); return x == null ? null : <Money v={x} />; },
        look: <button type="button" onClick={() => setShownOf(s => ({ ...s, [of]: n + 20 }))} className="text-start text-primary hover:underline">{say("{n} more trades", { n: rest.length })}</button>,
      } as Row]),
    ];
  };
  const EACH_TRADE = say("Each trade");
  /** Lets every line that adds up from trades open into them: a part of a line by itself, a whole line in a row after its other parts. */
  const withTrades = (rows: Row[], every: boolean): Row[] => {
    const at = new Map(rows.map(r => [r.key, r])), after = new Map<number, Row[]>();
    const inside = (r: Row | undefined, key: string): boolean => !!r?.of && (r.of === key || inside(at.get(r.of), key));
    const add = (i: number, r: Row, list: () => One[], label = EACH_TRADE) => {
      let last = i;
      while (inside(rows[last + 1], r.key)) last++;
      const own = last === i, key = own ? r.key : `${r.key}-each`;
      if (own) rows[i] = { ...r, lazy: true };
      // A part comes later than the line it belongs to, and its trades belong right under it.
      after.set(last, [...(own ? [] : [{ ...opens<Column>(key, r.key, label), lazy: true }]), ...(open.has(key) ? eachTrade(key, r.name ?? r.label, list(), every) : []), ...(after.get(last) ?? [])]);
    };
    rows = [...rows];
    rows.forEach((r, i) => {
      const src = srcOf(r);
      if (r.key === "open" && held?.open.length && stillOpen(total)) add(i, r, () => held.open.map(o => ({ id: o.id, symbol: o.symbol, side: o.side, at: o.openedAt, day: localDay(new Date(o.openedAt)), v: o.result })).filter(o => o.day >= data.from && o.day <= data.to), say("Each trade, result so far"));
      if (!trades || !src || r.under || r.key === "running" || !MEASURES[src.m].adds) return;
      const count = MEASURES[src.m].unit === "count";
      add(i, r, () => behind({ name: "", measure: src.m, where: src.where, from: data.from, to: data.to }, trades).map(t => ({ id: t.id, symbol: t.symbol, side: t.side, at: t.at, day: t.day, v: count ? t.net : partOf(src.m, t) })).filter(t => count || t.v),
        count ? say("Each trade, net P&L") : EACH_TRADE);
    });
    return rows.flatMap((r, i) => [r, ...(after.get(i) ?? [])]);
  };
  const rowsFor = (every: boolean) => withTrades(leaveOut(rowsOf(byCoin(every)), options.hidden), every);

  const download = () => saveStatement(`pnl-statement-${data.from}-${data.to}`, columns, rowsFor(true), tx("total"));
  /** A number of the statement that opens its trades. An empty one is no number. */
  const sourced = (r: Row, c: Column, shown: ReactNode) => {
    const v = r.amount ? r.amount(c) : r.value?.(c), src = srcOf(r);
    return src && v != null && c.finished ? <Sourced m={src.m} where={src.where} name={r.name ?? r.label} from={src.from ?? c.from} to={c.to}>{shown}</Sourced> : shown;
  };

  return (
    <div className="space-y-6">
      {header}

      <StatementTable columns={columns} by={data.by} rows={rowsFor(false)} open={open} setOpen={setOpen} heat={options.on("heat")} change={options.on("change")} onSave={download} headLink={c => `/review?from=${c.from}&to=${c.to}`} headTitle={tx("openReview")} total={tx("total")} wrap={sourced} />

      <p className="text-xs text-muted-foreground">{tx("noteBefore")} {say("Net P&L is the result of your trades, the same number on every page. Your operating expenses are taken off after it.")}</p>
    </div>
  );
}
