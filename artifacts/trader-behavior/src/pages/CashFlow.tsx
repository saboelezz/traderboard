import { useMemo, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { accountName, BringBalance } from "@/components/Balance";
import { CoinLogo } from "@/components/CoinLogo";
import SpanPicker from "@/components/SpanPicker";
import { StatementOptions, StatementsHead } from "@/components/Statements";
import StatementTable, { Dash, FIRST, Ltr, opens, saveStatement, toggled, tone, wholeMoney, type Row as TableRow } from "@/components/StatementTable";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SPLITS, amountOf, entriesOf, partsOf, type CashColumn, type CashKey, type Closed, type Entry, type Split } from "@/lib/cash-flow";
import { coinName, coinPage, perCoin } from "@/lib/coins";
import { LEAST, moneyDec } from "@/lib/currency";
import { addDays } from "@/lib/dates";
import { getJson } from "@/lib/get-json";
import { KINDS, kindOf, whoOf, type Kind } from "@/lib/money-kinds";
import { useStatementOptions } from "@/lib/results-options";
import { say, when, withoutBalance } from "@/lib/say";
import { spanQuery, useSpan, type SpanInfo } from "@/lib/span";
import { someOf, useKept } from "@/lib/use-kept";

/**
 * Cash Flow: "How did my money move, and why did my balance change?" Opening balance, deposits and withdrawals, the result of the
 * closed trades, what open trades and coins gained or lost, closing balance: for each week, month, quarter or year. Every line opens
 * into the accounts, coins and kinds behind it, and every column adds up from the top down, as it is shown (lib/add-up.ts).
 * It is a page of numbers: nothing on it explains itself, and what is no part of the balance, such as operating expenses, is not here.
 * Data: GET /api/cash-flow (api-python/traderboard/cash_flow.py), GET /api/payments for what the deposits and withdrawals were for,
 * and GET /api/pnl-breakdown for the closed trades. Those are known without a balance, so they show where nothing else of trading does.
 * The dates are those of Profit & Loss, so both statements show the same periods.
 */
interface Data extends SpanInfo { today: string; connected: boolean; moves: boolean; since: string | null; why: string; months: CashColumn[]; total: CashColumn }
interface Paid { known: boolean; most: number | null; rows: { at: string; via: string; coin: string; value: number | null; info: { type?: string; who?: string; address?: string; method?: string } }[] }
interface PnlColumn { month: string; finished: number; winGross: number; lossGross: number; feesTotal: number; net: number; coins: { symbol: string; won: number; lost: number; fees: number }[] }
interface Pnl { months: PnlColumn[]; total: PnlColumn }
type Row = TableRow<CashColumn>;
const closedOf = (p: PnlColumn): Closed => ({
  won: p.winGross, lost: p.lossGross, fees: 0 - p.feesTotal, net: p.net,
  coins: perCoin(p.coins, coin => ({ coin, won: 0, lost: 0, fees: 0 }), (all, l) => { all.won += l.won; all.lost += l.lost; all.fees -= l.fees; }),
});

const NAMES: Record<CashKey, string> = {
  start: "Opening balance", joined: "Accounts added", in: "Deposits", out: "Withdrawals", net: "Net deposits",
  won: "Gross profit", lost: "Gross loss", fees: "Trading fees", pnl: "Net P&L", market: "Change in unrealized P&L", other: "Unexplained difference",
  change: "Net change", end: "Closing balance", both: "Net deposits plus net P&L",
};
/** How each line stands among the others (lib/add-up.ts): what it is the sum of, and which ones are the same on other pages. */
const SUMS: Partial<Record<CashKey, Partial<Row>>> = {
  start: { level: true, firm: true }, net: { sum: ["in", "out"], firm: true, strong: true }, won: { part: true }, pnl: { sum: ["won", "lost", "fees"], firm: true, strong: true },
  change: { sum: ["net", "pnl", "market", "other"], strong: true, part: true }, end: { sum: ["start", "joined", "change"], level: true, strong: true }, both: { adds: ["net", "pnl"], strong: true, part: true },
};
/** Money that was made or lost, against money that only moved or is there: that has no colour. */
const isGain = (k: CashKey) => (["won", "lost", "fees", "pnl", "market", "other"] as CashKey[]).includes(k);
const PAGES: Partial<Record<CashKey, string>> = { start: "/assets", in: "/payments", out: "/payments", pnl: "/trades", end: "/assets" };
const accountText = (id: string) => { const [exchange, account] = id.split(":"); return accountName({ exchange, account }); };
const partName = (split: Split, key: string): string => (split === "coin" ? coinName(key) : split === "account" ? accountText(key) : KINDS[key as Kind].name());

export default function CashFlow() {
  const time = useSpan("pnl"), query = spanQuery(time.span), options = useStatementOptions();
  const [openList, setOpen] = useKept<string[]>("tb_cash_lines", [], someOf), open = new Set(openList);
  const { data, isLoading, isError, refetch } = useQuery<Data>({ queryKey: ["cash-flow", query], queryFn: () => getJson(`/api/cash-flow?${query}`), staleTime: 60_000, placeholderData: keepPreviousData });
  // A day more on each side: the entries' days are UTC.
  const from = data ? addDays(data.from, -1) : "", to = data ? addDays(data.to, 1) : "";
  const paid = useQuery<Paid>({ queryKey: ["payments", from, to], queryFn: () => getJson(`/api/payments?from=${from}&to=${to}`), staleTime: 60_000, enabled: !!data });
  // The very periods of this statement, also when it begins with the first deposit and not with the first trade.
  const periods = data ? spanQuery({ by: data.by, count: "custom", from: data.from, to: data.to }) : "";
  const pnl = useQuery<Pnl>({ queryKey: ["pnl-breakdown", periods], queryFn: () => getJson(`/api/pnl-breakdown?${periods}`), staleTime: 30_000, enabled: !!data });
  const entries = useMemo<Entry[] | null>(() => (paid.data?.known ? paid.data.rows.map(r => ({ day: r.at.slice(0, 10), kind: kindOf(r), who: whoOf(r), coin: r.coin, value: r.value ?? 0 })) : null), [paid.data]);
  const columns = useMemo<CashColumn[]>(() => {
    const closed = new Map((pnl.data ? [...pnl.data.months, pnl.data.total] : []).map(c => [c.month, closedOf(c)]));
    return data ? [...data.months, data.total].map(c => ({ ...c, closed: closed.get(c.month) })) : [];
  }, [data, pnl.data]);
  const mine = useMemo(() => new Map(columns.map(c => [c.month, entriesOf(c, entries)])), [columns, entries]);

  const header = (
    <StatementsHead><SpanPicker value={time} info={data} /><StatementOptions of="cash" options={options} /></StatementsHead>
  );
  const box = (children: ReactNode) => <div className="space-y-6">{header}<div className="space-y-3 rounded-xl border border-border p-6 text-sm">{children}</div></div>;
  if (isLoading || paid.isLoading || pnl.isLoading) return <div className="space-y-6">{header}<Skeleton className="h-[480px] rounded-xl" /></div>;
  if (isError || !data) return box(<><p>{say("The cash flow could not be loaded right now.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></>);
  const traded = !!pnl.data?.total.finished;
  // Trades alone, from a file, already say what was made, lost and paid in fees.
  if (!data.since && !entries && !traded) return box(<><p>{say("Connect your exchange to see how your money moves: what came in and went out, what trading made, and your balance.")}</p><Link href="/import" className="text-primary hover:underline">{say("Connect an exchange")}</Link></>);

  const months = columns.slice(0, -1);
  const v = (k: CashKey) => (c: CashColumn) => amountOf(c, k, mine.get(c.month)!);
  const some = (f: (c: CashColumn) => number | null, least = LEAST) => months.some(c => Math.abs(f(c) ?? 0) >= least);
  const dates = (c: CashColumn) => `from=${c.from}&to=${c.to < data.today ? c.to : data.today}`;
  /** A line's number, and its look: linked to the page that shows more of it. */
  const numbers = (k: CashKey, f: (c: CashColumn) => number | null, href?: string): Pick<Row, "amount" | "value" | "whole" | "cell"> => ({
    [isGain(k) ? "amount" : "value"]: f, whole: true,
    cell: (c, x) => {
      if (x == null) return <Dash />;
      const text = <Ltr className={isGain(k) ? tone(x) : undefined}>{wholeMoney(x)}</Ltr>;
      return href ? <Link href={`${href}?${dates(c)}`} title={say("Click to look closer")} className="src">{text}</Link> : text;
    },
  });

  /**
   * What a line is made of, the biggest amounts first; after the first few the others share a row. `of` is the row they stand
   * under, `every` lists all of them for the file. What the records do not name is left in a row of its own, so the parts add up.
   */
  const parts = (k: CashKey, split: Split, of: string, every: boolean): Row[] => {
    const by = new Map(columns.map(c => [c.month, new Map(partsOf(c, k, split, mine.get(c.month)!).map(p => [p.key, p.v]))])), size = new Map<string, number>();
    for (const [month, list] of by) if (month !== "total") for (const [key, n] of list) size.set(key, (size.get(key) ?? 0) + Math.abs(n));
    const order = [...size].filter(([, n]) => n >= LEAST).sort((a, b) => b[1] - a[1]).map(([key]) => key);
    if (!order.length) return [];
    const all = `${of}-${split}-all`, long = order.length > FIRST + 1, shown = every || !long || open.has(all) ? order : order.slice(0, FIRST), hidden = order.length - shown.length;
    const level = SUMS[k]?.level, line = say(NAMES[k]), make = (key: string, label: string, f: (c: CashColumn) => number | null, look?: ReactNode): Row => ({ key: `${of}-${split}-${key}`, of, label, look, level, name: `${line} · ${label}`, ...numbers(k, f) });
    const flip = (text: string) => <button type="button" onClick={() => setOpen(l => toggled(l, all))} className="text-start text-primary hover:underline">{text}</button>;
    const rest = (c: CashColumn) => { const w = v(k)(c); return w == null ? null : w - shown.reduce((a, key) => a + (by.get(c.month)!.get(key) ?? 0), 0); };
    return [
      ...shown.map(key => make(key, partName(split, key), c => by.get(c.month)!.get(key) ?? null, split !== "coin" ? undefined
        : key === "$" ? <span className="inline-flex items-center gap-1.5"><CoinLogo symbol="USDT" size={14} />{partName(split, key)}</span>
        : <Link href={coinPage(key, data.from, data.to)} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"><CoinLogo symbol={key} size={14} /><bdi dir="ltr">{key}</bdi></Link>)),
      ...(hidden > 0 ? [make("rest", say("{n} others", { n: hidden }), rest, flip(say("{n} others", { n: hidden })))]
        : some(rest, 0.5 / 10 ** moneyDec()) ? [make("rest", say("Not in the records"), rest)] : []),
      ...(long && !every && !hidden ? [{ key: `${of}-${split}-few`, of, label: "", look: flip(say("Show fewer")), group: true, cell: () => null } as Row] : []),
    ];
  };
  const line = (k: CashKey, every: boolean): Row[] => {
    // A MetaTrader account holds no coins.
    const [first, ...others] = (SPLITS[k] ?? []).filter(s => s !== "coin" || !withoutBalance() || isGain(k));
    return [
      { key: k, label: say(NAMES[k]), ...numbers(k, v(k), PAGES[k]), ...SUMS[k] },
      ...(first ? parts(k, first, k, every) : []),
      ...others.flatMap(s => { const key = `${k}-by-${s}`, rows = parts(k, s, key, every); return rows.length ? [opens<CashColumn>(key, k, say("By coin")), ...rows] : []; }),
    ];
  };
  const keys: CashKey[] = [
    ...(data.since ? ["start", ...(some(v("joined")) ? ["joined"] : [])] : []), ...(entries || data.since ? ["in", "out", "net"] : []), ...(traded ? ["won", "lost", "fees", "pnl"] : []),
    ...(data.since ? ["market", ...(some(v("other")) ? ["other"] : []), "change", "end"] : entries && traded ? ["both"] : []),
  ] as CashKey[];
  const rowsFor = (every: boolean) => keys.flatMap(k => line(k, every));

  return (
    <div className="space-y-6">
      {header}
      <StatementTable columns={columns} by={data.by} rows={rowsFor(false)} open={open} setOpen={setOpen} heat={options.on("heat")} change={options.on("change")}
        onSave={() => saveStatement(`cash-flow-${data.from}-${data.to}`, columns, rowsFor(true), say("Total"))} headLink={c => `/assets?${dates(c)}`} headTitle={say("Open the balance of this period")} total={say("Total")} />
      <div className="space-y-1.5 text-xs text-muted-foreground empty:hidden">
        {data.since && data.since > data.from && <p>{say("Balance known from {day}.", { day: when(data.since + "T12:00:00", { day: "numeric", month: "long", year: "numeric" }) })}{!months.some(c => c.known) && data.by !== "week" && <> <button type="button" onClick={() => time.setStep("week")} className="text-primary hover:underline">{say("Show weeks")}</button></>}</p>}
        {!data.since && <p><BringBalance /></p>}
        {pnl.isError && <p>{say("Your closed trades could not be loaded right now.")}</p>}
        {paid.isError && <p>{say("Your deposits and withdrawals could not be loaded right now.")}</p>}
        {!!paid.data?.most && <p>{say("Only the newest {n} entries are counted here. Choose a shorter time to see all of them.", { n: paid.data.most.toLocaleString("en-US") })}</p>}
      </div>
    </div>
  );
}
