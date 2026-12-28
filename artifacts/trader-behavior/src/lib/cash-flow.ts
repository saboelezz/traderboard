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
  /** Left out while they are not loaded, or without any. */
  closed?: Closed;
}
/** A deposit, withdrawal or payment: `value` is below zero when money left. Days are UTC, as those of the balance are. */
export interface Entry { day: string; kind: string; who: string; coin: string; value: number }

/** The lines of the statement. */
export type CashKey = "start" | "joined" | "in" | "out" | "net" | "won" | "lost" | "fees" | "pnl" | "market" | "both" | "futures" | "price" | "cost" | "other" | "made" | "change" | "end" | "average" | "high" | "low" | "bought" | "sold" | "toFutures" | "toSpot";
/** What a line can be split by. */
export type Split = "account" | "reason" | "kind" | "who" | "coin";
export const SPLITS: Partial<Record<CashKey, Split[]>> = {
  start: ["account", "coin"], end: ["account", "coin"], in: ["kind", "who", "coin"], out: ["kind", "who", "coin"], net: ["kind", "coin"], won: ["coin"], lost: ["coin"], fees: ["coin"], pnl: ["coin"],
  futures: ["reason", "coin"], price: ["coin"], other: ["coin"], made: ["reason", "coin"], change: ["reason"], bought: ["coin"], sold: ["coin"],
};
const OF_FUTURES = ["result", "fee", "funding", "forced"] as const, OF_MADE = ["futures", "price", "cost", "other"] as const;

export const entriesOf = (c: { from: string; to: string }, entries: Entry[] | null) => entries && entries.filter(e => e.day >= c.from && e.day <= c.to);
/** `mine` are the entries of the column; null when the exchanges do not tell them. */
export function amountOf(c: CashColumn, k: CashKey, mine: Entry[] | null): number | null {
  const all = (of: (key: CashKey) => number | null, keys: readonly CashKey[]) => (c.known ? keys.reduce((a, x) => a + (of(x) ?? 0), 0) : null);
  switch (k) {
    case "in": case "out": return c.known ? c[k] : mine && mine.reduce((a, e) => a + (k === "in" ? Math.max(0, e.value) : Math.max(0, -e.value)), 0);
    case "net": { const a = amountOf(c, "in", mine), b = amountOf(c, "out", mine); return a == null || b == null ? null : a - b; }
    case "won": case "lost": case "fees": return c.closed ? c.closed[k] : null;
    case "pnl": return c.closed ? c.closed.net : null;
    // All the balance gained or lost beyond closed trades, so the two always add up to it.
    case "market": { const all = amountOf(c, "made", mine); return all == null || !c.closed ? null : all - c.closed.net; }
    case "both": { const a = amountOf(c, "net", mine); return a == null || !c.closed ? null : a + c.closed.net; }
    case "futures": return c.known ? OF_FUTURES.reduce((a, x) => a + (c[x] ?? 0), 0) : null;
    case "made": return all(x => amountOf(c, x, mine), OF_MADE);
    case "change": return c.known ? (c.in ?? 0) - (c.out ?? 0) + amountOf(c, "made", mine)! : null;
    case "bought": case "sold": return c.known ? c.coins.reduce((a, x) => a + (x[k] ?? 0), 0) : null;
    default: return c[k];
  }
}

/** One part of a line. `n` is how many entries it is, or how much of a coin. */
export interface Part { key: string; name?: string; v: number; n?: number }
const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
/** What a line is made of, unsorted. Coins or names that no record gives are not in it, so it can add up to less than the line. */
export function partsOf(c: CashColumn, k: CashKey, split: Split, mine: Entry[] | null): Part[] {
  const some = (parts: Part[]) => parts.filter(p => p.v);
  if (split === "account") return k === "start" || k === "end" ? some(c.accounts.map(a => ({ key: a.id, v: a[k] }))) : [];
  if (split === "reason") {
    if (!c.known) return [];
    if (k === "futures") return some(OF_FUTURES.map(x => ({ key: x, v: c[x] ?? 0 })));
    if (k === "made") return some(OF_MADE.map(x => ({ key: x, v: amountOf(c, x, mine) ?? 0 })));
    return some([{ key: "in", v: c.in ?? 0 }, { key: "out", v: -(c.out ?? 0) }, ...OF_MADE.map(x => ({ key: x, v: amountOf(c, x, mine) ?? 0 }))]);
  }
  if (k === "in" || k === "out" || k === "net") {
    const by = new Map<string, Part>();
    for (const e of mine ?? []) {
      if (!e.value || (k !== "net" && (e.value > 0) !== (k === "in"))) continue;
      const key = split === "who" ? plain(e.who) : e[split === "kind" ? "kind" : "coin"], p = by.get(key) ?? { key, name: split === "who" ? e.who : undefined, v: 0, n: 0 };
      p.v += k === "out" ? -e.value : e.value; p.n!++;
      by.set(key, p);
    }
    return [...by.values()];
  }
  if (k === "won" || k === "lost" || k === "fees") return some((c.closed?.coins ?? []).map(x => ({ key: x.coin, v: x[k] })));
  if (k === "pnl") return some((c.closed?.coins ?? []).map(x => ({ key: x.coin, v: x.won + x.lost + x.fees })));
  if (k === "made") return some(c.coins.map(x => ({ key: x.coin, v: (x.price ?? 0) + (x.futures ?? 0) })));
  if (k === "start" || k === "end") return some(c.coins.map(x => ({ key: x.coin, v: x[k] ?? 0, n: x[`${k}Amount`] ?? 0 })));
  return k === "futures" || k === "price" || k === "other" || k === "bought" || k === "sold" ? some(c.coins.map(x => ({ key: x.coin, v: x[k] ?? 0 }))) : [];
}
