/**
 * How many units of a display currency one US dollar buys, day by day, so trade results can be
 * shown in riyals, euros, bitcoin or gold as well as dollars. Each trade is converted at its own
 * day's rate, as accounting does for foreign-currency transactions (IAS 21: rate at the
 * transaction date), so a past gain keeps the value it had when it was made.
 *
 * Pegged currencies (SAR, AED, QAR and others) use their fixed rate. The others come from Binance's public daily
 * candles, which need no key: BTC, ETH, EUR, TRY, BRL against USDT, and gold through PAXG (one
 * token is backed by one troy ounce). Money Binance doesn't trade (KWD, EGP, GBP) has only the rates central banks
 * publish. USDT is treated as one dollar. When Binance doesn't answer,
 * other exchanges and the central banks' published rates stand in (more-prices.ts). Set
 * COIN_PRICES=off to never ask anybody (for example, offline tests); then only USD and the pegged
 * currencies work.
 */
import { otherCandles, publishedRates } from "./more-prices.ts";

export interface Currency {
  code: string;
  /** Fixed units per dollar, for pegged currencies. */
  peg?: number;
  /** Binance pair and whether its price is dollars per unit (true) or units per dollar (false). */
  pair?: string;
  usdPerUnit?: boolean;
  /** Units in one of what the pair prices: grams in a troy ounce. */
  smaller?: number;
  /** No exchange trades it: only central banks give its rate. */
  published?: boolean;
  decimals: number;
}

export const CURRENCIES: Currency[] = [
  { code: "USD", peg: 1, decimals: 2 },
  { code: "SAR", peg: 3.75, decimals: 2 },
  { code: "AED", peg: 3.6725, decimals: 2 },
  { code: "QAR", peg: 3.64, decimals: 2 },
  { code: "BHD", peg: 0.376, decimals: 3 },
  { code: "OMR", peg: 0.3845, decimals: 3 },
  { code: "JOD", peg: 0.709, decimals: 3 },
  { code: "EUR", pair: "EURUSDT", usdPerUnit: true, decimals: 2 },
  { code: "TRY", pair: "USDTTRY", usdPerUnit: false, decimals: 2 },
  { code: "BRL", pair: "USDTBRL", usdPerUnit: false, decimals: 2 },
  { code: "BTC", pair: "BTCUSDT", usdPerUnit: true, decimals: 6 },
  { code: "ETH", pair: "ETHUSDT", usdPerUnit: true, decimals: 5 },
  { code: "BNB", pair: "BNBUSDT", usdPerUnit: true, decimals: 5 },
  { code: "SOL", pair: "SOLUSDT", usdPerUnit: true, decimals: 4 },
  { code: "XAU", pair: "PAXGUSDT", usdPerUnit: true, decimals: 4 },
  { code: "GAU", pair: "PAXGUSDT", usdPerUnit: true, smaller: 31.1034768, decimals: 3 },
  // Only central banks publish these; "pair" is the code itself.
  ...["EGP", "MAD", "DZD", "GBP", "CHF", "CAD", "AUD", "CNY", "INR", "PKR", "MYR", "SGD", "RUB", "KZT", "AZN", "SEK", "MXN", "ZAR"].map(code => ({ code, pair: code, usdPerUnit: false, published: true, decimals: 2 })),
  ...["KWD", "TND"].map(code => ({ code, pair: code, usdPerUnit: false, published: true, decimals: 3 })),
  ...["JPY", "KRW", "IDR", "IQD"].map(code => ({ code, pair: code, usdPerUnit: false, published: true, decimals: 0 })),
];

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Day (UTC, YYYY-MM-DD) to units per dollar, from Binance daily closes. Kept for an hour per pair. */
type Loader = (pair: string, fromMs: number, toMs: number) => Promise<Map<string, number>>;

export const binanceDaily: Loader = async (pair, fromMs, toMs) => {
  const out = new Map<string, number>();
  let start = fromMs;
  while (start <= toMs) {
    const url = `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=1d&startTime=${start}&endTime=${toMs}&limit=1000`;
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`prices for ${pair}: ${r.status}`);
    const rows = (await r.json()) as [number, string, string, string, string][];
    if (!rows.length) break;
    for (const k of rows) out.set(iso(k[0]), Number(k[4]));
    start = rows[rows.length - 1][0] + DAY;
    if (rows.length < 1000) break;
  }
  return out;
};

/** Binance first, then whoever has it. */
export const anyDaily: Loader = async (pair, fromMs, toMs) => {
  if (CURRENCIES.some(c => c.published && c.pair === pair)) return publishedRates(pair, iso(fromMs), iso(toMs));
  try {
    return await binanceDaily(pair, fromMs, toMs);
  } catch {
    const money = CURRENCIES.find(c => c.pair === pair && ["EUR", "TRY", "BRL"].includes(c.code));
    if (money) return new Map([...await publishedRates(money.code, iso(fromMs), iso(toMs))].map(([day, units]) => [day, money.usdPerUnit ? 1 / units : units]));
    const out = new Map<string, number>();
    for (let start = fromMs; start <= toMs;) {
      const rows = await otherCandles(pair, "1d", start, toMs);
      if (!rows.length) break;
      for (const r of rows) out.set(iso(r[0]), r[4]);
      start = rows.at(-1)![0] + DAY;
    }
    return out;
  }
};

const cache = new Map<string, { at: number; from: number; to: number; closes: Map<string, number> }>();

/**
 * Units of `code` per dollar for every day from `from` to `to` (YYYY-MM-DD, both included).
 * A day with no price takes the nearest earlier one (or the first one, before any price).
 */
export async function dailyRates(code: string, from: string, to: string, load: Loader = anyDaily): Promise<Record<string, number>> {
  const cur = CURRENCIES.find(c => c.code === code);
  if (!cur) throw new Error(`unknown currency ${code}`);
  const fromMs = Date.parse(from + "T00:00:00Z"), toMs = Date.parse(to + "T00:00:00Z");
  const out: Record<string, number> = {};
  if (cur.peg != null) {
    for (let d = fromMs; d <= toMs; d += DAY) out[iso(d)] = cur.peg;
    return out;
  }
  if (process.env.COIN_PRICES === "off" && load === anyDaily) throw new Error("prices are switched off");
  const pair = cur.pair!;
  // Ask a few days before, so the first day has an earlier price to lean on.
  const want = fromMs - 7 * DAY;
  let hit = cache.get(pair);
  if (!hit || Date.now() - hit.at > 3_600_000 || hit.from > want || hit.to < toMs) {
    const closes = await load(pair, want, Math.min(toMs, Date.now()));
    hit = { at: Date.now(), from: want, to: toMs, closes };
    cache.set(pair, hit);
  }
  const days = [...hit.closes.keys()].sort();
  if (!days.length) throw new Error(`no prices for ${pair}`);
  let i = 0, last = hit.closes.get(days[0])!;
  for (let d = fromMs; d <= toMs; d += DAY) {
    const day = iso(d);
    while (i < days.length && days[i] <= day) last = hit.closes.get(days[i++])!;
    out[day] = cur.usdPerUnit ? (cur.smaller ?? 1) / last : last;
  }
  return out;
}

/** Money columns of a trade row that are in dollars (sizes stay in coins). */
const MONEY = ["realizedPnl", "fees", "entryPrice", "exitPrice", "marginUsed", "strikePrice", "funding"] as const;
export type Row = Record<string, unknown> & { isOpen?: boolean; realizedPnl?: number | null; timestamp?: Date; closedAt?: Date | null };
const dayOf = (r: Row) => ((r.closedAt ?? r.timestamp) as Date).toISOString().slice(0, 10);

/** Converts finished trade rows in place. Exported for tests. */
export async function convertRows(rows: Row[], cur: string, rates?: Record<string, number>): Promise<void> {
  const done = rows.filter(r => r.timestamp instanceof Date);
  if (!done.length) return;
  const days = done.map(dayOf).sort();
  const table = rates ?? await dailyRates(cur, days[0], days[days.length - 1]);
  for (const r of done) {
    const k = table[dayOf(r)];
    if (k == null) continue;
    // The trade's own result in dollars (= USDT), kept so each trade can show what it made in its settle coin.
    if (typeof r.realizedPnl === "number") (r as Record<string, unknown>).usdNet = r.realizedPnl - ((r.fees as number) ?? 0);
    for (const f of MONEY) if (typeof r[f] === "number") (r as Record<string, unknown>)[f] = (r[f] as number) * k;
  }
}

