/**
 * Every currency the site can show money in. The servers have the same list with where each rate comes from
 * (api-python/traderboard/currency.py, api-server/src/lib/fx-rates.ts); a test keeps them the same.
 * `dec`: the decimals people use with it. Gold has a unit after the number instead of a sign before it.
 */
export interface Currency { code: string; name: string; group: "arab" | "world" | "coins"; sign?: string; unit?: string; dec: number }

/** Riyal (U+20C1) and dirham (U+20C3) are newer than most computers' fonts: "TB Signs" in index.css draws them. */
export const CURRENCIES = [
  { code: "SAR", name: "Saudi riyal", group: "arab", sign: "\u20c1", dec: 2 },
  { code: "AED", name: "UAE dirham", group: "arab", sign: "\u20c3", dec: 2 },
  { code: "KWD", name: "Kuwaiti dinar", group: "arab", sign: "KD", dec: 3 },
  { code: "QAR", name: "Qatari riyal", group: "arab", sign: "QR", dec: 2 },
  { code: "BHD", name: "Bahraini dinar", group: "arab", sign: "BD", dec: 3 },
  { code: "OMR", name: "Omani rial", group: "arab", sign: "RO", dec: 3 },
  { code: "JOD", name: "Jordanian dinar", group: "arab", sign: "JD", dec: 3 },
  { code: "EGP", name: "Egyptian pound", group: "arab", sign: "E£", dec: 2 },
  { code: "IQD", name: "Iraqi dinar", group: "arab", sign: "IQD", dec: 0 },
  { code: "MAD", name: "Moroccan dirham", group: "arab", sign: "DH", dec: 2 },
  { code: "TND", name: "Tunisian dinar", group: "arab", sign: "DT", dec: 3 },
  { code: "DZD", name: "Algerian dinar", group: "arab", sign: "DA", dec: 2 },
  { code: "USD", name: "US dollar", group: "world", sign: "$", dec: 2 },
  { code: "EUR", name: "Euro", group: "world", sign: "€", dec: 2 },
  { code: "TRY", name: "Turkish lira", group: "world", sign: "₺", dec: 2 },
  { code: "GBP", name: "British pound", group: "world", sign: "£", dec: 2 },
  { code: "CHF", name: "Swiss franc", group: "world", sign: "CHF", dec: 2 },
  { code: "CAD", name: "Canadian dollar", group: "world", sign: "C$", dec: 2 },
  { code: "AUD", name: "Australian dollar", group: "world", sign: "A$", dec: 2 },
  { code: "JPY", name: "Japanese yen", group: "world", sign: "¥", dec: 0 },
  { code: "CNY", name: "Chinese yuan", group: "world", sign: "CN¥", dec: 2 },
  { code: "INR", name: "Indian rupee", group: "world", sign: "₹", dec: 2 },
  { code: "PKR", name: "Pakistani rupee", group: "world", sign: "Rs", dec: 2 },
  { code: "IDR", name: "Indonesian rupiah", group: "world", sign: "Rp", dec: 0 },
  { code: "MYR", name: "Malaysian ringgit", group: "world", sign: "RM", dec: 2 },
  { code: "SGD", name: "Singapore dollar", group: "world", sign: "S$", dec: 2 },
  { code: "KRW", name: "South Korean won", group: "world", sign: "₩", dec: 0 },
  { code: "RUB", name: "Russian ruble", group: "world", sign: "₽", dec: 2 },
  { code: "KZT", name: "Kazakhstani tenge", group: "world", sign: "₸", dec: 2 },
  { code: "AZN", name: "Azerbaijani manat", group: "world", sign: "₼", dec: 2 },
  { code: "SEK", name: "Swedish krona", group: "world", sign: "kr", dec: 2 },
  { code: "BRL", name: "Brazilian real", group: "world", sign: "R$", dec: 2 },
  { code: "MXN", name: "Mexican peso", group: "world", sign: "MX$", dec: 2 },
  { code: "ZAR", name: "South African rand", group: "world", sign: "R", dec: 2 },
  { code: "BTC", name: "Bitcoin", group: "coins", sign: "₿", dec: 6 },
  { code: "ETH", name: "Ether", group: "coins", sign: "Ξ", dec: 5 },
  { code: "BNB", name: "BNB", group: "coins", sign: "BNB", dec: 5 },
  { code: "SOL", name: "Solana", group: "coins", sign: "SOL", dec: 4 },
  { code: "GAU", name: "Gold in grams", group: "coins", unit: "g", dec: 3 },
  { code: "XAU", name: "Gold in ounces", group: "coins", unit: "oz", dec: 4 },
] as const satisfies readonly Currency[];
export type CurCode = (typeof CURRENCIES)[number]["code"];

export const GROUPS = [["arab", "Gulf and Arab"], ["world", "World"], ["coins", "Coins and gold"]] as const satisfies readonly (readonly [Currency["group"], string])[];
export const currencyOf = (code: string): Currency | undefined => CURRENCIES.find(c => c.code === code);
/** Ordinary money, which can be shortened and written without decimals. Whole bitcoins or ounces would hide everything. */
export const isCash = (c: Currency): boolean => c.group !== "coins";

/** The three in the menu at the top until the customer chooses others in Settings. */
export const MAIN: readonly CurCode[] = ["USD", "SAR", "TRY"];
/** What was kept, made whole: known currencies, each once, always three. */
export function threeOf(kept: string | null | undefined): CurCode[] {
  const known = (kept ?? "").split(",").filter((c): c is CurCode => !!currencyOf(c));
  return [...new Set([...known, ...MAIN])].slice(0, MAIN.length);
}
/** Puts a currency in one of the three places. One that already has a place changes places with it. */
export function placed(three: readonly CurCode[], place: number, code: CurCode): CurCode[] {
  return three.map((c, i) => (i === place ? code : c === code ? three[place] : c));
}
