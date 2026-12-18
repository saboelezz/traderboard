import { createHash } from "node:crypto";

/**
 * Turns single buys and sells ("fills", which is what exchanges export) into finished trades.
 *
 * A trade runs from the first fill that opens a position until the position is back to zero.
 * The cost is the running average price. If part of a position was closed, the closed part
 * is a finished trade and the rest stays open.
 *
 * All fills are kept, so the result depends only on the set of fills: files can overlap or
 * arrive in any order.
 */

export type Exchange = "binance" | "bybit" | "okx" | "manual";
export type Market = "spot" | "futures" | "options";

export interface Fill {
  key: string;
  exchange: Exchange;
  market: Market;
  symbol: string;
  asset: string;
  /** "long" or "short" for accounts that hold both at once, otherwise "". */
  positionSide: string;
  executedAt: Date;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  /** Fee in dollars. */
  fee: number;
  /** Part of a spot purchase taken as a fee in the coin itself. */
  feeInCoin: number;
  /** Profit stated by the exchange, before fees. Null when the source has none. */
  pnl: number | null;
  /** True when the source says this fill closes a position. */
  closes: boolean;
  leverage: number | null;
}

export interface TradeDraft {
  key: string;
  timestamp: Date;
  closedAt: Date | null;
  exchange: Exchange;
  instrumentType: Market;
  asset: string;
  symbol: string;
  direction: "buy" | "sell";
  positionSize: number;
  entryPrice: number;
  exitPrice: number | null;
  fees: number;
  realizedPnl: number | null;
  leverage: number;
  marginUsed: number | null;
  remarks: string | null;
  isOpen: boolean;
}

export const hash = (...parts: unknown[]) =>
  createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 24);

/** Same fill, same key, whether it came from a file or from the exchange directly. */
export function keyFills(fills: Omit<Fill, "key">[]): Fill[] {
  const seen = new Map<string, number>();
  return fills.map(f => {
    const base = hash(f.exchange, f.market, f.symbol, f.positionSide, Math.floor(f.executedAt.getTime() / 1000), f.side, f.quantity, f.price);
    const n = seen.get(base) ?? 0; // two identical fills in one source are two fills
    seen.set(base, n + 1);
    return { ...f, key: `${base}.${n}` };
  });
}

export const groupOf = (f: Pick<Fill, "exchange" | "market" | "symbol" | "positionSide">) =>
  `fill:${f.exchange}:${f.market}:${f.symbol}:${f.positionSide}:`;

interface Run {
  first: Fill;
  sign: 1 | -1;
  quantity: number;
  averageCost: number;
  largest: number;
  entered: number;
  entryFees: number;
  exited: number;
  exitValue: number;
  exitCost: number;
  exitFees: number;
  exchangePnl: number | null;
  lastExit: Date | null;
  leverage: number;
}

/** A closing fill whose opening is not in the data, though the exchange states its profit. */
interface LooseClose { first: Fill; last: Date; quantity: number; value: number; pnl: number; fees: number }

// Coins taken as fees and exchange step sizes leave crumbs behind after a full sale.
const SPOT_DUST = 0.005;
const EXACT = 1e-6;

export function buildRoundTrips(input: Fill[]): { trades: TradeDraft[]; unmatched: { fill: Fill; quantity: number }[] } {
  const groups = new Map<string, Fill[]>();
  for (const f of input) {
    const g = groupOf(f);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(f);
  }

  const trades: TradeDraft[] = [];
  const unmatched: { fill: Fill; quantity: number }[] = [];
  for (const [group, fills] of groups) buildGroup(group, fills, trades, unmatched);
  return { trades, unmatched };
}

function buildGroup(group: string, fills: Fill[], trades: TradeDraft[], unmatched: { fill: Fill; quantity: number }[]) {
  const spot = fills[0].market === "spot";
  const dust = spot ? SPOT_DUST : EXACT;
  const ordered = fills
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.executedAt.getTime() - b.f.executedAt.getTime()
      || (spot ? Number(a.f.side === "sell") - Number(b.f.side === "sell") : 0)
      || a.i - b.i)
    .map(x => x.f);

  let run: Run | null = null;
  let loose: LooseClose | null = null;

  const base = (f: Fill) => ({
    exchange: f.exchange, instrumentType: f.market, asset: f.asset, symbol: f.symbol, remarks: null,
  });

  const flushLoose = () => {
    if (!loose) return;
    const { first, quantity, value, pnl, fees } = loose;
    const exit = value / quantity;
    const long = first.side === "sell";
    const entry = long ? exit - pnl / quantity : exit + pnl / quantity;
    const leverage = first.leverage ?? 1;
    trades.push({
      ...base(first), key: `${group}${first.key}:close`,
      timestamp: first.executedAt, closedAt: null, // the opening time is unknown
      direction: long ? "buy" : "sell",
      positionSize: quantity, entryPrice: entry, exitPrice: exit, fees, realizedPnl: pnl,
      leverage, marginUsed: leverage > 1 ? (entry * quantity) / leverage : null, isOpen: false,
    });
    loose = null;
  };

  const finish = (r: Run, flat: boolean) => {
    const closedShare = flat ? 1 : r.entered > 0 ? r.exited / r.entered : 0;
    const shared = (entryPrice: number, size: number) => ({
      ...base(r.first), timestamp: r.first.executedAt,
      direction: r.sign > 0 ? "buy" as const : "sell" as const,
      leverage: r.leverage, marginUsed: r.leverage > 1 ? (entryPrice * size) / r.leverage : null,
    });
    if (r.exited > 0) {
      const entry = r.exitCost / r.exited;
      trades.push({
        ...shared(entry, r.exited), key: `${group}${r.first.key}`,
        closedAt: r.lastExit, positionSize: r.exited, entryPrice: entry, exitPrice: r.exitValue / r.exited,
        fees: r.exitFees + r.entryFees * closedShare,
        realizedPnl: r.exchangePnl ?? r.sign * (r.exitValue - r.exitCost), isOpen: false,
      });
    }
    if (!flat) {
      trades.push({
        ...shared(r.averageCost, r.quantity), key: `${group}${r.first.key}:open`,
        closedAt: null, positionSize: r.quantity, entryPrice: r.averageCost, exitPrice: null,
        fees: r.entryFees * (1 - closedShare), realizedPnl: null, isOpen: true,
      });
    }
  };

  const enter = (f: Fill, quantity: number, share: number) => {
    const sign = f.side === "buy" ? 1 : -1;
    const received = quantity - (spot ? f.feeInCoin * share : 0);
    if (!run) {
      run = {
        first: f, sign, quantity: 0, averageCost: 0, largest: 0, entered: 0, entryFees: 0,
        exited: 0, exitValue: 0, exitCost: 0, exitFees: 0, exchangePnl: 0, lastExit: null, leverage: f.leverage ?? 1,
      };
    }
    run.averageCost = (run.averageCost * run.quantity + f.price * received) / (run.quantity + received);
    run.quantity += received;
    run.entered += received;
    run.entryFees += f.fee * share;
    run.largest = Math.max(run.largest, run.quantity);
    run.leverage = Math.max(run.leverage, f.leverage ?? 1);
  };

  for (const f of ordered) {
    const sign = f.side === "buy" ? 1 : -1;

    if (!run) {
      const statedPnl = !spot && f.pnl != null && f.pnl !== 0;
      if (statedPnl) {
        const l = loose as LooseClose | null;
        if (l && l.first.side === f.side && f.executedAt.getTime() - l.last.getTime() <= 60_000) {
          l.last = f.executedAt; l.quantity += f.quantity; l.value += f.quantity * f.price; l.pnl += f.pnl!; l.fees += f.fee;
        } else {
          flushLoose();
          loose = { first: f, last: f.executedAt, quantity: f.quantity, value: f.quantity * f.price, pnl: f.pnl!, fees: f.fee };
        }
        continue;
      }
      flushLoose();
      if ((spot && f.side === "sell") || f.closes) { unmatched.push({ fill: f, quantity: f.quantity }); continue; }
      enter(f, f.quantity, 1);
      continue;
    }

    const r: Run = run;
    if (sign === r.sign) { enter(f, f.quantity, 1); continue; }

    const closing = Math.min(f.quantity, r.quantity);
    const share = closing / f.quantity;
    r.quantity -= closing;
    r.exited += closing;
    r.exitValue += closing * f.price;
    r.exitCost += closing * r.averageCost;
    r.exitFees += f.fee * share;
    r.exchangePnl = r.exchangePnl == null || f.pnl == null ? null : r.exchangePnl + f.pnl;
    r.lastExit = f.executedAt;

    if (r.quantity <= r.largest * dust) {
      finish(r, true);
      run = null;
    }
    const rest = f.quantity - closing;
    if (rest > r.largest * dust) {
      if (spot || f.closes) unmatched.push({ fill: f, quantity: rest });
      else enter(f, rest, rest / f.quantity); // one fill closed a long and opened a short, or the reverse
    }
  }
  flushLoose();
  if (run) finish(run, false);
}
