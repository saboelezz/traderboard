import type { FlowInfo } from "@workspace/db";
import type { TradeDraft } from "./round-trips.ts";

/**
 * Money that moved without a trade: deposits, withdrawals, moves into and out of the futures wallets,
 * funding, and what a liquidation cost. Funding and liquidations belong to the trade that was open at
 * that moment, so they are added to it here; the rest is shown on the Balance view.
 */
export type FlowKind = "deposit" | "withdrawal" | "transfer" | "funding" | "liquidation_fee" | "liquidation" | "adl" | "other";
export interface Flow {
  key: string;
  exchange: string;
  /** "usdm" or "coinm" for the futures wallets, "account" for money entering or leaving Binance. */
  wallet: string;
  at: Date;
  kind: FlowKind;
  /** How: crypto, bank, card, p2p, pay; or Binance's own name for a futures entry. */
  via: string;
  coin: string;
  /** Plus came in, minus went out. */
  amount: number;
  /** The same in dollars at that hour. Null when no price was found. */
  usd: number | null;
  symbol: string | null;
  info?: FlowInfo | null;
}

const BEFORE = 2_000;
/** A liquidation's own record can be a little later than its last fill. */
const AFTER = 120_000;

/** Adds each symbol's funding and liquidations to its trades. Changes the drafts. */
export function applyFlows(trades: TradeDraft[], flows: Pick<Flow, "at" | "kind" | "usd" | "symbol">[]): void {
  const bySymbol = new Map<string, TradeDraft[]>();
  for (const t of trades) {
    t.funding = 0; t.liquidated = false;
    if (t.instrumentType === "futures") bySymbol.set(t.symbol, [...(bySymbol.get(t.symbol) ?? []), t]);
  }
  const end = (t: TradeDraft) => (t.isOpen ? Infinity : (t.closedAt ?? t.timestamp).getTime());
  const cost = (t: TradeDraft) => t.positionSize * t.entryPrice;
  for (const f of flows) {
    const at = f.at.getTime(), mine = bySymbol.get(f.symbol ?? "") ?? [];
    const open = mine.filter(t => t.timestamp.getTime() - BEFORE <= at && at <= end(t) + BEFORE);
    if (f.kind === "funding") {
      // Long and short held at once, or one part already closed: shared by size.
      const all = open.reduce((a, t) => a + cost(t), 0);
      if (f.usd && all > 0) for (const t of open) t.funding! += f.usd * (cost(t) / all);
    } else if (f.kind === "liquidation" || f.kind === "liquidation_fee") {
      const ended = mine.filter(t => !t.isOpen && Math.abs(end(t) - at) <= AFTER).sort((a, b) => Math.abs(end(a) - at) - Math.abs(end(b) - at))[0];
      const hit = ended ?? open[0];
      if (!hit) continue;
      hit.liquidated = true;
      if (f.kind === "liquidation_fee") hit.fees -= f.usd ?? 0;
    }
  }
  for (const t of trades) if (t.realizedPnl !== null) t.realizedPnl += t.funding!;
}
