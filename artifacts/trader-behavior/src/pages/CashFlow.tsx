import { useMemo, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { accountName, BringBalance } from "@/components/Balance";
import { CoinLogo } from "@/components/CoinLogo";
import { expenseRows } from "@/components/ExpenseRows";
import { hover } from "@/components/FollowTip";
import SpanPicker from "@/components/SpanPicker";
import { StatementOptions, StatementsHead } from "@/components/Statements";
import StatementTable, { Dash, FIRST, Ltr, leaveOut, opens, plainText, saveStatement, toggled, tone, wholeMoney, type Row as TableRow } from "@/components/StatementTable";
import { TipBox } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { amountOf, entriesOf, partsOf, type CashColumn, type CashKey, type Closed, type Entry, type Part, type Split } from "@/lib/cash-flow";
import { coinName, coinPage, perCoin } from "@/lib/coins";
import { LEAST } from "@/lib/currency";
import { addDays } from "@/lib/dates";
import { getJson } from "@/lib/get-json";
import { KINDS, kindOf, whoOf, type Kind } from "@/lib/money-kinds";
import { usePnlText } from "@/lib/pnl-text";
import { useStatementOptions } from "@/lib/results-options";
import { say, when, withoutBalance } from "@/lib/say";
import { spanQuery, useSpan, type SpanInfo } from "@/lib/span";
import { useExpenses } from "@/lib/use-expenses";
import { isPhone } from "@/lib/cards";
import { someOf, useKept } from "@/lib/use-kept";

/**
 * Cash Flow: "How did my money move, and why did my balance change?" The balance at the start, money in and out, what closed trades
 * won and lost, what the market changed on open trades and coins, and the balance at the end, for each week, month, quarter or year. Every line opens into the accounts,
 * coins, kinds and people behind it, and every column adds up.
 * Data: GET /api/cash-flow (api-python/traderboard/cash_flow.py), GET /api/payments for what the money in and out was for,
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

const LINE_NAMES: Record<CashKey, string> = {
  start: "Balance at the start", joined: "Accounts connected in the period", in: "Money in", out: "Money out", net: "Net money in",
  won: "Gross profit", lost: "Gross loss", fees: "Fees", pnl: "Net P&L", market: "Open trades and coins you hold", both: "Net money in plus net P&L",
  futures: "Futures trades", price: "Coin prices", cost: "Spot fees and swaps", other: "Not explained", made: "Total from trading and coin prices",
  change: "Change in the balance", end: "Balance at the end", average: "Average balance", high: "Highest balance", low: "Lowest balance",
  bought: "Coins bought", sold: "Coins sold", toFutures: "Moved to futures", toSpot: "Moved back from futures",
};
const REASONS: Record<string, string> = { result: "Price moves", fee: "Trading fees", funding: "Funding fees", forced: "Liquidation clearance fees" };
/** A MetaTrader account holds no coins. */
const lineName = (k: CashKey) => say(k === "market" && withoutBalance() ? "Open trades" : LINE_NAMES[k]);
const SPLIT_NAMES: Record<Split, string> = { account: "By account", reason: "By reason", kind: "By kind", who: "By person or address", coin: "By coin" };
const accountText = (id: string) => { const [exchange, account] = id.split(":"); return accountName({ exchange, account }); };
const partName = (split: Split, p: Pick<Part, "key" | "name">): string =>
  split === "coin" ? coinName(p.key) : split === "account" ? accountText(p.key) : split === "kind" ? KINDS[p.key as Kind].name() : split === "who" ? p.name || say("No name given") : say(REASONS[p.key] ?? LINE_NAMES[p.key as CashKey]);
const CoinMark = ({ coin }: { coin: string }) => <CoinLogo symbol={coin === "$" ? "USDT" : coin} size={14} />;
/** Money that was made or lost, against money that only moved or is there. */
const isGain = (k: CashKey) => (["won", "lost", "fees", "pnl", "market", "futures", "price", "cost", "other", "made"] as CashKey[]).includes(k);
const ABOUT: Partial<Record<CashKey, string>> = {
  joined: "What an account already held when it was connected. It was yours before, so it is not money in.",
  net: "Money in, less money out. Trading is not part of it.",
  pnl: "The result of your closed trades after fees, the same as in Profit & Loss.",
  market: "What the market changed on your open trades and on the coins you hold. A trade counts in the period it was opened, as in Profit & Loss, so one that closed in a later period evens out here.",
  both: "What came in, less what went out, plus the result of your closed trades. What the market changed on open trades and coins you hold is not in it.",
  futures: "The price moves of your futures trades, also of open ones, with every fee.",
  price: "What the coins you hold gained or lost because their price moved.",
  cost: "Fees of spot trades, and small differences when one coin is changed for another.",
  other: "A difference between two readings that no record explains.",
  average: "The average of your balance at the end of every day.",
};
const START_OPEN = ["start", "in", "out", "net", "pnl", "made", "both", "end", "exp"];

export default function CashFlow() {
  const time = useSpan("pnl"), query = spanQuery(time.span), options = useStatementOptions(), tx = usePnlText();
  const [openList, setOpen] = useKept<string[]>("tb_cash_open", isPhone() ? [] : START_OPEN, someOf), open = new Set(openList);
  const { data, isLoading, isError, refetch } = useQuery<Data>({ queryKey: ["cash-flow", query], queryFn: () => getJson(`/api/cash-flow?${query}`), staleTime: 60_000, placeholderData: keepPreviousData });
  // A day more on each side: the entries' days are UTC.
  const from = data ? addDays(data.from, -1) : "", to = data ? addDays(data.to, 1) : "";
  const paid = useQuery<Paid>({ queryKey: ["payments", from, to], queryFn: () => getJson(`/api/payments?from=${from}&to=${to}`), staleTime: 60_000, enabled: !!data });
  // The very periods of this statement, also when it begins with the first deposit and not with the first trade.
  const periods = data ? spanQuery({ by: data.by, count: "custom", from: data.from, to: data.to }) : "";
  const pnl = useQuery<Pnl>({ queryKey: ["pnl-breakdown", periods], queryFn: () => getJson(`/api/pnl-breakdown?${periods}`), staleTime: 30_000, enabled: !!data });
  const { data: costs } = useExpenses(data?.from, data?.to, !!data);
  const entries = useMemo<Entry[] | null>(() => (paid.data?.known ? paid.data.rows.map(r => ({ day: r.at.slice(0, 10), kind: kindOf(r), who: whoOf(r), coin: r.coin, value: r.value ?? 0 })) : null), [paid.data]);
  const columns = useMemo<CashColumn[]>(() => {
    const closed = new Map((pnl.data?.total.finished ? [...pnl.data.months, pnl.data.total] : []).map(c => [c.month, closedOf(c)]));
    return data ? [...data.months, data.total].map(c => ({ ...c, closed: closed.get(c.month) })) : [];
  }, [data, pnl.data]);
  const mine = useMemo(() => new Map(columns.map(c => [c.month, entriesOf(c, entries)])), [columns, entries]);

  const header = (
    <StatementsHead question={say("How did your money move, and why did your balance change?")}><SpanPicker value={time} info={data} /><StatementOptions of="cash" options={options} /></StatementsHead>
  );
  const box = (children: ReactNode) => <div className="space-y-6">{header}<div className="space-y-3 rounded-xl border border-border p-6 text-sm">{children}</div></div>;
  if (isLoading || paid.isLoading || pnl.isLoading) return <div className="space-y-6">{header}<Skeleton className="h-[480px] rounded-xl" /></div>;
  if (isError || !data) return box(<><p>{say("The cash flow could not be loaded right now.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></>);
  // Trades alone, from a file, already say what was made, lost and paid in fees.
  if (!data.since && !entries && !pnl.data?.total.finished) return box(<><p>{say("Connect your exchange to see how your money moves: what came in and went out, what trading made, and your balance.")}</p><Link href="/import" className="text-primary hover:underline">{say("Connect an exchange")}</Link></>);

  const months = columns.slice(0, -1), total = columns[columns.length - 1], traded = !!total.closed;
  const v = (k: CashKey) => (c: CashColumn) => amountOf(c, k, mine.get(c.month)!);
  const some = (f: (c: CashColumn) => number | null) => months.some(c => Math.abs(f(c) ?? 0) >= LEAST);
  const dates = (c: CashColumn) => `from=${c.from}&to=${c.to < data.today ? c.to : data.today}`;
  /** An amount, linked to the page that shows more of it. Money that only moved has no colour; only a shortfall is red. */
  const cell = (f: (c: CashColumn) => number | null, gain: boolean, href?: string, tip?: (c: CashColumn) => ReactNode) => (c: CashColumn) => {
    const x = f(c);
    if (x == null) return <Dash />;
    const text = <Ltr className={gain || x < 0 ? tone(x) : undefined}>{wholeMoney(x)}</Ltr>, more = tip?.(c);
    return href ? <Link href={`${href}${href.includes("?") ? "&" : "?"}${dates(c)}`} title={say("Click to look closer")} className="src">{text}</Link> : more ? <span {...hover(() => more)}>{text}</span> : text;
  };
  const row = (k: CashKey, href?: string, more: Partial<Row> = {}): Row => {
    const f = v(k), gain = isGain(k);
    return { key: k, label: lineName(k), whole: true, tip: ABOUT[k] && say(ABOUT[k]), [gain ? "amount" : "value"]: f, cell: cell(f, gain, href), ...more };
  };
  const note = (under: CashKey, key: string, unit: NonNullable<Row["unit"]>, label: string, f: (c: CashColumn) => number | null, tip?: string): Row => ({
    key: `${under}-${key}`, of: under, under, unit, label, tip, whole: true, name: `${lineName(under)} · ${label}`, value: f,
    cell: c => { const x = f(c); return x == null ? <Dash /> : <Ltr className={x < 0 ? tone(x) : undefined}>{plainText(unit, x, true)}</Ltr>; },
  });

  /**
   * What a line is made of, the biggest amounts first; after the first few the others share a row. `of` is the row they stand
   * under, `every` lists all of them for the file. What the records do not name is left in a row of its own, so the parts add up.
   */
  const parts = (k: CashKey, split: Split, every: boolean, of: string = k, more: { kind?: string; inside?: (p: Part, key: string) => Row[] } = {}): Row[] => {
    const own = (c: CashColumn) => { const list = mine.get(c.month)!; return more.kind ? list && list.filter(e => e.kind === more.kind) : list; };
    const by = new Map(columns.map(c => [c.month, new Map(partsOf(c, k, split, own(c)).map(p => [p.key, p]))]));
    const size = new Map<string, number>(), names = new Map<string, Part>();
    for (const [month, list] of by) for (const p of list.values()) { names.set(p.key, names.get(p.key) ?? p); if (month !== "total") size.set(p.key, (size.get(p.key) ?? 0) + Math.abs(p.v)); }
    const order = [...size].filter(([, n]) => n >= LEAST).sort((a, b) => b[1] - a[1]).map(([key]) => key);
    // One name alone would repeat the row above.
    if (!order.length || (split === "who" && order.length < 2)) return [];
    const gain = isGain(k), all = `${of}-${split}-all`, long = order.length > FIRST + 1, shown = every || !long || open.has(all) ? order : order.slice(0, FIRST), hidden = order.length - shown.length;
    const line = lineName(k), whole = more.kind ? (c: CashColumn) => { const l = own(c); return l && [...by.get(c.month)!.values()].reduce((a, p) => a + p.v, 0); } : v(k);
    const make = (key: string, label: string, f: (c: CashColumn) => number | null, extra: Partial<Row> & { tipOf?: (c: CashColumn) => ReactNode }): Row => {
      const { tipOf, ...rest } = extra;
      return { key, of, label, whole: true, name: `${line} · ${label}`, [gain ? "amount" : "value"]: f, cell: cell(f, gain, undefined, tipOf), ...rest };
    };
    const flip = (text: string) => <button type="button" onClick={() => setOpen(l => toggled(l, all))} className="text-start text-primary hover:underline">{text}</button>;
    const rest = (c: CashColumn) => { const w = whole(c); return w == null ? null : w - shown.reduce((a, key) => a + (by.get(c.month)!.get(key)?.v ?? 0), 0); };
    return [
      ...shown.flatMap(key => {
        const p = names.get(key)!, label = partName(split, p), id = `${of}-${split}-${key}`, at = (c: CashColumn) => by.get(c.month)!.get(key);
        const look = split !== "coin" ? undefined : key === "$" ? <span className="inline-flex items-center gap-1.5"><CoinMark coin={key} />{label}</span>
          : <Link href={coinPage(key, data.from, data.to)} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"><CoinMark coin={key} /><bdi dir="ltr">{key}</bdi></Link>;
        return [
          make(id, label, c => at(c)?.v ?? null, {
            look, tip: split === "kind" ? KINDS[key as Kind].about() : undefined,
            tipOf: c => { const n = at(c)?.n; return !n ? null : split === "kind" || split === "who" ? <TipBox title={label} lines={[{ name: say("Entries"), value: <Ltr>{n}</Ltr> }]} />
              : key === "$" ? null : <TipBox title={label} lines={[{ name: say("Held"), value: <Ltr>{n.toLocaleString("en-US", { maximumSignificantDigits: 6 })}</Ltr> }]} />; },
          }),
          ...(more.inside?.(p, id) ?? []),
        ];
      }),
      ...(hidden > 0 ? [make(`${of}-${split}-rest`, say("{n} others", { n: hidden }), rest, { look: flip(say("{n} others", { n: hidden })) })]
        : [...(months.some(c => Math.abs(rest(c) ?? 0) >= 1) ? [make(`${of}-${split}-rest`, k === "made" ? say(LINE_NAMES.cost) : say("Not in the records"), rest, {})] : []), ...(long && !every ? [{ key: `${of}-${split}-few`, of, label: "", look: flip(say("Show fewer")), group: true, cell: () => null } as Row] : [])]),
    ];
  };
  /** The same behind a row of its own, for a line that opens into other things too. */
  const grouped = (k: CashKey, split: Split, every: boolean): Row[] => { if (split === "coin" && withoutBalance() && ["start", "in", "out", "net", "end"].includes(k)) return []; const key = `${k}-by-${split}`, rows = parts(k, split, every, key); return rows.length ? [opens(key, k, say(SPLIT_NAMES[split])), ...rows] : []; };

  const flowing = (k: "in" | "out", every: boolean): Row[] => {
    const list = (c: CashColumn) => mine.get(c.month)?.filter(e => (k === "in" ? e.value > 0 : e.value < 0)) ?? [], count = (c: CashColumn) => (mine.get(c.month) ? list(c).length : null);
    return [
      row(k, "/payments"),
      note(k, "n", "count", say("Number of entries"), count),
      note(k, "avg", "money", say("Average per entry"), c => (list(c).length ? list(c).reduce((a, e) => a + Math.abs(e.value), 0) / list(c).length : null)),
      note(k, "top", "money", say("Largest entry"), c => (list(c).length ? Math.max(...list(c).map(e => Math.abs(e.value))) : null)),
      ...parts(k, "kind", every, k, { inside: (p, id) => parts(k, "who", every, id, { kind: p.key }) }),
      ...grouped(k, "coin", every),
    ];
  };
  const soFar = (k: CashKey) => {
    let sum = 0;
    const running = new Map(months.map(c => [c.month, (sum += v(k)(c) ?? 0)]));
    return note(k, "sum", "money", say("Cumulative"), c => running.get(c.month) ?? v(k)(total), say("Each period is added to the ones before it, from the first one shown."));
  };
  const share = (c: CashColumn) => (c.known && c.start! >= 1 ? v("made")(c)! / c.start! : null);
  const REASON = "made-by-reason";
  const rowsOf = (every: boolean): Row[] => [
    ...(!data.since ? [] : [
      row("start", "/assets"), ...parts("start", "account", every), ...grouped("start", "coin", every),
      ...(some(v("joined")) ? [row("joined")] : []),
    ]),
    ...(!entries ? [] : [
      ...flowing("in", every), ...flowing("out", every),
      row("net", undefined, { strong: true }), soFar("net"), ...grouped("net", "kind", every), ...grouped("net", "coin", every),
    ]),
    ...(!traded ? [] : [
      row("won", undefined, { part: true, label: tx("winRow") }), ...grouped("won", "coin", every),
      row("lost", undefined, { label: tx("lossRow") }), ...grouped("lost", "coin", every),
      row("fees", undefined, { label: tx("feesTotal") }), ...grouped("fees", "coin", every),
      row("pnl", "/trades", { strong: true }), soFar("pnl"), ...grouped("pnl", "coin", every),
      row("market"),
    ]),
    ...(!data.since ? [] : [
      row("made", undefined, { strong: true, part: !traded }), note("made", "share", "pct", say("Compared with the balance at the start"), share),
      opens<CashColumn>(REASON, "made", say(SPLIT_NAMES.reason)),
      row("futures", "/trades?market=futures", { of: REASON }), ...parts("futures", "reason", every), ...grouped("futures", "coin", every),
      row("price", undefined, { of: REASON }), ...parts("price", "coin", every),
      row("cost", undefined, { of: REASON }),
      ...(some(v("other")) ? [row("other", undefined, { of: REASON }), ...parts("other", "coin", every)] : []),
      ...grouped("made", "coin", every),
    ]),
    // Where the balance is not known, this is as near as the records come to how it changed.
    ...(traded && entries && columns.some(c => !c.known) ? [row("both", undefined, { strong: true }), soFar("both")] : []),
    ...(!data.since ? [] : [
      row("change", undefined, { strong: true, part: true }),
      row("end", "/assets", { strong: true }), ...(["average", "high", "low"] as const).map(k => row(k, undefined, { of: "end", under: "end", name: lineName(k) })), ...parts("end", "account", every), ...grouped("end", "coin", every),
      ...(["bought", "sold", "toFutures", "toSpot"] as const).some(k => some(v(k))) ? [
        { key: "inside", label: say("Moved inside your accounts"), tip: say("One coin changed for another, or money moved between spot and futures. The total stays the same."), group: true, part: true, cell: () => null } as Row,
        ...(["bought", "sold"] as const).flatMap(k => (some(v(k)) ? [row(k, "/trades?market=spot", { of: "inside" }), ...parts(k, "coin", every)] : [])),
        ...(["toFutures", "toSpot"] as const).flatMap(k => (some(v(k)) ? [row(k, undefined, { of: "inside" })] : [])),
      ] : [],
    ]),
  ];
  /** Paid by card or bank, most of the time, so they are no part of the balance. */
  const costRows = expenseRows({ data: costs, columns, whole: true, ...(!data.since && traded ? { before: v("pnl"), after: { label: say("Net P&L after expenses"), tip: say("Net P&L, less your operating expenses."), running: say("Cumulative P&L after expenses") } } : { before: v("made"), after: { label: say("Trading and coin prices, after expenses"), tip: say("What trading and coin prices made, less your operating expenses."), running: months.every(c => c.known) ? say("Cumulative, after expenses") : undefined } }) });
  const rowsFor = (every: boolean) => leaveOut([...rowsOf(every), ...costRows], options.hidden);
  const day = (d: string) => when(d + "T12:00:00", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="space-y-6">
      {header}
      <StatementTable columns={columns} by={data.by} rows={rowsFor(false)} open={open} setOpen={setOpen} heat={options.on("heat")} change={options.on("change")}
        onSave={() => saveStatement(`cash-flow-${data.from}-${data.to}`, columns, rowsFor(true), say("Total"))} headLink={c => `/assets?${dates(c)}`} headTitle={say("Open the balance of this period")} total={say("Total")} />
      <div className="space-y-1.5 text-xs text-muted-foreground">
        {data.since && <p>{say("The balance at the start, money in, less money out, and what trading and coin prices made, add up to the balance at the end.")} {say("It counts every change in your accounts, also open trades and the coins you hold, so it can differ from net P&L.")}</p>}
        {!!costs?.paid.length && <p>{say("Operating expenses come from your own list and don't change the balance here. One that you paid from an exchange account is in money out as well.")}</p>}
        {data.since && data.since >= data.from && <p>{say("Your balance is known from {day}. Periods that began before it show money in and out and your closed trades.", { day: day(data.since) })}{!months.some(c => c.known) && data.by !== "week" && <> {say("Weeks fill in first.")} <button type="button" onClick={() => time.setStep("week")} className="text-primary hover:underline">{say("Show weeks")}</button></>}</p>}
        {!data.since && <p>{withoutBalance() ?? say("Connect your exchange to see your balance here too, and what the market changed on open trades and the coins you hold.")} <BringBalance /></p>}
        {pnl.isError && <p>{say("Your closed trades could not be loaded right now.")}</p>}
        {paid.isError && <p>{say("Your deposits and withdrawals could not be loaded right now.")}</p>}
        {!!paid.data?.most && <p>{say("Only the newest {n} entries are counted here. Choose a shorter time to see all of them.", { n: paid.data.most.toLocaleString("en-US") })}</p>}
      </div>
    </div>
  );
}
