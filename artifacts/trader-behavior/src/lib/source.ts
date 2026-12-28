import type { ExploreTrade } from "./explore.ts";
import { heldKey } from "./explore.ts";

/**
 * Where a number comes from: which trades are behind it and how it is worked out from them. Pure functions, so
 * components/SourcePanel.tsx can answer every click at once from one list of trades (GET /api/board/trades).
 */
/**
 * What a trade's fees were (api-python/traderboard/fee_parts.py). Taker, maker, rebate (below zero: paid back), other and
 * liquidation add up to the whole. `unknown`, in a sum, is what the trades without parts paid.
 */
export interface FeeParts { liquidation: number; taker: number; maker: number; rebate: number; other: number; unknown?: number }
export interface SourceTrade extends ExploreTrade { /** Null when only the whole fee is known. */ feeParts?: FeeParts | null; funding?: number | null; habits?: string[]; liquidated?: boolean; leverage?: number; entry?: number | null; size?: number | null; lots?: number | null }

export const HABITS = ["quick_after_loss", "bigger_after_loss", "held_losers", "late_night", "busy_days", "chasing", "lottery"];
/** The habit to write beside a trade. A liquidation has its sign beside the fees, so the trade's next habit is named instead. */
export const namedHabit = (t: { habit: string | null; habits?: string[] }): string | null =>
  t.habit === "liquidated" ? HABITS.find(h => t.habits?.includes(h)) ?? null : t.habit;

export type MeasureKey = "net" | "gross" | "won" | "lost" | "fees" | "habits" | "winRate" | "trades" | "days" | "perDay"
  | "avg" | "avgWin" | "avgLoss" | "avgWinNet" | "avgLossNet" | "avgFee" | "factor" | "feeShare" | "lossShare" | "netShare" | "wonTrades" | "lostTrades" | "netDay" | "avgGross" | FeeMeasure;
export type FeeMeasure = "feeTaker" | "feeMaker" | "feeRebate" | "feeOther" | "feeLiquidation" | "feeUnknown";
export type Unit = "money" | "pct" | "count" | "ratio";
/** Narrows the trades a number counts. `habit` is the trade's main one, "any" or "none"; `pattern` any it showed. */
export interface Where {
  /** `market` "derivatives" is everything but spot. */
  q?: string; symbol?: string; exchange?: string; market?: string; side?: string; habit?: string; pattern?: string; held?: string; weekday?: number; mood?: string;
  coin?: string; hour?: number;
  /** Above the first and up to the second; a spot trade has none, so it counts as 1. */
  leverage?: [number, number];
  /** Exactly these trades. */
  ids?: number[];
}
/** The dashboard's control row, without what was left empty. */
export const whereOf = (f: { q: string; exchange: string; market: string; side: string }): Where => Object.fromEntries(Object.entries({ q: f.q, exchange: f.exchange, market: f.market, side: f.side }).filter(([, v]) => v));
/** `about`: which trades these are, in words, when `where` alone does not say it. */
export interface SourceSpec { name: string; about?: string; measure: MeasureKey; from: string; to: string; where?: Where }

const between = (n: number, [least, most]: [number, number]) => n > least && n <= most;
/** "BTC/USDT", "btc-usdt" and "BTCUSDT" are one name, as api-python/traderboard/trades.py has it. */
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^10{3,}(?=[A-Z])/, "");
export function matches(t: SourceTrade, w: Where = {}): boolean {
  return (!w.q || plain(t.symbol).startsWith(plain(w.q))) && (!w.symbol || t.symbol === w.symbol)
    && (!w.exchange || t.exchange.toLowerCase() === w.exchange.toLowerCase()) && (!w.market || (w.market === "derivatives" ? t.market.toLowerCase() !== "spot" : t.market.toLowerCase() === w.market.toLowerCase()))
    && (!w.side || t.side === w.side) && (!w.habit || (w.habit === "any" ? !!t.habit : w.habit === "none" ? !t.habit : t.habit === w.habit))
    && (!w.pattern || !!t.habits?.includes(w.pattern)) && (!w.held || heldKey(t) === w.held)
    && (w.weekday == null || new Date(t.day + "T00:00:00Z").getUTCDay() === w.weekday) && (!w.mood || t.mood === w.mood)
    && (!w.coin || t.coin === w.coin) && (w.hour == null || new Date(t.at).getHours() === w.hour) && (!w.leverage || between(t.market.toLowerCase() === "spot" ? 1 : t.leverage ?? 1, w.leverage))
    && (!w.ids || w.ids.includes(t.id));
}

const sum = (ts: SourceTrade[], of: (t: SourceTrade) => number) => ts.reduce((a, t) => a + of(t), 0);
const won = (ts: SourceTrade[]) => ts.filter(t => t.gross > 0), lost = (ts: SourceTrade[]) => ts.filter(t => t.gross < 0);
const gross = (ts: SourceTrade[]) => sum(ts, t => t.gross), fees = (ts: SourceTrade[]) => sum(ts, t => t.fees), net = (ts: SourceTrade[]) => sum(ts, t => t.net);
const wins = (ts: SourceTrade[]) => ts.filter(t => t.net > 0).length, days = (ts: SourceTrade[]) => new Set(ts.map(t => t.day)).size;
const over = (a: number, b: number) => (b ? a / b : null);

/** One line of the sum that gives a number. */
export interface Line { op?: "+" | "−" | "×" | "÷" | "="; label: string; v: number | null; unit: Unit }
const line = (op: Line["op"], label: string, v: number | null, unit: Unit = "money"): Line => ({ op, label, v, unit });
const upToNet = (ts: SourceTrade[]): Line[] => [
  line(undefined, "Winning trades, before fees", gross(won(ts))), line("+", "Losing trades, before fees", gross(lost(ts))), line("+", "Fees paid", -fees(ts)), line("=", "After fees", net(ts)),
];

const FEE_PARTS: Record<FeeMeasure, { name: string; of: (t: SourceTrade) => number }> = {
  feeTaker: { name: "Taker fees", of: t => t.feeParts?.taker ?? 0 }, feeMaker: { name: "Maker fees", of: t => t.feeParts?.maker ?? 0 },
  feeRebate: { name: "Maker rebates", of: t => t.feeParts?.rebate ?? 0 }, feeOther: { name: "Other trading fees", of: t => t.feeParts?.other ?? 0 },
  feeLiquidation: { name: "Liquidation clearance fees", of: t => t.feeParts?.liquidation ?? 0 }, feeUnknown: { name: "Not split", of: t => (t.feeParts ? 0 : t.fees) },
};
export const isFeePart = (m: MeasureKey): m is FeeMeasure => m in FEE_PARTS;
/** The kinds of fees, which add up to the whole. */
export const FEE_KINDS: FeeMeasure[] = ["feeTaker", "feeMaker", "feeRebate", "feeOther", "feeLiquidation", "feeUnknown"];
/** Fees by their kind; without any parts, how many trades paid how much. */
function feeLines(ts: SourceTrade[]): Line[] {
  const parts = FEE_KINDS.map(k => ({ ...FEE_PARTS[k], v: sum(ts, FEE_PARTS[k].of) })).filter(p => Math.abs(p.v) > 0.00005);
  return parts.length && ts.some(t => t.feeParts) ? [...parts.map((p, i) => line(i ? "+" : undefined, p.name, -p.v)), line("=", "Fees paid", -fees(ts))]
    : [line(undefined, "Finished trades", ts.length, "count"), line("×", "Average fee", over(-fees(ts), ts.length)), line("=", "Fees paid", -fees(ts))];
}
const feePart = (m: FeeMeasure): Measure => {
  const { name, of } = FEE_PARTS[m], mine = (ts: SourceTrade[]) => sum(ts, of);
  return { unit: "money", adds: true, only: ts => ts.filter(t => of(t) !== 0), of: ts => -mine(ts), lines: ts => [line(undefined, "Trades that paid it", ts.length, "count"), line("×", "Average fee", over(-mine(ts), ts.length)), line("=", name, -mine(ts))] };
};

const sides = (name: string) => (ts: SourceTrade[]): Line[] => { const long = ts.filter(t => t.side === "long").length; return [line(undefined, "Long", long, "count"), line("+", "Short", ts.length - long, "count"), line("=", name, ts.length, "count")]; };

interface Measure {
  unit: Unit;
  /** The trades that count for it. */
  only?: (ts: SourceTrade[]) => SourceTrade[];
  of: (ts: SourceTrade[]) => number | null;
  lines: (ts: SourceTrade[]) => Line[];
  /** The parts add up to the whole. */
  adds?: boolean;
  /** Which of a trade's own amounts it counts; its result after fees unless said. */
  key?: "gross" | "fees";
  /** The breakdown to open with, when it is not the coins. */
  by?: "habit";
}
const habitual = (ts: SourceTrade[]) => ts.filter(t => t.habit);
export const MEASURES: Record<MeasureKey, Measure> = {
  net: { unit: "money", adds: true, of: net, lines: upToNet },
  gross: { unit: "money", adds: true, of: gross, key: "gross", lines: ts => [line(undefined, "Winning trades", gross(won(ts))), line("+", "Losing trades", gross(lost(ts))), line("=", "Before fees", gross(ts))] },
  won: { unit: "money", adds: true, only: won, of: gross, key: "gross", lines: ts => [line(undefined, "Winning trades", ts.length, "count"), line("×", "Average, before fees", over(gross(ts), ts.length)), line("=", "Won, before fees", gross(ts))] },
  lost: { unit: "money", adds: true, only: lost, of: gross, key: "gross", lines: ts => [line(undefined, "Losing trades", ts.length, "count"), line("×", "Average, before fees", over(gross(ts), ts.length)), line("=", "Lost, before fees", gross(ts))] },
  fees: { unit: "money", adds: true, of: ts => -fees(ts), key: "fees", lines: feeLines },
  feeTaker: feePart("feeTaker"), feeMaker: feePart("feeMaker"), feeRebate: feePart("feeRebate"), feeOther: feePart("feeOther"), feeLiquidation: feePart("feeLiquidation"), feeUnknown: feePart("feeUnknown"),
  habits: { unit: "money", adds: true, by: "habit", only: habitual, of: ts => (ts.length ? net(ts) : null), lines: upToNet },
  winRate: { unit: "pct", of: ts => over(wins(ts), ts.length), lines: ts => [line(undefined, "Trades that made money after fees", wins(ts), "count"), line("÷", "Finished trades", ts.length, "count"), line("=", "Win rate", over(wins(ts), ts.length), "pct")] },
  trades: { unit: "count", adds: true, of: ts => ts.length, lines: ts => [line(undefined, "Made money", wins(ts), "count"), line("+", "Lost money or broke even", ts.length - wins(ts), "count"), line("=", "Finished trades", ts.length, "count")] },
  wonTrades: { unit: "count", adds: true, only: won, of: ts => ts.length, lines: sides("Winning trades") }, lostTrades: { unit: "count", adds: true, only: lost, of: ts => ts.length, lines: sides("Losing trades") },
  days: { unit: "count", of: days, lines: ts => [line(undefined, "Finished trades", ts.length, "count"), line("÷", "Trades on a trading day, on average", over(ts.length, days(ts)), "ratio"), line("=", "Days with a finished trade", days(ts), "count")] },
  perDay: { unit: "ratio", of: ts => over(ts.length, days(ts)), lines: ts => [line(undefined, "Finished trades", ts.length, "count"), line("÷", "Days with a finished trade", days(ts), "count"), line("=", "Trades a day", over(ts.length, days(ts)), "ratio")] },
  avg: { unit: "money", of: ts => over(net(ts), ts.length), lines: ts => [line(undefined, "Result after fees", net(ts)), line("÷", "Finished trades", ts.length, "count"), line("=", "Average trade", over(net(ts), ts.length))] },
  avgGross: { unit: "money", of: ts => over(gross(ts), ts.length), key: "gross", lines: ts => [line(undefined, "Before fees", gross(ts)), line("÷", "Finished trades", ts.length, "count"), line("=", "Average trade, before fees", over(gross(ts), ts.length))] },
  avgWin: { unit: "money", only: won, of: ts => over(gross(ts), ts.length), key: "gross", lines: ts => [line(undefined, "Won, before fees", gross(ts)), line("÷", "Winning trades", ts.length, "count"), line("=", "Average win", over(gross(ts), ts.length))] },
  avgLoss: { unit: "money", only: lost, of: ts => over(gross(ts), ts.length), key: "gross", lines: ts => [line(undefined, "Lost, before fees", gross(ts)), line("÷", "Losing trades", ts.length, "count"), line("=", "Average loss", over(gross(ts), ts.length))] },
  avgWinNet: { unit: "money", only: ts => ts.filter(t => t.net > 0), of: ts => over(net(ts), ts.length), lines: ts => [line(undefined, "Made, after fees", net(ts)), line("÷", "Trades that made money", ts.length, "count"), line("=", "Average win", over(net(ts), ts.length))] },
  avgLossNet: { unit: "money", only: ts => ts.filter(t => t.net <= 0), of: ts => over(net(ts), ts.length), lines: ts => [line(undefined, "Lost, after fees", net(ts)), line("÷", "Trades that lost money", ts.length, "count"), line("=", "Average loss", over(net(ts), ts.length))] },
  avgFee: { unit: "money", of: ts => over(-fees(ts), ts.length), key: "fees", lines: ts => [line(undefined, "Fees paid", -fees(ts)), line("÷", "Finished trades", ts.length, "count"), line("=", "Average fee", over(-fees(ts), ts.length))] },
  factor: { unit: "ratio", of: ts => over(gross(won(ts)), -gross(lost(ts))), key: "gross", lines: ts => [line(undefined, "Won, before fees", gross(won(ts))), line("÷", "Lost, before fees", gross(lost(ts))), line("=", "Profit factor", over(gross(won(ts)), -gross(lost(ts))), "ratio")] },
  feeShare: { unit: "pct", of: ts => over(fees(ts), gross(won(ts))), key: "fees", lines: ts => [line(undefined, "Fees paid", -fees(ts)), line("÷", "Won, before fees", gross(won(ts))), line("=", "Share of what you won", over(fees(ts), gross(won(ts))), "pct")] },
  lossShare: { unit: "pct", of: ts => over(-gross(lost(ts)), gross(won(ts))), key: "gross", lines: ts => [line(undefined, "Lost, before fees", gross(lost(ts))), line("÷", "Won, before fees", gross(won(ts))), line("=", "Share of what you won", over(-gross(lost(ts)), gross(won(ts))), "pct")] },
  netShare: { unit: "pct", of: ts => over(net(ts), gross(won(ts))), lines: ts => [line(undefined, "Result after fees", net(ts)), line("÷", "Won, before fees", gross(won(ts))), line("=", "Share of what you won", over(net(ts), gross(won(ts))), "pct")] },
  netDay: { unit: "money", of: ts => over(net(ts), days(ts)), lines: ts => [line(undefined, "Result after fees", net(ts)), line("÷", "Days with a finished trade", days(ts), "count"), line("=", "Average day", over(net(ts), days(ts)))] },
};

/** The trades behind a number, from those of its dates. */
export function behind(s: SourceSpec, trades: SourceTrade[]): SourceTrade[] {
  const mine = trades.filter(t => t.day >= s.from && t.day <= s.to && matches(t, s.where));
  return MEASURES[s.measure].only?.(mine) ?? mine;
}
/** The trade that made or lost the most, after fees. */
export const topTrade = <T extends SourceTrade>(trades: T[], where: Where | undefined, way: "best" | "worst"): T | null =>
  trades.filter(t => matches(t, where)).reduce<T | null>((a, t) => (!a || (way === "best" ? t.net > a.net : t.net < a.net) ? t : a), null);
/** What one trade adds to it. Fees are money paid. */
export const partOf = (m: MeasureKey, t: SourceTrade): number => { if (isFeePart(m)) return -FEE_PARTS[m].of(t); const k = MEASURES[m].key; return k === "fees" ? -t.fees : t[k ?? "net"]; };
/** Every trade pulls it the same way, so a group has a share of the whole. */
export const hasShares = (m: MeasureKey): boolean => m === "won" || m === "lost" || m === "fees" || m === "trades" || m === "wonTrades" || m === "lostTrades" || isFeePart(m);

/** Where each group of trades came from: one row for an exchange's market. */
export interface Origin { exchange: string; market: string; trades: number; first: string; last: string }
export function origins(ts: SourceTrade[]): Origin[] {
  const by = new Map<string, Origin>();
  for (const t of ts) {
    const key = `${t.exchange}|${t.market}`, o = by.get(key);
    if (!o) by.set(key, { exchange: t.exchange, market: t.market.toLowerCase(), trades: 1, first: t.day, last: t.day });
    else { o.trades++; if (t.day < o.first) o.first = t.day; if (t.day > o.last) o.last = t.day; }
  }
  return [...by.values()].sort((a, b) => b.trades - a.trades);
}

/** The Trades page with the same trades, or null when it has no filter for them. */
export function tradesLink(s: SourceSpec, picks: Partial<Record<string, string[]>> = {}): string | null {
  const w = { ...s.where }, p = new URLSearchParams({ from: s.from, to: s.to });
  if (w.habit || w.pattern || w.weekday != null || w.hour != null || w.leverage || w.ids || w.market === "derivatives") return null;
  if (w.coin) w.q = w.coin;
  for (const [dim, list] of Object.entries(picks)) {
    if (!list?.length) continue;
    if (list.length > 1 || !["coin", "exchange", "market", "side", "held"].includes(dim) || !list[0]) return null;
    if (dim === "coin") w.q = list[0]; else (w as Record<string, string>)[dim] = list[0];
  }
  for (const [k, v] of Object.entries({ asset: w.q, symbol: w.symbol, exchange: w.exchange, market: w.market, side: w.side, held: w.held })) if (v) p.set(k, String(v));
  return `/trades?${p}`;
}
