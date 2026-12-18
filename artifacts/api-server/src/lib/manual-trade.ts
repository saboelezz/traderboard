import { z } from "zod";
import type { InsertTrade } from "@workspace/db";
import { readSymbol } from "./trade-file.ts";

/**
 * A trade typed in by the customer (POST and PUT /api/trades). It is saved the same way an
 * imported one is: "buy" or "sell", the amount in coins, and the result before fees, so every
 * page counts it with the same rules (trade-result.ts).
 */

const amount = z.number().finite().positive().max(1e12);
const moment = z.string().datetime({ offset: true });
/** Clocks differ a little; anything later than this is a typing mistake. */
const SLACK_MS = 5 * 60_000;
const EARLIEST = Date.UTC(2009, 0, 1);

/** Problem codes the site turns into words. */
export type ManualTradeProblem =
  | "symbol" | "future" | "tooOld" | "closeBeforeOpen" | "closeMissing" | "exitMissing"
  | "spotShort" | "spotLeverage" | "pnlOpen";

export const ManualTradeBody = z.object({
  exchange: z.enum(["binance", "bybit", "okx", "manual"]),
  market: z.enum(["spot", "futures"]),
  side: z.enum(["long", "short"]),
  symbol: z.string().trim().min(1).max(30),
  openedAt: moment,
  quantity: amount,
  entryPrice: amount,
  leverage: z.number().finite().min(1).max(500).default(1),
  closedAt: moment.nullable().default(null),
  exitPrice: amount.nullable().default(null),
  fees: z.number().finite().min(0).max(1e12).default(0),
  pnl: z.number().finite().min(-1e12).max(1e12).nullable().default(null),
  notes: z.string().trim().max(1000).nullable().default(null),
}).strict();

export type ManualTrade = z.infer<typeof ManualTradeBody>;

/** What is wrong with a trade that has the right shape, or an empty list. */
export function manualTradeProblems(t: ManualTrade, now: Date): ManualTradeProblem[] {
  const out: ManualTradeProblem[] = [];
  const opened = Date.parse(t.openedAt);
  const closed = t.closedAt ? Date.parse(t.closedAt) : null;
  const latest = now.getTime() + SLACK_MS;
  if (!/^[A-Za-z0-9][A-Za-z0-9._\-/ ]*$/.test(t.symbol) || !readSymbol(t.symbol, t.exchange, t.market)) out.push("symbol");
  if (opened > latest || (closed != null && closed > latest)) out.push("future");
  if (opened < EARLIEST) out.push("tooOld");
  if (closed != null && closed <= opened) out.push("closeBeforeOpen");
  if (t.exitPrice != null && closed == null) out.push("closeMissing");
  if (closed != null && t.exitPrice == null) out.push("exitMissing");
  if (t.market === "spot" && t.side === "short") out.push("spotShort");
  if (t.market === "spot" && t.leverage !== 1) out.push("spotLeverage");
  if (t.pnl != null && closed == null) out.push("pnlOpen");
  return out;
}

const round = (n: number) => Math.round(n * 1e8) / 1e8;

/** Result before fees, from the prices. */
export function priceResult(t: Pick<ManualTrade, "side" | "quantity" | "entryPrice" | "exitPrice">): number | null {
  if (t.exitPrice == null) return null;
  return round((t.side === "long" ? 1 : -1) * (t.exitPrice - t.entryPrice) * t.quantity);
}

/** The row to save. Call only when manualTradeProblems found nothing. */
export function manualTradeRow(t: ManualTrade, userId: string): InsertTrade {
  const s = readSymbol(t.symbol, t.exchange, t.market)!;
  const closed = t.closedAt != null;
  return {
    userId,
    exchange: t.exchange,
    instrumentType: t.market,
    asset: s.asset,
    symbol: s.symbol,
    direction: t.side === "long" ? "buy" : "sell",
    positionSize: t.quantity,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice,
    timestamp: new Date(t.openedAt),
    closedAt: closed ? new Date(t.closedAt!) : null,
    fees: t.fees,
    realizedPnl: closed ? (t.pnl ?? priceResult(t)) : null,
    leverage: t.leverage,
    marginUsed: t.leverage > 1 ? (t.entryPrice * t.quantity) / t.leverage : null,
    isOpen: !closed,
    remarks: t.notes || null,
    fundingRate: null, expiry: null, strikePrice: null, optionType: null,
    sourceKey: null,
  };
}
