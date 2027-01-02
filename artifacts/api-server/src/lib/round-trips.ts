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

export type Exchange = "binance" | "bybit" | "okx" | "bitget" | "kucoin" | "metatrader" | "manual";
export type Market = "spot" | "futures" | "options" | "margin";

export interface Fill {
  key: string;
  exchange: Exchange;
  market: Market;
  symbol: string;
  asset: string;
  /** "long" or "short" for accounts that hold both at once, "isolated" for isolated margin, otherwise "". */
  positionSide: string;
  executedAt: Date;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  /** Fee in dollars. */
  fee: number;
  /** Part of a spot or margin purchase taken as a fee in the coin itself. */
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
  /** The size in lots, for MetaTrader trades. */
  lots?: number | null;
  entryPrice: number;
  exitPrice: number | null;
  fees: number;
  realizedPnl: number | null;
  leverage: number;
  marginUsed: number | null;
  remarks: string | null;
  isOpen: boolean;
  /** Funding while it was open, in dollars: plus received, minus paid. Already part of `realizedPnl`. */
  funding?: number;
  /** The exchange closed it by force, fully or partly. */
  liquidated?: boolean;
  /** The coins left the account this way, without a sale (left-coins.ts). */
  leftTo?: string | null;
}

export const hash = (...parts: unknown[]) =>
  createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 24);

/** Same fill, same key, whether it came from a file or from the exchange directly. */
export function keyFills(fills: (Omit<Fill, "key"> & { /** The exchange's own price, when `price` was turned into dollars. */ keyPrice?: number })[]): Fill[] {
  const seen = new Map<string, number>();
  return fills.map(({ keyPrice, ...f }) => {
    const base = hash(f.exchange, f.market, f.symbol, f.positionSide, Math.floor(f.executedAt.getTime() / 1000), f.side, f.quantity, keyPrice ?? f.price);
    const n = seen.get(base) ?? 0; // two identical fills in one source are two fills
    seen.set(base, n + 1);
    return { ...f, key: `${base}.${n}` };
  });
}

export const groupOf = (f: Pick<Fill, "exchange" | "market" | "symbol" | "positionSide">) =>
  `fill:${f.exchange}:${f.market}:${f.symbol}:${f.positionSide}:`;

/**
 * COIN-M contracts (BTCUSD_PERP): their fills hold the amount in dollars. The average price of such a
 * position is the average of 1/price, and its size in coins is dollars divided by the price paid.
 */
export const isCoinContract = (exchange: string | null, symbol: string) => ["binance", "okx", "kucoin"].includes(exchange ?? "") && /USD_(PERP|\d{6})$/.test(symbol);

/** Where the coins went, for a "fill" that stands for coins leaving without a sale: "left:futures:…" (left-coins.ts). */
export const leftTo = (key: string) => (key.startsWith("left:") ? key.split(":")[1] : null);

/** Raise after correcting how fills become trades: the trades already stored are then built again. */
export const BUILD_RULES = 1;

interface Run {
  first: Fill;
  /** What was held after each fill that added to it. */
  steps: { fill: Fill; held: number }[];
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
  /** What left without a sale is a trade of its own, so the result of what was sold stays as it was. */
  left: { to: string; quantity: number; value: number; cost: number; last: Date } | null;
}

/** A closing fill whose opening is not in the data, though the exchange states its profit. */
interface LooseClose { first: Fill; last: Date; quantity: number; value: number; pnl: number; fees: number }

// Coins taken as fees and exchange step sizes leave crumbs behind after a full sale.
const SPOT_DUST = 0.005;
// On margin, interest is taken in the coin as well.
const MARGIN_DUST = 0.01;
const EXACT = 1e-6;
/**
 * Spot: coins bought long before and worth less than 1 part in 50 of what came later are left out. They
 * would make that purchase as old as themselves, and join trades that had ended.
 */
const CRUMB = 0.02, CRUMB_AGE = 30 * 86_400_000;

export function buildRoundTrips(input: Fill[]): { trades: TradeDraft[]; unmatched: { fill: Fill; quantity: number }[] } {
  const groups = new Map<string, Fill[]>();
  for (const f of input) {
    const g = groupOf(f);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(f);
  }

  const trades: TradeDraft[] = [];
  const unmatched: { fill: Fill; quantity: number }[] = [];
  for (const [group, fills] of groups) {
    if (!isCoinContract(fills[0].exchange, fills[0].symbol)) { buildGroup(group, fills, trades, unmatched); continue; }
    const from = trades.length, lost = unmatched.length, stated = fills.every(f => f.pnl !== null);
    buildGroup(group, fills.map(f => ({ ...f, price: 1 / f.price })), trades, unmatched);
    for (const t of trades.slice(from)) {
      const dollars = t.positionSize, sign = t.direction === "buy" ? 1 : -1;
      if (t.exitPrice !== null) t.exitPrice = 1 / t.exitPrice;
      // A close without its opening: the price paid follows from the profit.
      t.entryPrice = t.key.endsWith(":close") ? t.exitPrice! / (1 + (sign * t.realizedPnl!) / dollars) : 1 / t.entryPrice;
      t.positionSize = dollars / t.entryPrice;
      // KuCoin states no profit per trade. In coins it is dollars × (1/entry − 1/exit), here in dollars again.
      if (!stated && t.realizedPnl !== null && t.exitPrice !== null) t.realizedPnl = sign * dollars * (t.exitPrice / t.entryPrice - 1);
      t.marginUsed = t.leverage > 1 ? dollars / t.leverage : null;
    }
    for (const u of unmatched.slice(lost)) u.fill = { ...u.fill, price: 1 / u.fill.price };
  }
  return { trades, unmatched };
}

function buildGroup(group: string, fills: Fill[], trades: TradeDraft[], unmatched: { fill: Fill; quantity: number }[]) {
  const spot = fills[0].market === "spot";
  const margin = fills[0].market === "margin";
  const dust = spot ? SPOT_DUST : margin ? MARGIN_DUST : EXACT;
  const ordered = fills
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.executedAt.getTime() - b.f.executedAt.getTime()
      || (spot ? Number(a.f.side === "sell") - Number(b.f.side === "sell") : 0)
      || a.i - b.i)
    .map(x => x.f);
  // Older files give whole seconds only. A position closed and turned around in one second has its
  // closing part (the one with a profit or loss) first, or the profit would land on the next trade.
  if (!spot) for (let i = 0; i < ordered.length;) {
    let end = i + 1;
    while (end < ordered.length && ordered[end].executedAt.getTime() === ordered[i].executedAt.getTime()) end++;
    if (end - i > 1) for (const side of ["buy", "sell"]) {
      const slots: number[] = [];
      for (let n = i; n < end; n++) if (ordered[n].side === side) slots.push(n);
      const own = slots.map(n => ordered[n]).sort((a, b) => Number(!a.pnl) - Number(!b.pnl));
      slots.forEach((n, k) => { ordered[n] = own[k]; });
    }
    i = end;
  }

  const crumbs = new Set<Fill>(), from = trades.length, lost = unmatched.length;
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
    const real = spot ? r.steps.findIndex(s => s.held > r.largest * CRUMB) : 0;
    if (real > 0 && r.steps[real].fill.executedAt.getTime() - r.steps[real - 1].fill.executedAt.getTime() > CRUMB_AGE) r.steps.slice(0, real).forEach(s => crumbs.add(s.fill));
    const leftShare = r.left ? r.left.quantity / r.entered : 0;
    const closedShare = flat ? 1 - leftShare : r.entered > 0 ? r.exited / r.entered : 0;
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
    if (r.left) {
      const { to, quantity, value, cost, last } = r.left;
      trades.push({
        ...shared(cost / quantity, quantity), key: `${group}${r.first.key}:left`, leftTo: to,
        closedAt: last, positionSize: quantity, entryPrice: cost / quantity, exitPrice: value / quantity,
        fees: r.entryFees * leftShare, realizedPnl: value - cost, isOpen: false,
      });
    }
    if (!flat) {
      trades.push({
        ...shared(r.averageCost, r.quantity), key: `${group}${r.first.key}:open`,
        closedAt: null, positionSize: r.quantity, entryPrice: r.averageCost, exitPrice: null,
        fees: r.entryFees * (1 - closedShare - leftShare), realizedPnl: null, isOpen: true,
      });
    }
  };

  const enter = (f: Fill, quantity: number, share: number) => {
    const sign = f.side === "buy" ? 1 : -1;
    const received = quantity - (spot || margin ? f.feeInCoin * share : 0);
    if (!run) {
      run = {
        first: f, steps: [], sign, quantity: 0, averageCost: 0, largest: 0, entered: 0, entryFees: 0,
        exited: 0, exitValue: 0, exitCost: 0, exitFees: 0, exchangePnl: 0, lastExit: null, leverage: f.leverage ?? 1, left: null,
      };
    }
    run.averageCost = (run.averageCost * run.quantity + f.price * received) / (run.quantity + received);
    run.quantity += received;
    run.entered += received;
    run.entryFees += f.fee * share;
    run.largest = Math.max(run.largest, run.quantity);
    run.steps.push({ fill: f, held: run.quantity });
    run.leverage = Math.max(run.leverage, f.leverage ?? 1);
  };

  /**
   * Several fills of one second can close a position and turn it around. The one that did both has to come
   * last of those with a profit, or the profit of the others would be lost. It closed only a part, so its
   * profit is the smallest for its size and distance from the price paid.
   */
  const turnLast = (i: number, r: Run) => {
    const f = ordered[i], same: number[] = [];
    for (let n = i; n < ordered.length && ordered[n].executedAt.getTime() === f.executedAt.getTime(); n++) if (ordered[n].side === f.side && ordered[n].pnl) same.push(n);
    if (same.length < 2 || same.reduce((a, n) => a + ordered[n].quantity, 0) <= r.quantity * (1 + dust)) return;
    const closed = (x: Fill) => Math.abs(x.pnl! / (x.quantity * (x.price - r.averageCost || 1e-12)));
    const own = same.map(n => ordered[n]).sort((a, b) => closed(b) - closed(a));
    same.forEach((n, k) => { ordered[n] = own[k]; });
  };

  for (let i = 0; i < ordered.length; i++) {
    const held = run as Run | null;
    if (held && !spot && ordered[i].pnl && (ordered[i].side === "buy" ? 1 : -1) !== held.sign) turnLast(i, held);
    const f = ordered[i], sign = f.side === "buy" ? 1 : -1;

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

    // Buying back a margin short brings in less when the fee is taken from the coins.
    const size = f.quantity - (margin ? f.feeInCoin : 0);
    const closing = Math.min(size, r.quantity);
    const share = closing / size;
    r.quantity -= closing;
    const to = leftTo(f.key);
    if (to) {
      r.left = { to, quantity: (r.left?.quantity ?? 0) + closing, value: (r.left?.value ?? 0) + closing * f.price, cost: (r.left?.cost ?? 0) + closing * r.averageCost, last: f.executedAt };
    } else {
      r.exited += closing;
      r.exitValue += closing * f.price;
      r.exitCost += closing * r.averageCost;
      r.exitFees += f.fee * share;
      r.exchangePnl = r.exchangePnl == null || f.pnl == null ? null : r.exchangePnl + f.pnl;
      r.lastExit = f.executedAt;
      // Some exchanges tell the leverage only with the order that closes.
      r.leverage = Math.max(r.leverage, f.leverage ?? 1);
    }

    if (r.quantity <= r.largest * dust) {
      finish(r, true);
      run = null;
    }
    const rest = size - closing;
    if (rest > r.largest * dust) {
      if (spot || f.closes) unmatched.push({ fill: f, quantity: rest });
      else enter({ ...f, feeInCoin: 0 }, rest, rest / size); // one fill closed a long and opened a short, or the reverse
    }
  }
  flushLoose();
  if (run) finish(run, false);
  if (!crumbs.size) return;
  trades.length = from; unmatched.length = lost;
  buildGroup(group, fills.filter(f => !crumbs.has(f)), trades, unmatched);
}
