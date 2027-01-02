import type { BalanceDay } from "@/components/Balance";

/** How the money in the accounts moved: what was there, what came in and went out, what trading and prices did, what is there now. */
type Gains = Pick<BalanceDay, "futures" | "price" | "costs" | "other">;
export const gainOf = (d: Gains) => d.futures + d.price + d.costs + d.other;
/** start + in - out + futures + price + costs + other = end. */
export interface Span { key: string; start: number; in: number; out: number; futures: number; price: number; costs: number; other: number; end: number }

/** The days put together by the key of each, oldest first. */
export function spansOf(days: BalanceDay[], keyOf: (day: string) => string): Span[] {
  const list: Span[] = [];
  days.forEach((d, i) => {
    const key = keyOf(d.day), before = d.total - gainOf(d) - d.in + d.out;
    let m = list[list.length - 1];
    if (m?.key !== key) list.push(m = { key, start: before, in: 0, out: 0, futures: 0, price: 0, costs: 0, other: 0, end: 0 });
    // Money of a wallet that was read for the first time was there before.
    else if (i) m.start += before - days[i - 1].total;
    for (const k of ["in", "out", "futures", "price", "costs", "other"] as const) m[k] += d[k];
    m.end = d.total;
  });
  return list;
}

// ---- The Cash Flow page: GET /api/cash-flow (api-python/traderboard/cash_flow.py) with the entries of GET /api/payments ----

/** One coin in one column. What is not named stood still. */
export interface CashCoin { coin: string; start?: number; startAmount?: number; end?: number; endAmount?: number; price?: number; futures?: number; in?: number; out?: number; bought?: number; sold?: number; other?: number }
/** The closed trades of a column, the same as on Profit & Loss, so both statements say one result. `lost` and `fees` are below zero; the three add up to `net`. */
export interface Closed { won: number; lost: number; fees: number; net: number; coins: { coin: string; won: number; lost: number; fees: number }[] }
/** start + joined + in - out + result + fee + funding + forced + cost + price + other = end. Null is what is not known. */
export interface CashColumn {
  month: string; from: string; to: string; partial: boolean; cut?: boolean;
  /** The balance was known before the period began, so all of it is. */
  known: boolean;
  start: number | null; joined: number | null; end: number | null; in: number | null; out: number | null;
  result: number | null; fee: number | null; funding: number | null; forced: number | null; cost: number | null; price: number | null; other: number | null;
  high: number | null; low: number | null; average: number | null; toFutures: number | null; toSpot: number | null;
  accounts: { id: string; start: number; end: number }[]; coins: CashCoin[];
  /** Left out while they are not loaded. */
  closed?: Closed;
}
/** A deposit, withdrawal or payment: `value` is below zero when money left. Days are UTC, as those of the balance are. */
export interface Entry { day: string; kind: string; who: string; coin: string; value: number }

/** The lines of the statement. Money that left is below zero, so a column is added from the top down. */
export type CashKey = "start" | "joined" | "in" | "out" | "net" | "won" | "lost" | "fees" | "pnl" | "market" | "other" | "change" | "end" | "both";
/** What a line can be split by. */
export type Split = "account" | "kind" | "coin";
export const SPLITS: Partial<Record<CashKey, Split[]>> = { start: ["account", "coin"], in: ["kind", "coin"], out: ["kind", "coin"], won: ["coin"], lost: ["coin"], fees: ["coin"], pnl: ["coin"], end: ["account", "coin"] };
const OF_TRADING = ["result", "fee", "funding", "forced", "cost", "price"] as const, traded = (c: CashColumn) => OF_TRADING.reduce((a, x) => a + (c[x] ?? 0), 0);

export const entriesOf = (c: { from: string; to: string }, entries: Entry[] | null) => entries && entries.filter(e => e.day >= c.from && e.day <= c.to);
/** start + joined + change = end, and change = net + pnl + market + other. `mine` are the entries of the column; null when the exchanges do not tell them. */
export function amountOf(c: CashColumn, k: CashKey, mine: Entry[] | null): number | null {
  switch (k) {
    case "in": return c.known ? c.in : mine && mine.reduce((a, e) => a + Math.max(0, e.value), 0);
    case "out": return c.known ? 0 - (c.out ?? 0) : mine && mine.reduce((a, e) => a + Math.min(0, e.value), 0);
    case "net": { const a = amountOf(c, "in", mine), b = amountOf(c, "out", mine); return a == null || b == null ? null : a + b; }
    case "won": case "lost": case "fees": return c.closed ? c.closed[k] : null;
    case "pnl": return c.closed ? c.closed.net : null;
    // All that trading and prices did to the balance beyond the closed trades. A trade counts in the period it was opened, as in Profit & Loss, so one that closed in a later period evens out here.
    case "market": return c.known && c.closed ? traded(c) - c.closed.net : null;
    case "change": return c.known ? (c.in ?? 0) - (c.out ?? 0) + traded(c) + (c.other ?? 0) : null;
    // Where no balance is known, this is as near as the records come to how it changed.
    case "both": { const a = amountOf(c, "net", mine); return a == null || !c.closed ? null : a + c.closed.net; }
    default: return c[k];
  }
}

/** One part of a line. */
export interface Part { key: string; v: number }
/** What a line is made of, unsorted. Coins that no record gives are not in it, so it can add up to less than the line. */
export function partsOf(c: CashColumn, k: CashKey, split: Split, mine: Entry[] | null): Part[] {
  const some = (parts: Part[]) => parts.filter(p => p.v);
  if (split === "account") return k === "start" || k === "end" ? some(c.accounts.map(a => ({ key: a.id, v: a[k] }))) : [];
  if (k === "in" || k === "out") {
    const by = new Map<string, number>();
    for (const e of mine ?? []) if (e.value && (e.value > 0) === (k === "in")) by.set(e[split], (by.get(e[split]) ?? 0) + e.value);
    return [...by].map(([key, v]) => ({ key, v }));
  }
  if (k === "won" || k === "lost" || k === "fees") return some((c.closed?.coins ?? []).map(x => ({ key: x.coin, v: x[k] })));
  if (k === "pnl") return some((c.closed?.coins ?? []).map(x => ({ key: x.coin, v: x.won + x.lost + x.fees })));
  return k === "start" || k === "end" ? some(c.coins.map(x => ({ key: x.coin, v: x[k] ?? 0 }))) : [];
}
