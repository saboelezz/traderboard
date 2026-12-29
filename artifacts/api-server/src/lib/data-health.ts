/**
 * The Source Health page: "Is my data complete and correct?" A check of the trader's own
 * trades, because every other page is only as good as them:
 *  - no_close_time: finished trades without a close time. Hold times, "trading again soon
 *    after a loss" and "holding losers" cannot be measured on them.
 *  - no_result: trades marked closed without a result. They are left out of every total.
 *  - no_fees: imported trades with no fees. Exchanges charge fees, so the result may look
 *    better than it was. Trades added by hand are not checked: the trader may know better.
 *  - duplicates: two trades with the same coin, side, size and entry price opened within a
 *    minute of each other, likely the same trade added twice (by hand and from a file).
 *  - stale_open: trades open for more than 30 days, which may have been closed already.
 *  - quiet_source: an exchange with no trades for 14 days while another has recent ones,
 *    which may mean a newer file was not imported.
 */

export interface HealthTrade {
  id: number;
  openedAt: Date;
  closedAt: Date | null;
  isOpen: boolean;
  realizedPnl: number | null;
  fees: number;
  exchange: string;
  market: string;
  symbol: string;
  direction: string;
  quantity: number;
  entryPrice: number;
  /** Null for trades added by hand. */
  sourceKey: string | null;
}

export type CheckId = "no_close_time" | "no_result" | "no_fees" | "duplicates" | "stale_open" | "quiet_source";
export const CHECK_ORDER: CheckId[] = ["no_result", "duplicates", "no_close_time", "no_fees", "stale_open", "quiet_source"];

export interface Example { id: number; openedAt: string; symbol: string; exchange: string; market: string }
export interface Check { id: CheckId; count: number; examples: Example[] }

export interface Source {
  exchange: string;
  market: string;
  trades: number;
  firstDay: string;
  lastDay: string;
  daysSinceLast: number;
  /** Trades from files, as opposed to added by hand. */
  imported: number;
}

export interface DataHealth {
  trades: number;
  finished: number;
  open: number;
  byHand: number;
  imported: number;
  sources: Source[];
  checks: Check[];
  /** Checks with something to look at. */
  issues: number;
}

export const STALE_DAYS = 30;
export const QUIET_DAYS = 14;
export const DUPLICATE_MS = 60_000;
export const EXAMPLES = 10;

const DAY_MS = 86_400_000;

const fromFills = (t: HealthTrade) => !!t.sourceKey?.startsWith("fill:");

export function dataHealth(trades: HealthTrade[], now: Date, dayOf: (d: Date) => string): DataHealth {
  const example = (t: HealthTrade): Example => ({ id: t.id, openedAt: t.openedAt.toISOString(), symbol: t.symbol, exchange: t.exchange, market: t.market });
  const check = (id: CheckId, ts: HealthTrade[]): Check => ({ id, count: ts.length, examples: ts.slice(-EXAMPLES).reverse().map(example) });
  const sorted = [...trades].sort((a, b) => +a.openedAt - +b.openedAt);
  const closed = sorted.filter(t => !t.isOpen);

  // Same trade twice: compare each trade with the ones opened just before it.
  const dupes: HealthTrade[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const t = sorted[i];
    for (let j = i - 1; j >= 0 && +t.openedAt - +sorted[j].openedAt <= DUPLICATE_MS; j--) {
      const o = sorted[j];
      if (o.symbol === t.symbol && o.direction === t.direction && o.quantity === t.quantity && o.entryPrice === t.entryPrice
        && !(o.sourceKey && t.sourceKey && o.sourceKey === t.sourceKey)
        // Both built from the exchange's own list of buys and sells, one after the other: two real trades.
        && !(fromFills(o) && fromFills(t) && o.exchange === t.exchange && o.closedAt && +o.closedAt <= +t.openedAt)) {
        dupes.push(t);
        break;
      }
    }
  }

  // Sources: an exchange and market, from first to last trade.
  const groups = new Map<string, HealthTrade[]>();
  for (const t of sorted) {
    if (t.exchange === "manual") continue;
    const k = `${t.exchange} ${t.market}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const today = dayOf(now);
  const daysSince = (day: string) => Math.round((Date.parse(today) - Date.parse(day)) / DAY_MS);
  const sources: Source[] = [...groups.values()].map(ts => {
    const lastDay = dayOf(ts[ts.length - 1].openedAt);
    return {
      exchange: ts[0].exchange, market: ts[0].market, trades: ts.length,
      firstDay: dayOf(ts[0].openedAt), lastDay, daysSinceLast: daysSince(lastDay),
      imported: ts.filter(t => t.sourceKey).length,
    };
  }).sort((a, b) => b.trades - a.trades);
  const newest = Math.min(...sources.map(s => s.daysSinceLast));
  const quiet = sources.length > 1
    ? sorted.filter(t => sources.some(s => s.daysSinceLast >= QUIET_DAYS && newest < QUIET_DAYS
      && s.exchange === t.exchange && s.market === t.market && dayOf(t.openedAt) === s.lastDay))
    : [];

  const checks: Check[] = [
    check("no_result", closed.filter(t => t.realizedPnl == null)),
    check("duplicates", dupes),
    check("no_close_time", closed.filter(t => t.realizedPnl != null && !t.closedAt)),
    // Many brokers on MetaTrader charge no commission: their fee is in the price.
    check("no_fees", closed.filter(t => t.realizedPnl != null && t.sourceKey && t.fees === 0 && t.exchange !== "metatrader")),
    check("stale_open", sorted.filter(t => t.isOpen && +now - +t.openedAt > STALE_DAYS * DAY_MS)),
    check("quiet_source", quiet),
  ];

  return {
    trades: trades.length,
    finished: closed.filter(t => t.realizedPnl != null).length,
    open: trades.filter(t => t.isOpen).length,
    byHand: trades.filter(t => !t.sourceKey).length,
    imported: trades.filter(t => t.sourceKey).length,
    sources,
    checks,
    issues: checks.filter(c => c.count > 0).length,
  };
}
