import { ExchangeError, getJson } from "./exchange-fills.ts";
import { otherCandles } from "./more-prices.ts";

/**
 * What any coin or currency was worth in dollars at the minute of a trade, from Binance's public
 * prices, or another exchange's when Binance doesn't answer (more-prices.ts). Used for pairs not priced in dollars (ETHBTC, BTCTRY…), coin swaps, and fees paid in a coin.
 */
export const DOLLAR_COINS = ["USDT", "USDC", "FDUSD", "BUSD", "TUSD", "USDE", "USDS", "DAI", "USDP", "PAX", "USD1", "RLUSD", "USD", "BNFCR", "BFUSD", "LDUSDT"];
/** Ordinary money: spending it is not selling a coin. */
export const MONEY = ["EUR", "GBP", "TRY", "BRL", "JPY", "AUD", "RUB", "UAH", "NGN", "PLN", "RON", "ARS", "ZAR", "MXN", "CZK", "SAR", "AED", "IDR", "THB", "KZT", "COP"];

const DAY = 86_400_000, STEP = { "1m": 60_000, "1h": 3_600_000 }, WINDOW = 1000, AT_ONCE = 6;
type Fetch = typeof fetch;

export interface PairInfo { base: string; quote: string; trading: boolean }
let pairs: { at: number; map: Map<string, PairInfo> } | null = null;

/** Every spot pair Binance has ever had, also those no longer traded, with its two sides. */
export async function allPairs(request: Fetch = fetch): Promise<Map<string, PairInfo>> {
  if (pairs && request === fetch && Date.now() - pairs.at < DAY) return pairs.map;
  const { body } = await getJson(request, "https://api.binance.com/api/v3/exchangeInfo?showPermissionSets=false", {});
  if (!Array.isArray(body?.symbols)) throw new ExchangeError("exchange_error");
  const map = new Map<string, PairInfo>(body.symbols.map((s: any) => [String(s.symbol), { base: String(s.baseAsset), quote: String(s.quoteAsset), trading: s.status === "TRADING" }]));
  if (request === fetch) pairs = { at: Date.now(), map };
  return map;
}

export async function mapLimit<T>(items: T[], run: (item: T) => Promise<void>, atOnce = AT_ONCE): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: atOnce }, async () => { while (queue.length) await run(queue.shift()!); }));
}

/** One pair's price at each of those minutes (or hours): the last candle that had started, at most 60 candles old. */
async function pairPrices(pair: string, minutes: number[], request: Fetch, interval: "1m" | "1h"): Promise<Map<number, number>> {
  const MINUTE = STEP[interval], at = interval === "1m" ? 4 : 1; // an hour's first price, a minute's last
  const windows: number[][] = [];
  for (const m of [...new Set(minutes)].sort((a, b) => a - b)) {
    const w = windows.at(-1);
    if (w && m - w[0] < (WINDOW - 60) * MINUTE) w.push(m); else windows.push([m]);
  }
  const out = new Map<number, number>();
  await mapLimit(windows, async w => {
    const query = new URLSearchParams({ symbol: pair, interval, startTime: String(w[0] - 59 * MINUTE), endTime: String(w.at(-1)!), limit: String(WINDOW) });
    let body: any;
    try {
      ({ body } = await getJson(request, `https://api.binance.com/api/v3/klines?${query}`, {}));
      if (!Array.isArray(body)) throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
    } catch (err) {
      body = await otherCandles(pair, interval, w[0] - 59 * MINUTE, w.at(-1)!, request).catch(() => { throw err; });
    }
    let i = 0, last: any = null;
    for (const m of w) {
      while (i < body.length && Number(body[i][0]) <= m) last = body[i++];
      if (last && m - Number(last[0]) < 60 * MINUTE && Number(last[at]) > 0) out.set(m, Number(last[at]));
    }
  });
  return out;
}

export type PriceAt = (coin: string, time: number) => number | null;

/** Looks up all the prices needed at once. The answer gives null for a coin Binance had no price for. */
export async function dollarPrices(needs: { coin: string; time: number }[], request: Fetch = fetch, interval: "1m" | "1h" = "1m"): Promise<PriceAt> {
  const MINUTE = STEP[interval];
  const minuteOf = (t: number) => Math.floor(t / MINUTE) * MINUTE;
  const byCoin = new Map<string, Set<number>>();
  for (const n of needs) {
    if (DOLLAR_COINS.includes(n.coin)) continue;
    byCoin.set(n.coin, (byCoin.get(n.coin) ?? new Set()).add(minuteOf(n.time)));
  }
  const found = new Map<string, Map<number, number>>();
  if (byCoin.size) {
    // Without Binance's list, only the pairs every exchange names the same are tried.
    const known = await allPairs(request).catch(() => ({ has: (pair: string) => /^(?!USD)[A-Z0-9]+USDT$/.test(pair) }));
    for (const [coin, set] of byCoin) {
      const got = new Map<number, number>();
      const missing = () => [...set].filter(m => !got.has(m));
      for (const d of ["USDT", "BUSD", "USDC", "TUSD", "PAX"]) {
        if (missing().length && known.has(coin + d)) for (const [m, p] of await pairPrices(coin + d, missing(), request, interval)) got.set(m, p);
        if (missing().length && known.has(d + coin)) for (const [m, p] of await pairPrices(d + coin, missing(), request, interval)) got.set(m, 1 / p);
      }
      // No dollar pair at that time: go through bitcoin.
      const m = missing(), direct = known.has(coin + "BTC");
      if (m.length && (direct || known.has("BTC" + coin))) {
        const inBtc = await pairPrices(direct ? coin + "BTC" : "BTC" + coin, m, request, interval);
        const btc = await pairPrices("BTCUSDT", [...inBtc.keys()], request, interval);
        for (const [at, p] of inBtc) if (btc.has(at)) got.set(at, btc.get(at)! * (direct ? p : 1 / p));
      }
      found.set(coin, got);
    }
  }
  return (coin, time) => (DOLLAR_COINS.includes(coin) ? 1 : found.get(coin)?.get(minuteOf(time)) ?? null);
}
