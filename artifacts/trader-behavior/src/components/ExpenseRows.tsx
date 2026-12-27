import type { ReactNode } from "react";
import { Link } from "wouter";
import { hover } from "@/components/FollowTip";
import { Dash, Ltr, money, tone, wholeMoney, type Row } from "@/components/StatementTable";
import { TipBox } from "@/components/Tips";
import { LEAST } from "@/lib/currency";
import { CATEGORIES, REPEATS, type Category, type Expense, type Expenses } from "@/lib/expenses";
import { percent, say, when } from "@/lib/say";
import type { Period } from "@/lib/span";

/**
 * The end of both statements: what the customer pays to run their trading (pages/Expenses.tsx), by kind and then one by one,
 * and what is left after it. `before` is the result it is taken off, null where it is not known.
 */
export function expenseRows<C extends Period>({ data, columns, whole, before, after, share }: {
  data: Expenses | undefined; columns: C[]; /** The column adds up on screen. */ whole?: boolean;
  before: (c: C) => number | null; /** Names of the line that is left and, if there is one, of its running total. */ after: { label: string; tip: string; running?: string };
  /** Name of the row that compares it with `before`. */ share?: string;
}): Row<C>[] {
  const items = data?.items ?? [], paid = data?.paid ?? [], text = whole ? wholeMoney : money;
  const inside = new Map(columns.map(c => [c.month, paid.filter(p => p.day >= c.from && p.day <= c.to)]));
  const of = (pick: (id: number) => boolean) => (c: C) => { const list = inside.get(c.month)!.filter(p => pick(p.id)); return list.length ? -list.reduce((a, p) => a + p.amount, 0) : null; };
  const all = of(() => true), total = columns[columns.length - 1], amount = (f: (c: C) => number | null, tip?: (c: C) => ReactNode): Pick<Row<C>, "amount" | "cell" | "whole"> => ({
    amount: f, whole, cell: c => { const v = f(c), more = tip?.(c); return v == null ? <Dash /> : <Ltr className={tone(v)}>{more ? <span {...hover(() => more)}>{text(v)}</span> : text(v)}</Ltr>; },
  });
  const name = say("Operating expenses"), add = <Link href="/expenses" className="ms-1 text-xs font-normal text-primary hover:underline">{items.length ? say("Edit") : say("Add yours")}</Link>;
  const main: Row<C> = { key: "exp", part: true, label: name, look: <span>{name} {add}</span>, tip: say("What you pay to run your trading, from your own list: subscriptions, data, hardware, courses."), ...amount(all) };
  if (!paid.length) return [main];

  const size = (f: (c: C) => number | null) => Math.abs(f(total) ?? 0);
  const kinds = [...new Set(items.map(e => e.category))].map(k => ({ k, mine: items.filter(e => e.category === k) })).map(x => ({ ...x, v: of(id => x.mine.some(e => e.id === id)) })).filter(x => size(x.v) >= LEAST).sort((a, b) => size(b.v) - size(a.v));
  const days = (e: Expense) => (c: C) => { const list = inside.get(c.month)!.filter(p => p.id === e.id); return !list.length ? null : (
    <TipBox title={e.name} lines={[...list.slice(-6).map(p => ({ name: when(p.day + "T12:00:00", { day: "numeric", month: "short", year: "numeric" }), value: <Ltr>{text(p.amount)}</Ltr> })), ...(list.length > 6 ? [{ name: say("Payments"), value: <Ltr>{list.length}</Ltr> }] : [])]} />); };
  const left = (c: C) => { const v = before(c); return v == null ? null : v + (all(c) ?? 0); };
  let sum = 0;
  const running = new Map(columns.filter(c => c.month !== "total").map(c => [c.month, sum += left(c) ?? 0]));
  return [
    main,
    { key: "exp-n", of: "exp", under: "exp", unit: "count", label: say("Number of payments"), name: `${name} · ${say("Number of payments")}`, value: c => inside.get(c.month)!.length || null, cell: c => (inside.get(c.month)!.length ? <Ltr>{inside.get(c.month)!.length}</Ltr> : <Dash />) },
    ...(!share ? [] : [{ key: "exp-share", of: "exp", under: "exp", unit: "pct", label: share, name: `${name} · ${share}`, value: c => { const b = before(c), e = all(c); return b != null && e != null && b >= LEAST ? -e / b : null; },
      cell: c => { const b = before(c), e = all(c); return b != null && e != null && b >= LEAST ? <Ltr>{percent(Math.round((-e / b) * 100))}</Ltr> : <Dash />; } } as Row<C>]),
    ...kinds.flatMap(({ k, mine, v }): Row<C>[] => [
      { key: `exp-${k}`, of: "exp", label: say(CATEGORIES[k as Category]), name: `${name} · ${say(CATEGORIES[k as Category])}`, ...amount(v) },
      ...mine.map(e => ({ e, v: of(id => id === e.id) })).filter(x => size(x.v) >= LEAST).sort((a, b) => size(b.v) - size(a.v)).map(({ e, v: one }): Row<C> => ({
        key: `exp-${k}-${e.id}`, of: `exp-${k}`, label: e.name, name: `${name} · ${e.name}`, look: <Link href="/expenses" className="hover:text-primary hover:underline"><bdi>{e.name}</bdi> <span className="opacity-70">{say(REPEATS[e.repeats]).toLowerCase()}</span></Link>, ...amount(one, days(e)),
      })),
    ]),
    { key: "after", label: after.label, tip: after.tip, strong: true, ...amount(left) },
    ...(after.running ? [{ key: "afterRunning", label: after.running, tip: say("Each period is added to the ones before it, from the first one shown."), strong: true, running: true, ...amount(c => running.get(c.month) ?? left(c)) } as Row<C>] : []),
  ];
}
