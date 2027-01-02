import { currencyOf, isCash, type CurCode, type Currency } from "./currencies.ts";

/**
 * The display currency for the whole site. The choice is kept in the "tb_cur" cookie, which every
 * request to the server carries; the server then returns finished trades already converted at
 * each trade's closing-day rate (api-server/src/lib/display-currency.ts). Pages format money with
 * amt() and amtShort() below, so the symbol and decimals follow the choice.
 * Changing the currency reloads the page, so every number on screen is in one currency.
 */
/** Between a sign and its number. It never breaks onto a new line. */
const GAP = "\u00a0";

function readCookie(): CurCode {
  const m = typeof document === "undefined" ? null : /(?:^|;\s*)tb_cur=([A-Z]{3})/.exec(document.cookie);
  return (currencyOf(m?.[1] ?? "")?.code ?? "USD") as CurCode;
}

const current = readCookie();
const info: Currency = currencyOf(current)!, cash = isCash(info);

export const displayCurrency = (): CurCode => current;
export const currencyInfo = () => info;
/** Smaller than half the last decimal shown: nothing to show or colour. Half a cent in dollars, far less in bitcoin or gold, where a small number is a lot of money. */
export const LEAST = 10 ** -info.dec / 2;
/** What to write where a sign can't be shown, such as printed reports and files: "USD", "SAR", "g gold". */
export const currencyWord = (): string => (info.unit ? `${info.unit} gold` : info.code);
/** A currency's sign or unit on its own, for lists to choose from. */
export const signOf = (c: { sign?: string; unit?: string }): string => c.sign ?? c.unit ?? "";

/** Saves the choice and reloads, so the server sends converted numbers to every page. */
export function setDisplayCurrency(code: CurCode): void {
  document.cookie = `tb_cur=${code}; path=/; max-age=31536000; SameSite=Lax`;
  try { localStorage.setItem("tb_cur", code); } catch { /* private mode */ }
  if (code !== current) window.location.reload();
}

/**
 * How amounts in cash currencies are written, the customer's choice in Settings or in the currency menu: "short" ("$ 12K"),
 * "full" ("$ 12,346") or "cents" ("$ 12,345.68"). Coin and gold amounts always keep their own decimals, since whole bitcoins would hide everything.
 */
export const NUMBER_STYLES = ["short", "full", "cents"] as const;
export type NumberStyle = (typeof NUMBER_STYLES)[number];
const STYLE_KEY = "tb_numbers";
function readStyle(): NumberStyle {
  try {
    // "tb_cents" is the switch that was here before.
    return NUMBER_STYLES.find(s => s === localStorage.getItem(STYLE_KEY)) ?? (localStorage.getItem("tb_cents") === "on" ? "cents" : "short");
  } catch { return "short"; }
}
const style = readStyle();
export const numberStyle = (): NumberStyle => style;
/** Amounts that need more room: in full, with cents, in Bitcoin or gold. Boxes that stand close together ask for it. */
export const longAmounts = (): boolean => !cash || style !== "short";
/** Bitcoin or gold: many decimals, so a small box shows the number without the sign. */
export const inCoins = (): boolean => !cash;
/** Saves the choice and reloads, so every number on screen follows it. */
export function setNumberStyle(next: NumberStyle): void {
  try { localStorage.setItem(STYLE_KEY, next); } catch { /* private mode */ }
  if (next !== style) window.location.reload();
}
/** Decimals for money in the display currency. */
export const moneyDec = () => (cash && style !== "cents" ? 0 : info.dec);
/** One dinar is worth three dollars, so a small amount of dinars keeps one decimal: "KD 1.2", not "KD 1". */
const small = (abs: number, dec: number) => (cash && info.dec === 3 && dec === 0 && abs >= 0.05 && abs < 10 ? 1 : dec);
/** A plain number in the money's decimals, without a symbol (for printed reports). */
export const plain = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: moneyDec(), maximumFractionDigits: moneyDec() });

/** Hidden amounts: dots in place of the digits, for a screen others can see. */
const HIDE_KEY = "tb_hide_amounts";
const hidden = (() => { try { return localStorage.getItem(HIDE_KEY) === "on"; } catch { return false; } })();
export const amountsHidden = () => hidden;
/** Saves the choice and reloads, so no amount stays on screen. */
export function setAmountsHidden(on: boolean): void {
  try { if (on) localStorage.setItem(HIDE_KEY, "on"); else localStorage.removeItem(HIDE_KEY); } catch { /* private mode */ }
  if (on !== hidden) window.location.reload();
}
const DOTS = "•••";
const signed = (digits: string) => (info.sign ? info.sign + GAP + digits : digits + GAP + info.unit);
/** In Arabic an amount is fenced off, so "$ 36K" never turns into "36K $", whatever stands around it. */
let fenced = false;
export const fenceAmounts = (on: boolean): void => { fenced = on; };
const fence = (text: string) => (fenced ? `\u2066${text}\u2069` : text);
const wrap = (digits: string) => fence(signed(hidden ? DOTS : digits));
/**
 * A loss has a minus in front, "−$ 1,235" or "−12%", so nobody has to see its colour to read it, also when the amounts are hidden. In Arabic it stands inside the fence. What rounds to nothing has none.
 * An invisible joiner holds the minus and the currency's sign together: a line could end between them. A digit needs none.
 */
export const withMinus = (n: number, text: string): string => (n >= 0 || !/[1-9•]/.test(text) ? text : text.replace(/^(\u2066?)(\d?)/, (_, fence: string, digit: string) => `${fence}\u2212${digit || "\u2060"}`));
/** An amount that is always in dollars, whatever the display currency: live prices, coin markets. */
export const dollars = (digits: string) => fence(`$${GAP}${digits}`);
/** The trader's own money in dollars, such as the size of an open trade. */
export const ownDollars = (digits: string) => dollars(hidden ? DOTS : digits);
const SIGNED = new RegExp(`((?:${["$", info.sign ?? "$"].map(s => s.replace(/[$.]/g, "\\$&")).join("|")})\\s?)\\d[\\d,.]*[KMB]?`, "g");
/** A sentence the server wrote, its amounts hidden when the trader asked for that. */
export const veiled = (text: string): string =>
  !hidden ? text : text.replace(SIGNED, `$1${DOTS}`).replace(/\d[\d,.]*(\s(?:g|oz)\b)/g, `${DOTS}$1`);

/** The full amount, always with the currency's own decimals: what the hover shows. */
const fullAmt = (abs: number) => wrap(abs.toLocaleString("en-US", { minimumFractionDigits: info.dec, maximumFractionDigits: info.dec }));

const fixed = (a: number, dec: number) => a.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
/** 1,234 → "1.2K", 45,678 → "46K", 2,345,678 → "2.3M". */
const compact = (a: number) => a >= 1e9 ? `${(a / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : `${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}K`;

/**
 * The exact amount rides along invisibly (zero-width characters between two markers), so the hover
 * below can show it on any short amount, wherever on the site it is written.
 */
const MARK = "\u2063", ZERO = "\u200b", ONE = "\u200c";
const hide = (abs: number) => hidden ? "" : MARK + Math.round(abs * 10 ** info.dec).toString(2).replace(/0/g, ZERO).replace(/1/g, ONE) + MARK;
const HIDDEN = new RegExp(`${MARK}([${ZERO}${ONE}]+)${MARK}`);

/**
 * A non-negative amount with the currency's symbol, e.g. "$ 1,235", "$ 12K", "₿ 0.004210", "12.400 g". Pass Math.abs(x).
 * In the short style, cash amounts of 1,000 or more get K, M or B; resting the mouse on one shows it in full.
 */
export function amt(abs: number, dec: number = moneyDec()): string {
  if (cash && style === "short" && abs >= 1000) return wrap(compact(abs)) + hide(abs);
  return wrap(fixed(abs, small(abs, dec)));
}

/** Like amt(), but keeps one decimal up to a million ("$ 478.9K"), for amounts shown as a sum the reader may add up. */
export const amtSum = (abs: number): string => (cash && style === "short" && abs >= 1e4 && abs < 1e6 ? wrap(`${(abs / 1e3).toFixed(1)}K`) + hide(abs) : amt(abs));
/** For a column that adds up on screen, such as a balance and what changed it: in full up to a billion, also in the short style. */
export const amtWhole = (abs: number): string => (abs < 1e9 ? wrap(fixed(abs, moneyDec())) : amt(abs));

/** Gives every element showing a short amount a hover title with the full amount (several, if it has several). */
const HIDDEN_ALL = new RegExp(HIDDEN.source, "g");
function titleAmounts(root: Node) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.currentNode as Node | null; n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!el || !(n.nodeValue ?? "").includes(MARK)) continue;
    // The sign is sometimes a text node of its own, so read the whole element's text.
    const whole = el.textContent ?? "";
    const fulls: string[] = [];
    for (const m of whole.matchAll(HIDDEN_ALL)) {
      const abs = parseInt(m[1].replace(new RegExp(ZERO, "g"), "0").replace(new RegExp(ONE, "g"), "1"), 2) / 10 ** info.dec;
      const before = whole.slice(0, m.index), neg = /[-−]([^\s\d]+\s)?\S*$/.test(before);
      const plus = !neg && /\+([^\s\d]+\s)?\S*$/.test(before);
      fulls.push(neg ? withMinus(-1, fullAmt(abs)) : plus ? `+${fullAmt(abs)}` : fullAmt(abs));
    }
    const title = fulls.join(" · ");
    if (title && el.title !== title) el.title = title;
  }
}
if (typeof document !== "undefined" && typeof MutationObserver !== "undefined") {
  const start = () => {
    titleAmounts(document.body);
    new MutationObserver(list => {
      for (const r of list) {
        if (r.type === "characterData") titleAmounts(r.target);
        else r.addedNodes.forEach(titleAmounts);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
}

/** A signed amount: a loss "−$ 1,235", a gain plain, "$ 1,235". The page adds the colour. The second argument is kept for older callers and adds nothing. */
export const signedAmt = (n: number, _plus = false): string => withMinus(n, amt(Math.abs(n)));
/** The same, for places that colour it. */
export const tinted = (n: number): string => signedAmt(n);
/** In full up to a million, also in the short style: a result the reader may compare with another page, or add up. */
export const tintedWhole = (n: number): string => (Math.abs(n) < 1e6 ? withMinus(n, amtWhole(Math.abs(n))) : tinted(n));
export const tintedShort = (n: number): string => amtShort(n);
/** For a sentence whose words already say it is a loss ("lost $ 21"): no minus, but an invisible mark, so <Tint> colours it. */
export const lostAmt = (n: number): string => "\u2064" + amt(Math.abs(n));

function digits(a: number, short: boolean): string {
  if (!cash) return a === 0 ? "0" : a.toLocaleString("en-US", { maximumSignificantDigits: 2 });
  if (!short) return a === 0 ? "0" : fixed(a, small(a, moneyDec()));
  return a >= 1000 ? compact(a) : a >= 10 || style !== "cents" ? a.toFixed(small(a, 0)) : a.toFixed(info.dec);
}
const brief = (n: number, short: boolean): string => withMinus(n, wrap(digits(Math.abs(n), short)));
/** A signed amount for small cells: "$ 1.2K", "−₿ 0.0012"; in full when the customer chose that. */
export const amtShort = (n: number): string => brief(n, style === "short");
/** A colored amount for a cell with room for `room` characters: too long, it loses its decimals, then gets K or M. It is never cut off. */
export function cellAmt(n: number, room: number): string {
  const long = tintedShort(n), a = Math.abs(n), fits = (t: string) => t.replace(/[\u200b-\u200f\u2060-\u206f]/g, "").length <= room;
  if (!cash || style === "short" || fits(long)) return long;
  const whole = withMinus(n, wrap(fixed(a, 0)));
  return fits(whole) ? whole : scaleAmt(n);
}
/** cellAmt() without the currency's sign, for the days of a year: the sign stands on the month above them. */
export function dayAmt(n: number, room: number): string {
  if (hidden) return withMinus(n, DOTS);
  const a = Math.abs(n);
  // Coins and gold have long tails: five decimals here, the rest in the hover box.
  if (!cash) return withMinus(n, digits(Number(a.toFixed(5)), false));
  const sizes = [digits(a, style === "short"), fixed(a, 0), digits(a, true)].map(t => withMinus(n, t));
  return sizes.find(t => t.length <= room) ?? sizes[2];
}
const WIDE = "max-md:-mx-1 max-md:text-center max-md:tracking-tight", SMALL = "max-md:overflow-visible max-md:tracking-tighter! max-md:text-[10px]! max-[23.75rem]:text-[9px]!";
/** The classes that make dayAmt() fit the day of a month on a phone: a longer one uses the whole width of its box, one with many decimals (coins, gold) has smaller letters too. */
export const dayFit = (text: string): string => (text.length <= 3 ? "" : text.length <= 5 ? WIDE : `${WIDE} ${SMALL}`);
/** For the scale beside a chart, which has room for a short amount only, whatever the choice. */
export const scaleAmt = (n: number): string => (n === 0 ? wrap("0") : brief(n, true));
/** The same with one decimal up to a million ("$ 478.9K"), for a balance that moves little. */
export const scaleSum = (abs: number): string => (!cash ? amt(abs) : abs >= 1e4 && abs < 1e6 ? wrap(`${(abs / 1e3).toFixed(1)}K`) : scaleAmt(abs));

const STABLE = ["USDT", "USDC", "FDUSD", "BUSD", "TUSD", "DAI"];

/**
 * The coin a trade's profit was paid in, from its symbol: USDT for "BTCUSDT", the base coin for a
 * coin-margined contract such as "BTCUSD_PERP" or "BTC-USD-SWAP". Null when it can't be told.
 */
export function settleCoin(symbol: string, instrumentType: string): string | null {
  // Binance COIN-M, such as DOTUSD_PERP: settled in the coin (and not in "TUSD").
  const coinM = /^([A-Z0-9]+)USD_(PERP|\d{6})$/i.exec(symbol);
  if (coinM) return coinM[1].toUpperCase();
  const s = symbol.toUpperCase().replace(/[-_/:.\s]/g, "").replace(/(PERPETUAL|PERP|SWAP)$/, "").replace(/\d{6}$/, "");
  const stable = STABLE.find(q => s.endsWith(q) && s.length > q.length);
  if (stable) return stable;
  if (s.endsWith("USD") && s.length > 3) return /spot/i.test(instrumentType) ? "USD" : s.slice(0, -3);
  return null;
}

/**
 * What a finished trade made after fees in its own settle coin, or null. Stablecoins: the dollar
 * result (the server keeps it as usdNet when it converts). Coin-margined: the dollar result divided by
 * the coin's price at the exit; both are converted alike, so the ratio holds in any display currency.
 */
export function settleAmount(t: { symbol: string; instrumentType: string; lots?: number | null; realizedPnl?: number | null; fees: number; exitPrice: number | null; usdNet?: number }):
  { coin: string; amount: number } | null {
  if (t.realizedPnl == null || t.lots) return null; // MetaTrader settles in the account's money
  const coin = settleCoin(t.symbol, t.instrumentType);
  if (!coin) return null;
  const net = t.realizedPnl - t.fees;
  if (STABLE.includes(coin) || coin === "USD") return { coin, amount: current === "USD" ? net : t.usdNet ?? NaN };
  return t.exitPrice ? { coin, amount: net / t.exitPrice } : null;
}

/** "12.30 USDT", "−0.000421 BTC"; the page colours it. */
export function settleText(x: { coin: string; amount: number }): string {
  const stable = STABLE.includes(x.coin) || x.coin === "USD";
  const a = Math.abs(x.amount);
  const digits = hidden ? DOTS : stable ? a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Number(a.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 10 });
  return withMinus(x.amount, `${digits} ${x.coin}`);
}
