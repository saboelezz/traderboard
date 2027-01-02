import { tintedWhole } from "@/lib/currency";
import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Tags, Users } from "lucide-react";
import { Link } from "wouter";
import { Amount } from "@/components/Amount";
import { useBalance } from "@/components/Balance";
import { Figure, Panel } from "@/components/Panel";
import { Ltr, money } from "@/components/StatementTable";
import { TipBox } from "@/components/Tips";
import { cashDays, sumOf, type DayEntry, type Sum } from "@/lib/calendar-days";
import type { Entry } from "@/lib/cash-flow";
import { getJson } from "@/lib/get-json";
import { KINDS, kindOf, whoOf, type Kind } from "@/lib/money-kinds";
import { say, when, withoutBalance } from "@/lib/say";

/**
 * What the calendar shows of the cash flow: money in and out from GET /api/payments, and what the balance did from
 * GET /api/tba/balance, as the Cash Flow statement does. All years are read at once, so moving through them is instant.
 */
interface Paid { known: boolean; rows: { at: string; via: string; coin: string; value: number | null; info: { type?: string; who?: string; address?: string; method?: string } }[] }
export interface Cash { days: DayEntry[]; entries: Entry[]; /** The days with closed trades, as the calendar of Net P&L counts them. */ traded: DayEntry[] }

export function useCash(on: boolean, thisYear: number) {
  const from = "2009-01-01", to = `${thisYear}-12-31`;
  const paid = useQuery<Paid>({ queryKey: ["payments", from, to], queryFn: () => getJson(`/api/payments?from=${from}&to=${to}`), staleTime: 60_000, enabled: on }), balance = useBalance(from, to, on);
  const cash = useMemo<Omit<Cash, "traded"> | null>(() => {
    if (!paid.data || !balance.data) return null;
    const entries = paid.data.rows.map(r => ({ day: r.at.slice(0, 10), kind: kindOf(r), who: whoOf(r), coin: r.coin, value: r.value ?? 0 }));
    return { entries, days: cashDays(entries, balance.data.days) };
  }, [paid.data, balance.data]);
  return { cash, isError: paid.isError || balance.isError, refetch: () => { void paid.refetch(); void balance.refetch(); } };
}

const within = (entries: Entry[], from: string, to: string) => entries.filter(e => e.day >= from && e.day <= to);
export const tradedIn = (cash: Cash, from: string, to: string) => sumOf(cash.traded.filter(d => d.date >= from && d.date <= to));
const day = (d: string) => when(d + "T12:00:00", { day: "numeric", month: "short", year: "numeric" });
const count = (n: number) => say("[n|# entry|# entries]", { n });
const entriesPage = (from: string, to: string) => `/payments?from=${from}&to=${to}`;

/** The figures of the whole time in view. `since` is the first day with a known balance. */
export function CashFigures({ sum, traded, from, to, since }: { sum: Sum; /** Of the closed trades. */ traded: Sum; from: string; to: string; since?: string }) {
  const unknown = since ? say("Known from {day}", { day: day(since) }) : withoutBalance() ? say("Send your report again to see it") : say("Connect your exchange to see it"), known = (v: ReactNode) => (sum.known ? v : "–");
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      <Figure label={say("Net deposits")} value={<Amount whole v={sum.net} />} sub={count(sum.trades)} href={entriesPage(from, to)} />
      <Figure label={say("Deposits")} value={<Ltr>{tintedWhole(sum.in)}</Ltr>} sub={"\u00a0"} href={entriesPage(from, to)} />
      <Figure label={say("Withdrawals")} value={<Ltr>{tintedWhole(-sum.out)}</Ltr>} sub={"\u00a0"} href={entriesPage(from, to)} />
      <Figure label={say("Net P&L")} term="netPnl" value={<Amount whole v={traded.net} />} sub={say("[n|# trade|# trades]", { n: traded.trades })} href={`/trades?from=${from}&to=${to}`} />
      <Figure label={say("P&L with open positions")} value={known(<Amount whole v={sum.made} />)} sub={sum.known ? "\u00a0" : unknown} />
      <Figure label={say("Closing balance")} value={known(<Ltr>{tintedWhole(sum.end)}</Ltr>)} sub={sum.known ? <>{say("Net change")}: <Amount whole v={sum.change} /></> : unknown} href={sum.known ? `/assets?from=${from}&to=${to}` : undefined} />
    </div>
  );
}

const MOST = 8;
/** What the money in and out was for, and with whom, the biggest first. */
export function CashAside({ cash, from, to }: { cash: Cash; from: string; to: string }) {
  const mine = useMemo(() => within(cash.entries, from, to), [cash, from, to]);
  const table = (icon: typeof Tags, title: string, name: (e: Entry) => string, aside?: ReactNode) => {
    const by = new Map<string, { in: number; out: number }>();
    for (const e of mine) { const k = name(e), s = by.get(k) ?? { in: 0, out: 0 }; s[e.value > 0 ? "in" : "out"] += Math.abs(e.value); by.set(k, s); }
    const rows = [...by].sort((a, b) => b[1].in + b[1].out - a[1].in - a[1].out), cell = "border-t border-border/60 px-1 py-1.5";
    return (
      <Panel icon={icon} title={title} aside={aside}>
        <table className="w-full text-sm">
          <thead className="text-[11px] text-muted-foreground"><tr><th /><th className="px-1 pb-1 text-end font-medium">{say("Deposits")}</th><th className="px-1 pb-1 text-end font-medium">{say("Withdrawals")}</th></tr></thead>
          <tbody>{rows.slice(0, MOST).map(([k, s]) => (
            <tr key={k}><td className={`${cell} max-w-40 truncate`}><bdi>{k}</bdi></td>{[s.in, s.out].map((v, i) => <td key={i} className={`${cell} text-end font-medium`}>{v ? <Ltr>{money(v)}</Ltr> : <span className="text-muted-foreground">-</span>}</td>)}</tr>
          ))}</tbody>
        </table>
        {rows.length > MOST && <p className="mt-2 text-xs text-muted-foreground">{say("{n} others", { n: rows.length - MOST })}</p>}
      </Panel>
    );
  };
  if (!mine.length) return null;
  return (
    <>
      {table(Tags, say("What it was for"), e => KINDS[e.kind as Kind].name(), <Link href={entriesPage(from, to)} className="inline-flex items-center gap-0.5 text-xs text-primary hover:underline">{say("See every entry")}<ArrowUpRight className="h-3 w-3 rtl:-scale-x-100" /></Link>)}
      {table(Users, say("With whom"), e => e.who || say("No name given"))}
    </>
  );
}

/** What a day, week, month or year of the calendar says when the pointer is on it. */
export function CashTip({ title, cash, from, to, sum, hint }: { title: ReactNode; cash: Cash; from: string; to: string; sum: Sum; hint?: string }) {
  const traded = tradedIn(cash, from, to), mine = within(cash.entries, from, to).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return (
    <TipBox title={title} hint={hint} lines={[
      sum.in > 0 && { name: say("Deposits"), value: <Ltr>{tintedWhole(sum.in)}</Ltr> }, sum.out > 0 && { name: say("Withdrawals"), value: <Ltr>{tintedWhole(-sum.out)}</Ltr> },
      sum.in > 0 && sum.out > 0 && { name: say("Net deposits"), value: <Amount whole v={sum.net} /> },
      traded.trades > 0 && { name: say("Net P&L"), value: <Amount whole v={traded.net} /> },
      sum.known > 0 && { name: say("P&L with open positions"), value: <Amount whole v={sum.made} /> }, sum.known > 0 && { name: say("Closing balance"), value: <Ltr>{tintedWhole(sum.end)}</Ltr>, strong: true }]}>
      {mine.length > 0 && <ul className="border-t border-border pt-1">{mine.slice(0, 4).map((e, i) => (
        <li key={i} className="flex justify-between gap-5"><span className="text-muted-foreground"><bdi>{e.who || KINDS[e.kind as Kind].name()}</bdi></span><Amount v={e.value} className="font-medium" /></li>
      ))}{mine.length > 4 && <li className="text-muted-foreground">{count(mine.length)}</li>}</ul>}
    </TipBox>
  );
}
