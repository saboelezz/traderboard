import { coinOf } from "@/components/CoinLogo";
import { say } from "@/lib/say";

/** A coin of the balance: "$" is all dollar coins together, "" the rest. */
export const coinName = (c: string) => (c === "$" ? say("Dollar coins") : c || say("Other coins"));

/** Everything traded under one coin's name put together: its pairs, spot and futures, on every exchange. */
export function perCoin<R extends { symbol: string }, C>(rows: R[], start: (coin: string) => C, add: (all: C, row: R) => void): C[] {
  const by = new Map<string, C>();
  for (const row of rows) {
    const coin = coinOf(row.symbol);
    let all = by.get(coin);
    if (!all) by.set(coin, all = start(coin));
    add(all, row);
  }
  return [...by.values()];
}
/** The page of one coin (pages/CoinPage.tsx), with these dates. */
export const coinPage = (coin: string, from?: string, to?: string) => `/coin/${encodeURIComponent(coin)}${from && to ? `?from=${from}&to=${to}` : ""}`;
/** The Trades page with a coin's trades. */
export const coinTrades = (coin: string, from: string, to: string) => `/trades?asset=${encodeURIComponent(coin)}&from=${from}&to=${to}`;
