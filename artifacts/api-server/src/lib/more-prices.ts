/**
 * Prices from other places when Binance doesn't answer: Bybit and Bitstamp for coins, and the central banks' published
 * rates (Frankfurter) for ordinary money. The Python server has the same in prices.py; this is for what is still here.
 */
type Fetch = typeof fetch;
/** When it starts, then open, high, low and close. */
export type Candle = [number, number, number, number, number];
const SIZES = { "1m": ["1", 60], "1h": ["60", 3600], "1d": ["D", 86_400] } as const;

async function json(request: Fetch, url: string): Promise<any> {
  const r = await request(url, { signal: AbortSignal.timeout(8_000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
const four = (r: unknown[]) => r.map(Number) as Candle;

/** Up to 1,000 candles of a dollar pair such as BTCUSDT; empty when neither has them. Throws when nobody answered. */
export async function otherCandles(pair: string, size: keyof typeof SIZES, start: number, end: number, request: Fetch = fetch): Promise<Candle[]> {
  const [name, step] = SIZES[size];
  const until = Math.min(end, start + 999 * step * 1000);
  const places = [
    async () => {
      const b = await json(request, `https://api.bybit.com/v5/market/kline?category=spot&symbol=${pair}&interval=${name}&start=${start}&end=${until}&limit=1000`);
      if (b.retCode !== 0) { if (b.retCode === 10001) return []; throw new Error(b.retMsg); }
      return (b.result.list as unknown[][]).map(r => four(r.slice(0, 5))).sort((a, c) => a[0] - c[0]);
    },
    async () => {
      if (!/^[A-Z0-9]{2,10}USDT$/.test(pair)) return [];
      const r = await request(`https://www.bitstamp.net/api/v2/ohlc/${pair.slice(0, -4).toLowerCase()}usd/?step=${step}&limit=1000&start=${Math.floor(start / 1000)}&end=${Math.floor(until / 1000)}`, { signal: AbortSignal.timeout(8_000) });
      if (r.status === 404) return [];
      if (!r.ok) throw new Error(String(r.status));
      const b = await r.json() as any;
      return (b.data.ohlc as any[]).map(c => four([Number(c.timestamp) * 1000, c.open, c.high, c.low, c.close])).filter(c => c[0] >= start && c[0] <= end);
    },
  ];
  let answered = false;
  for (const read of places) {
    try {
      const rows = await read();
      answered = true;
      if (rows.length) return rows;
    } catch { /* the next one */ }
  }
  if (!answered) throw new Error(`no prices for ${pair}`);
  return [];
}

/** Units of a country's money per dollar by day, as central banks published it. */
export async function publishedRates(code: string, from: string, to: string, request: Fetch = fetch): Promise<Map<string, number>> {
  const b = await json(request, `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${code}&from=${from}&to=${to}`) as { date: string; quote: string; rate: number }[];
  return new Map(b.filter(r => r.quote === code).map(r => [r.date, r.rate]));
}

/** Every pair's last price, from the first of these that answers. They name pairs as Binance does. */
export async function otherTickers(request: Fetch = fetch): Promise<Map<string, number>> {
  try {
    const b = await json(request, "https://api.bybit.com/v5/market/tickers?category=spot");
    return new Map((b.result.list as any[]).map(t => [String(t.symbol), Number(t.lastPrice)]));
  } catch {
    const b = await json(request, "https://api.bitget.com/api/v2/spot/market/tickers");
    return new Map((b.data as any[]).map(t => [String(t.symbol), Number(t.lastPr)]));
  }
}
