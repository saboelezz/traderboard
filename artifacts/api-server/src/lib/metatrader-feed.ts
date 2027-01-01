import { z } from "zod";
import type { Flow } from "./trade-flows.ts";
import { hash, type TradeDraft } from "./round-trips.ts";
import { BROKER_ZONE, mtKey, sizeLots, symbolOf } from "./metatrader-report.ts";
import { wallToUtc } from "./user-time.ts";

/**
 * Reads what the TraderBoard add-on inside a customer's MetaTrader sends (trader-behavior/public/metatrader/TraderBoard.mq5): the buys and
 * sells ("deals") of every position that changed, the deposits and withdrawals, and what is open right now. A position always
 * comes with all of its deals, so it can be worked out again from the start each time.
 *
 * Times are the broker's server time, in seconds. MetaTrader 4 has no deals: the add-on sends two for each closed order.
 */
const n = z.number().finite(), id = z.string().regex(/^\d{1,20}$/), time = z.number().int().min(0).max(4_102_444_800);
const Deal = z.tuple([
  id, time, z.number().int().min(0).max(30), z.number().int().min(0).max(3),
  z.string().max(64), n.min(0), n.min(0), n, n, n, n, id,
]);
export const FeedBody = z.object({
  v: z.literal(1), mt: z.union([z.literal(4), z.literal(5)]),
  login: id.refine(s => s !== "0"), currency: z.string().regex(/^[A-Za-z]{3,5}$/),
  /** The server's clock minus UTC, in seconds. MetaTrader 4 only knows it once a price has come in. */
  offset: z.number().int().optional(),
  balance: n, credit: n.default(0), equity: n,
  /** Position, time, type, entry, symbol, lots, price, profit, commission, swap, fee, deal. */
  deals: z.array(Deal).max(10_000).default([]),
  /** Position, price now, profit, swap. Left out while a long history is still being sent. */
  open: z.array(z.tuple([id, n.min(0), n, n])).max(2_000).optional(),
  /** What one lot earns when the price rises by 1, in the account's currency. */
  per: z.record(z.string().max(64), n).default({}),
  /** Everything up to this server time has now been sent. 0: more is coming, or nothing was sent. */
  until: time.default(0),
});
export type Feed = z.infer<typeof FeedBody>;

const BUY = 0, SELL = 1, BALANCE = 2, OUT = 1, OUT_BY = 3;
const NONE = 1e-7; // lots

interface Leg { side: 1 | -1; opened: number; closed: number; inLots: number; inWorth: number; inCosts: number; outLots: number; outWorth: number; costs: number; profit: number; swap: number }

/** One position's deals, in time order, as the trades they were. A netting account can turn a position the other way: that ends one trade and begins another. Null when its opening is missing. */
function legs(deals: Feed["deals"]): Leg[] | null {
  const out: Leg[] = [];
  let leg: Leg | null = null;
  for (const [, at, type, entry, , lots, price, profit, commission, swap, fee] of deals) {
    const side = type === BUY ? 1 : -1, cost = -(commission + fee);
    let left = lots;
    if (leg && leg.side !== side) {
      const part = Math.min(left, leg.inLots - leg.outLots);
      leg.outLots += part; leg.outWorth += part * price; leg.costs += cost * (part / lots); leg.profit += profit; leg.swap += swap; leg.closed = at;
      left -= part;
      if (leg.inLots - leg.outLots < NONE) leg = null;
    } else if (!leg && (entry === OUT || entry === OUT_BY)) return null;
    if (left < NONE) continue;
    if (!leg) out.push(leg = { side, opened: at, closed: at, inLots: 0, inWorth: 0, inCosts: 0, outLots: 0, outWorth: 0, costs: 0, profit: 0, swap: 0 });
    leg.inLots += left; leg.inWorth += left * price; leg.inCosts += cost * (left / lots);
    if (left === lots) { leg.profit += profit; leg.swap += swap; }
  }
  return out;
}

/** Most brokers keep GMT+2 in winter and GMT+3 in summer; others stay at one difference all year. */
export function serverZone(offset: number | undefined, now: number): string | number {
  if (offset === undefined || Math.abs(offset) > 14 * 3600) return BROKER_ZONE;
  const minutes = Math.round(offset / 900) * 15, usual = Math.round((now - wallToUtc(now, BROKER_ZONE)) / 60_000);
  // shortcut: in summer a broker that stays at GMT+3 looks like the usual ones, so its winter trades are an hour off; ask for the broker's zone if a customer notices
  return minutes === usual ? BROKER_ZONE : minutes;
}

export interface FeedTrades {
  /** Money still in the account's currency (metatrader-report.ts, inDollars). */
  trades: TradeDraft[];
  flows: (Omit<Flow, "coin" | "usd">)[];
  /** By the trade's key: the price now, and the result so far with swap, before fees. */
  open: Record<string, [number, number]>;
  /** Positions whose opening the broker no longer lists. */
  missing: number;
}

export function readFeed(f: Feed, now = Date.now()): FeedTrades {
  const zone = serverZone(f.offset, now), moment = (s: number) => new Date(wallToUtc(s * 1000, zone));
  const positions = new Map<string, Feed["deals"]>(), seen = new Set<string>(), out: FeedTrades = { trades: [], flows: [], open: {}, missing: 0 };
  for (const d of f.deals) {
    const same = `${d[11]}|${d[3]}`;
    if (seen.has(same)) continue;
    seen.add(same);
    if (d[2] === BUY || d[2] === SELL) {
      if (d[5] <= 0 || d[6] <= 0 || d[0] === "0") continue;
      const known = positions.get(d[0]);
      if (known) known.push(d); else positions.set(d[0], [d]);
      continue;
    }
    const amount = d[7] + d[8] + d[9] + d[10];
    if (!amount) continue;
    const money = d[2] === BALANCE;
    out.flows.push({
      key: "mt:" + hash(f.login, "money", d[11]), exchange: "metatrader", at: moment(d[1]), amount, symbol: null,
      // Credits, corrections and yearly charges change the balance too, but nobody paid them in or took them out.
      wallet: money ? "account" : "metatrader", kind: !money ? "other" : amount > 0 ? "deposit" : "withdrawal", via: money ? "bank" : "OTHER",
    });
  }
  const live = new Map(f.open?.map(o => [o[0], o])), rows: Parameters<typeof sizeLots>[0] = [];
  for (const [position, deals] of positions) {
    const order = (d: Feed["deals"][number]) => Number(d[11]);
    const found = legs(deals.sort((a, b) => a[1] - b[1] || order(a) - order(b)));
    if (!found) { out.missing++; continue; }
    const { symbol, asset } = symbolOf(deals[0][4]);
    found.forEach((leg, i) => {
      const key = mtKey(f.login, position) + (i ? `.${i}` : ""), rest = leg.inLots - leg.outLots, entryPrice = leg.inWorth / leg.inLots;
      const add = (isOpen: boolean, lots: number) => {
        const trade: TradeDraft = {
          key: isOpen ? key + ":open" : key, timestamp: moment(leg.opened), closedAt: isOpen ? null : moment(leg.closed),
          exchange: "metatrader", instrumentType: "futures", asset, symbol, direction: leg.side > 0 ? "buy" : "sell",
          positionSize: lots, lots, entryPrice, exitPrice: isOpen ? null : leg.outWorth / leg.outLots,
          // What opening cost is shared between the part that was closed and the part still open.
          fees: leg.inCosts * (lots / leg.inLots) + (isOpen ? 0 : leg.costs), realizedPnl: isOpen ? null : leg.profit + leg.swap,
          leverage: 1, marginUsed: null, remarks: `MT${f.mt} ticket ${position}`, isOpen,
        };
        out.trades.push(trade);
        const l = isOpen ? live.get(position) : undefined;
        rows.push({ trade, now: isOpen ? l?.[1] ?? null : trade.exitPrice, profit: isOpen ? l?.[2] ?? null : leg.profit });
      };
      if (leg.outLots > NONE) add(false, rest > NONE ? leg.outLots : leg.inLots);
      if (rest > NONE) add(true, rest);
    });
  }
  sizeLots(rows, new Map(Object.entries(f.per).map(([s, v]) => [symbolOf(s).symbol, v])));
  for (const [position, price, profit, swap] of f.open ?? []) out.open[mtKey(f.login, position) + ":open"] = [price, profit + swap];
  return out;
}
