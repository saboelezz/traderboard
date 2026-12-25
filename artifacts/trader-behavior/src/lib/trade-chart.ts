/** The sums behind the price chart of one trade (components/TradeChart.tsx): what was held when, its result at any price, and scales. */
export interface Candle { t: number; o: number; h: number; l: number; c: number }
export interface Fill { at: number; side: string; quantity: number; price: number; fee: number; closes: boolean }
/** After one buy or sell: how much is held, at which average price, and the money already settled, after fees. */
export interface Held { at: number; size: number; price: number; banked: number }
export interface Extremes { bestPrice: number; bestAt: number; bestPnl: number; worstPrice: number; worstAt: number; worstPnl: number; inProfit: number | null }
export interface ChartData {
  pair: string | null; /** Which exchange the prices are from. */ place?: string | null; matches: boolean; interval: string; step: number; candles: Candle[]; start: number; end: number; sizes: string[];
  fills: Fill[]; held: Held[]; byFill: boolean; openAt: number; closeAt: number | null; entry: number; exit: number | null; long: boolean; extremes: Extremes | null;
}
export interface View { from: number; to: number }

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const SIZES: Record<string, number> = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "3d": 3 * DAY, "1w": 7 * DAY };

/** The smallest candle that shows the time in at most 180 candles. */
export const sizeFor = (span: number): string => Object.keys(SIZES).find(k => span / SIZES[k] <= 180) ?? "1w";

/** What was held at a moment; null before the trade. */
export function heldAt(held: Held[], at: number): Held | null {
  let found: Held | null = null;
  for (const h of held) { if (h.at > at) break; found = h; }
  return found;
}
/** The trade's result if the price is `price` at that moment, in dollars after fees. */
export function resultAt(held: Held[], at: number, price: number, long: boolean): number | null {
  const h = heldAt(held, at);
  return h && h.banked + (long ? price - h.price : h.price - price) * h.size;
}

/** Keeps a view inside the chart, never narrower than `least`. */
export function within(v: View, all: View, least: number): View {
  const span = Math.min(all.to - all.from, Math.max(least, v.to - v.from));
  const mid = (v.from + v.to) / 2, from = Math.min(all.to - span, Math.max(all.from, mid - span / 2));
  return { from, to: from + span };
}

/** Round numbers across a range, at most about `count` of them. */
export function priceTicks(low: number, high: number, count: number): number[] {
  const rough = (high - low) / count;
  if (!(rough > 0)) return [low];
  const base = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(m => m * base).find(s => s >= rough)!;
  const out: number[] = [];
  for (let n = Math.ceil(low / step); n * step <= high; n++) out.push(+(n * step).toPrecision(12));
  return out;
}

const STEPS = [MIN, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 4 * DAY, 7 * DAY, 14 * DAY];
export type TickKind = "time" | "day" | "month" | "year";
/** Moments on the clock or the calendar, in the reader's own time, with the kind of label each needs. */
export function timeTicks({ from, to }: View, count: number): { at: number; kind: TickKind }[] {
  const rough = (to - from) / count, step = STEPS.find(s => s >= rough), out: { at: number; kind: TickKind }[] = [], d = new Date(from);
  if (step && step < DAY) {
    d.setHours(0, 0, 0, 0);
    for (let day = d.getTime(); day <= to; day = d.setDate(d.getDate() + 1)) for (let at = day; at < day + DAY; at += step) if (at >= from && at <= to) out.push({ at, kind: at === day ? "day" : "time" });
  } else if (step) {
    d.setHours(0, 0, 0, 0);
    const days = step / DAY, skip = Math.round(d.getTime() / DAY) % days;
    for (d.setDate(d.getDate() - skip); d.getTime() <= to; d.setDate(d.getDate() + days)) if (d.getTime() >= from) out.push({ at: d.getTime(), kind: "day" });
  } else {
    const months = [1, 2, 3, 6, 12, 24].find(m => m * 30 * DAY >= rough) ?? 60;
    d.setHours(0, 0, 0, 0); d.setDate(1);
    for (d.setMonth(d.getMonth() - ((d.getFullYear() * 12 + d.getMonth()) % months)); d.getTime() <= to; d.setMonth(d.getMonth() + months)) if (d.getTime() >= from) out.push({ at: d.getTime(), kind: d.getMonth() === 0 ? "year" : "month" });
  }
  return out;
}

export interface Mark { side: string; at: number; price: number; quantity: number; fills: Fill[] }
/** Buys (or sells) that would sit on top of each other become one mark, at their average price and time. */
export function marks(fills: Fill[], apart: number): Mark[] {
  const out: Mark[] = [], last: Record<string, Mark> = {};
  for (const f of fills) {
    const m = last[f.side];
    if (m && f.at - m.fills[0].at < apart) {
      const q = m.quantity + f.quantity;
      m.price = (m.price * m.quantity + f.price * f.quantity) / q;
      m.at = (m.at * m.quantity + f.at * f.quantity) / q;
      m.quantity = q; m.fills.push(f);
    } else out.push(last[f.side] = { side: f.side, at: f.at, price: f.price, quantity: f.quantity, fills: [f] });
  }
  return out;
}

/** After the close: how far the price went, in percent, seen from the trade's side, and over how long. */
export function afterClose(d: Pick<ChartData, "candles" | "closeAt" | "exit" | "long" | "step">): { pct: number; over: number } | null {
  const last = d.candles[d.candles.length - 1];
  if (d.closeAt == null || !d.exit || !last || last.t <= d.closeAt) return null;
  return { pct: ((last.c - d.exit) / d.exit) * 100 * (d.long ? 1 : -1), over: last.t + d.step - d.closeAt };
}
