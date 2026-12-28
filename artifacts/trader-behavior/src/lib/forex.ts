/** Currency pairs and metals, named as MetaTrader names them: EURUSD, XAUUSD. The server reads them alike (api-server/src/lib/metatrader-report.ts). */
import { say } from "./say.ts";

/** The flag in public/flags of each currency; null when there is none. */
const FLAGS: Record<string, string | null> = {
  USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz", SGD: "sg", HKD: "hk", CNH: "cn", SEK: "se", NOK: "no", TRY: "tr", MXN: "mx", SAR: "sa", AED: "ae",
  DKK: null, PLN: null, HUF: null, CZK: null, ZAR: null,
};
const METALS: Record<string, string> = { XAU: "Gold", XAG: "Silver", XPT: "Platinum", XPD: "Palladium" };
export const flagOf = (money: string): string | null => FLAGS[money] ?? null;

/** ["EUR", "USD"] for EURUSD, ["XAU", "USD"] for gold; null for coins, indices and everything else. */
export function pairOf(symbol: string): [string, string] | null {
  const [, base, quote] = /^([A-Z]{3})([A-Z]{3})$/.exec(symbol.toUpperCase()) ?? [];
  return base && quote in FLAGS && (base in FLAGS || base in METALS) ? [base, quote] : null;
}
/** "EUR/USD", or "Gold" for XAUUSD. Null when it is not a pair. */
export function pairTitle(symbol: string): string | null {
  const pair = pairOf(symbol);
  return pair && (METALS[pair[0]] ? say(METALS[pair[0]]) + (pair[1] === "USD" ? "" : `/${pair[1]}`) : pair.join("/"));
}

export const digits = (n: number): string => n.toLocaleString("en-US", { maximumSignificantDigits: Math.abs(n) >= 1000 ? 7 : 6 });
/** A trade's size as its trader knows it: "0.2 lots" on MetaTrader, "0.5 BTC" elsewhere. */
export const sizeText = (size: number, lots?: number | null, coin?: string): string => (lots ? say("{n} lots", { n: digits(lots) }) : digits(size) + (coin ? ` ${coin}` : ""));
