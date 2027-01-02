import type { ReactNode } from "react";
import { Link } from "wouter";
import { hover } from "@/components/FollowTip";
import { Dash, Ltr, tone, wholeMoney, type Row } from "@/components/StatementTable";
import { TipBox } from "@/components/Tips";
import { LEAST } from "@/lib/currency";
import { CATEGORIES, REPEATS, type Category, type Expense, type Expenses } from "@/lib/expenses";
import { percent, say, when } from "@/lib/say";
import type { Period } from "@/lib/span";

/**
 * The end of Profit & Loss: what the customer pays to run their trading (pages/Expenses.tsx), by kind and then one by one,
 * and what is left of `net`, the result of the row with that key, after it.
 */
export function expenseRows<C extends Period>({ data, columns, net }: { data: Expenses | undefined; columns: C[]; net: (c: C) => number }): Row<C>[] {
  const items = data?.items ?? [], paid = data?.paid ?? [];
  const inside = new Map(columns.map(c => [c.month, paid.filter(p => p.day >= c.from && p.day <= c.to)]));
  const of = (pick: (id: number) => boolean) => (c: C) => { const list = inside.get(c.month)!.filter(p => pick(p.id)); return list.length ? -list.reduce((a, p) => a + p.amount, 0) : null; };
  const all = of(() => true), total = columns[columns.length - 1], amount = (f: (c: C) => number | null, tip?: (c: C) => ReactNode): Pick<Row<C>, "amount" | "cell" | "whole"> => ({
    amount: f, whole: true, cell: (c, v) => { const more = tip?.(c); return v == null ? <Dash /> : <Ltr className={tone(v)}>{more ? <span {...hover(() => more)}>{wholeMoney(v)}</span> : wholeMoney(v)}</Ltr>; },
  });
  const name = say("Operating expenses"), add = <Link href="/expenses" className="ms-1 text-xs font-normal text-primary hover:underline">{items.length ? say("Edit") : say("Add yours")}</Link>;
  const main: Row<C> = { key: "exp", part: true, label: name, look: <span>{name} {add}</span>, ...amount(all) };
  if (!paid.length) return [main];

  const size = (f: (c: C) => number | null) => Math.abs(f(total) ?? 0);
  const kinds = [...new Set(items.map(e => e.category))].map(k => ({ k, mine: items.filter(e => e.category === k) })).map(x => ({ ...x, v: of(id => x.mine.some(e => e.id === id)) })).filter(x => size(x.v) >= LEAST).sort((a, b) => size(b.v) - size(a.v));
  const days = (e: Expense) => (c: C) => { const list = inside.get(c.month)!.filter(p => p.id === e.id); return !list.length ? null : (
    <TipBox title={e.name} lines={[...list.slice(-6).map(p => ({ name: when(p.day + "T12:00:00", { day: "numeric", month: "short", year: "numeric" }), value: <Ltr>{wholeMoney(p.amount)}</Ltr> })), ...(list.length > 6 ? [{ name: say("Payments"), value: <Ltr>{list.length}</Ltr> }] : [])]} />); };
  const left = (c: C) => net(c) + (all(c) ?? 0), share = (c: C) => { const b = net(c), e = all(c); return e != null && b >= LEAST ? -e / b : null; };
  let sum = 0;
  const running = new Map(columns.filter(c => c.month !== "total").map(c => [c.month, sum += left(c)]));
  return [
    main,
    { key: "exp-n", of: "exp", under: "exp", unit: "count", label: say("Number of payments"), name: `${name} · ${say("Number of payments")}`, value: c => inside.get(c.month)!.length || null, cell: (_, v) => (v ? <Ltr>{v}</Ltr> : <Dash />) },
    { key: "exp-share", of: "exp", under: "exp", unit: "pct", label: say("% of net P&L"), name: `${name} · ${say("% of net P&L")}`, value: share, cell: (_, v) => (v == null ? <Dash /> : <Ltr>{percent(Math.round(v * 100))}</Ltr>) },
    ...kinds.flatMap(({ k, mine, v }): Row<C>[] => [
      { key: `exp-${k}`, of: "exp", label: say(CATEGORIES[k as Category]), name: `${name} · ${say(CATEGORIES[k as Category])}`, ...amount(v) },
      ...mine.map(e => ({ e, v: of(id => id === e.id) })).filter(x => size(x.v) >= LEAST).sort((a, b) => size(b.v) - size(a.v)).map(({ e, v: one }): Row<C> => ({
        key: `exp-${k}-${e.id}`, of: `exp-${k}`, label: e.name, name: `${name} · ${e.name}`, look: <Link href="/expenses" className="hover:text-primary hover:underline"><bdi>{e.name}</bdi> <span className="opacity-70">{say(REPEATS[e.repeats]).toLowerCase()}</span></Link>, ...amount(one, days(e)),
      })),
    ]),
    { key: "after", label: say("Net P&L after expenses"), strong: true, adds: ["net", "exp"], ...amount(left) },
    { key: "afterRunning", label: say("Cumulative P&L after expenses"), strong: true, runs: "after", ...amount(c => running.get(c.month) ?? left(c)) },
  ];
}
