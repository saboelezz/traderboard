/** What each opening and closing of one trade cost (components/TradeCost.tsx). Money is in dollars. */
import type { Fill } from "./trade-chart";

export type FeeKind = "maker" | "taker" | "rebate";
/** Which trading fee an order paid, by its rate. The same rule as kind_of in api-python/traderboard/fee_parts.py. */
export function kindOf(market: string, symbol: string, amount: number, fee: number): FeeKind | null {
  if (fee < 0) return "rebate";
  if (market.toLowerCase() !== "futures" || !amount || !fee) return null;
  const rate = (fee / amount) * 100;
  if (/BUSD$/.test(symbol) && rate > 0.0126 && rate < 0.0175) return "taker";
  return rate <= 0.0202 ? "maker" : "taker";
}

/** One order: the pieces an exchange filled it in, at the same moment, counted together. `fee` is null when it is not known. */
export interface Part { at: number; opens: boolean; side: "buy" | "sell"; quantity: number; price: number; amount: number; fee: number | null; fills: number; /** Which trading fee it paid; "both" when its pieces differ, null when the rate does not tell. */ kind?: FeeKind | "both" | null }
export interface Cost {
  parts: Part[]; opening: Sum | null; closing: Sum | null;
  /** What the exchange took for a liquidation, apart from the orders. */
  liquidation: number;
  other: number;
  /** Some of these orders also belong to another trade; only this trade's share is counted. */
  shared: boolean;
}
export interface Sum { n: number; quantity: number; price: number; amount: number; fee: number | null }
export interface OneTrade { long: boolean; size: number; entry: number; exit: number | null; openAt: number; closeAt: number | null; fees: number; liquidated: boolean; inverse: boolean; market?: string; symbol?: string }

/** Pieces this close together are one order. */
const SAME_MOMENT = 1500;

function sum(parts: Part[]): Sum | null {
  if (!parts.length) return null;
  const add = (of: (p: Part) => number) => parts.reduce((s, p) => s + of(p), 0);
  const quantity = add(p => p.quantity), amount = add(p => p.amount);
  return { n: parts.length, quantity, amount, price: quantity ? amount / quantity : 0, fee: parts.some(p => p.fee == null) ? null : add(p => p.fee!) };
}

export function costOf(t: OneTrade, fills: Fill[]): Cost {
  const opensWith = t.long ? "buy" : "sell", closesWith = t.long ? "sell" : "buy";
  if (!fills.length) {
    const part = (at: number, opens: boolean, price: number): Part => ({ at, opens, side: opens ? opensWith : closesWith, quantity: t.size, price, amount: t.size * price, fee: null, fills: 1 });
    const parts = [part(t.openAt, true, t.entry), ...(t.closeAt != null && t.exit != null ? [part(t.closeAt, false, t.exit)] : [])];
    return { parts, opening: sum(parts.filter(p => p.opens)), closing: sum(parts.filter(p => !p.opens)), liquidation: 0, other: 0, shared: false };
  }
  // An order can be split between two trades: a coin bought once and sold in two goes is two trades. Contracts settled
  // in the coin are counted in dollars, as many of them are closed as were opened.
  const size = (f: Fill) => (t.inverse ? f.quantity * f.price : f.quantity), total = (side: string, of: (f: Fill) => number) => fills.reduce((s, f) => s + (f.side === side ? of(f) : 0), 0);
  const opened = total(opensWith, f => f.quantity), openShare = opened ? Math.min(1, t.size / opened) : 1;
  const closed = total(closesWith, size), closeShare = t.closeAt == null ? 0 : closed ? Math.min(1, (total(opensWith, size) * openShare) / closed) : 1;
  const parts: Part[] = [];
  let last = -Infinity;
  for (const f of fills) {
    const opens = f.side === opensWith, share = opens ? openShare : closeShare;
    if (!share) continue;
    const quantity = f.quantity * share, amount = quantity * f.price, fee = (f.fee ?? 0) * share, before = parts[parts.length - 1], kind = kindOf(t.market ?? "", t.symbol ?? "", amount, fee);
    if (before && before.opens === opens && f.at - last <= SAME_MOMENT) {
      before.quantity += quantity; before.amount += amount; before.fee! += fee; before.fills++;
      before.price = before.amount / before.quantity;
      if (before.kind !== kind) before.kind = before.kind && kind ? "both" : before.kind ?? kind;
    } else parts.push({ at: f.at, opens, side: opens ? opensWith : closesWith, quantity, price: f.price, amount, fee, fills: 1, kind });
    last = f.at;
  }
  const opening = sum(parts.filter(p => p.opens)), closing = sum(parts.filter(p => !p.opens));
  const rest = t.fees - (opening?.fee ?? 0) - (closing?.fee ?? 0), counts = rest > Math.max(0.01, t.fees * 0.02);
  return { parts, opening, closing, liquidation: counts && t.liquidated ? rest : 0, other: counts && !t.liquidated ? rest : 0, shared: openShare < 0.98 || (closeShare > 0 && closeShare < 0.98) };
}
