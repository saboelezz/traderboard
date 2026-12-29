import { wallToUtc } from "./user-time.ts";
import { hash, type TradeDraft } from "./round-trips.ts";
import type { Note, RowIssue } from "./trade-file.ts";
import type { Flow } from "./trade-flows.ts";
import { CURRENCIES, dailyRates } from "./fx-rates.ts";

/**
 * Reads a MetaTrader 4 or 5 account report saved as HTML.
 * MT4: Account History → Save as Report ("Closed Transactions" and "Open Trades").
 * MT5: History → Report → HTML ("Positions" and "Open Positions").
 *
 * Deposits and withdrawals are read too, and from them and every result the balance at the end of each day. MT5 lists them under
 * "Deals", with the balance after each; MT4 among the closed transactions.
 *
 * Each closed position becomes one trade. Sizes are kept in lots and as an amount (sizeLots), prices in the symbol's own quote,
 * money (profit, swap, commission) in the account's currency; the import route turns that into
 * dollars. Times in the report are the broker's server time, read in the zone given.
 */

/** Most MetaTrader brokers keep server time at GMT+2 in winter and GMT+3 in summer. */
export const BROKER_ZONE = "Europe/Athens";
/** One position of one account, whether it came in a report or live (metatrader-feed.ts). The part still open has ":open" behind it. */
export const mtKey = (account: string, ticket: string) => "mt:" + hash(account, ticket);

/** The balance at the end of a day (UTC), in the account's currency. `equity` counts open trades too: known for the last day only. */
export interface MtDay { day: string; at: Date; balance: number; equity: number }

export interface MtReport {
  version: 4 | 5;
  account: string | null;
  /** Deposit currency as the report writes it, e.g. USD, USC (cents), EUR. */
  currency: string;
  trades: TradeDraft[];
  /** Deposits, withdrawals and corrections, in the account's currency: flowsInDollars gives them their dollars. */
  flows: Flow[];
  /** Every day from the one before the first entry. Null when the report does not hold what it takes to be sure. */
  days: MtDay[] | null;
  /** The price and the result so far of each open trade, by its key, before fees. */
  open: Record<string, [number, number]>;
  issues: RowIssue[];
  notes: Note[];
  /** Rows that are not trades: cancelled orders. */
  skipped: number;
}

/** True when the text looks like a MetaTrader HTML report. */
export function isMtReport(text: string): boolean {
  const head = text.slice(0, 200_000);
  return /<table/i.test(head) && (/Closed Transactions/i.test(head) || /Trade History Report/i.test(head) || (/>\s*Positions\s*</i.test(head) && />\s*Deals\s*</i.test(head)));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#160": " ", "#39": "'" };
const clean = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? m).replace(/\s+/g, " ").trim();

/** Table rows as cell texts. Hidden cells (MT5 pads rows with them) are dropped; others repeat for their colspan. */
function rows(html: string): string[][] {
  const out: string[][] = [];
  for (const tr of html.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/table|$)/gi)) {
    const cells: string[] = [];
    for (const td of tr[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/tr|$)/gi)) {
      if (/class\s*=\s*["']?[^"'>]*\bhidden\b/i.test(td[1])) continue;
      const span = Math.min(Number(/colspan\s*=\s*["']?(\d+)/i.exec(td[1])?.[1] ?? 1), 20);
      const text = clean(td[2]);
      cells.push(text);
      for (let i = 1; i < span; i++) cells.push("");
    }
    if (cells.some(c => c)) out.push(cells);
  }
  return out;
}

const num = (s: string | undefined): number | null => {
  if (s == null) return null;
  const t = s.replace(/[\s\u00a0]/g, "").split("/")[0];
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const MT_DATE = /^(\d{4})\.(\d{2})\.(\d{2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
function date(s: string | undefined, zone: string): Date | null {
  const m = MT_DATE.exec((s ?? "").trim());
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  return new Date(wallToUtc(wall, zone));
}

const MONEY = "USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|SGD|HKD|CNH|SEK|NOK|DKK|PLN|HUF|CZK|TRY|MXN|ZAR|SAR|AED";
/** Currency pairs and metals, whatever the broker adds behind the name: "EURUSDm", "XAUUSDpro". */
const FOREX = new RegExp(`^(${MONEY}|XAU|XAG|XPT|XPD)(${MONEY})`);

/** "XAUUSD.m" → symbol XAUUSD, asset XAU; "US30" stays as it is. */
export function symbolOf(raw: string): { symbol: string; asset: string } {
  const symbol = raw.toUpperCase().replace(/[.#_-].*$/, "").replace(/[^A-Z0-9]/g, "") || raw.toUpperCase();
  const fx = FOREX.exec(symbol) ?? /^([A-Z]{3})(?:USDT?|EUR|GBP|JPY)$/.exec(symbol);
  return fx ? { symbol: fx[0], asset: fx[1] } : { symbol, asset: symbol };
}

/** What one lot earns, in dollars, when the price rises by 1: a standard lot is 100,000 of a currency, or 100 ounces of gold. */
function standardLot(symbol: string, price: number): number {
  if (/^XAU/.test(symbol)) return 100;
  if (/^XAG/.test(symbol)) return 5000;
  if (!FOREX.test(symbol)) return 1;
  // shortcut: a pair without the dollar, such as EURGBP, is counted as if its first currency were one; only used when the report has no result to go by
  return symbol.endsWith("USD") ? 100_000 : 100_000 / price;
}

/**
 * A lot is a different amount for every market and broker, but each result shows it: profit = price move × what one lot
 * earns per point. With it, size × price is the amount traded in the account's money, as for every other trade.
 * `told`: what MetaTrader itself says one lot of a symbol earns today.
 */
export function sizeLots(rows: { trade: TradeDraft; now: number | null; profit: number | null }[], told = new Map<string, number>()): void {
  const perLot = rows.map(({ trade: t, now, profit }) => {
    const moved = now == null ? 0 : (now - t.entryPrice) * (t.direction === "buy" ? 1 : -1) * t.lots!;
    return profit != null && Math.abs(profit) >= 1 && profit / moved > 0 && moved ? profit / moved : null; // cents are too coarse to measure with
  });
  const known = new Map(rows.flatMap(({ trade: t }, i) => (perLot[i] ? [[t.symbol, perLot[i]!] as const] : [])));
  rows.forEach(({ trade: t }, i) => {
    const usual = told.get(t.symbol) || standardLot(t.symbol, t.entryPrice), one = perLot[i] ?? known.get(t.symbol) ?? usual;
    t.positionSize = t.lots! * (Math.abs(one / usual - 1) < 0.02 ? usual : one);
  });
}

/**
 * Turns trades in the account's currency into dollars, each at its own day's rate. Cent accounts (USC) are divided by 100.
 * False when the site has no rate for this currency; throws when the rates can't be read right now.
 */
export async function inDollars(trades: TradeDraft[], currency: string): Promise<boolean> {
  const rate = await perDollar(currency, trades.map(t => dayOf(t)));
  if (!rate) return false;
  for (const t of trades) {
    const units = rate(dayOf(t));
    t.fees /= units;
    t.positionSize /= units; // so that size × price is in dollars too
    if (t.realizedPnl != null) t.realizedPnl /= units;
  }
  return true;
}
const dayOf = (t: TradeDraft) => (t.closedAt ?? t.timestamp).toISOString().slice(0, 10);

/** Units of the account's currency in a dollar, for the days given (YYYY-MM-DD). Null when the site has no rate for it. */
export async function perDollar(currency: string, days: string[]): Promise<((day: string) => number) | null> {
  const cents = currency === "USC" ? 100 : 1, code = ["USC", "USDT", "USDC"].includes(currency) ? "USD" : currency;
  if (!CURRENCIES.some(c => c.code === code)) return null;
  if (code === "USD" || !days.length) return () => cents;
  const sorted = [...days].sort(), rates = await dailyRates(code, sorted[0], sorted.at(-1)!);
  return day => (rates[day] ?? 1) * cents;
}

/** The report's flows as they are stored: a cent account in whole units, and each with its dollars on its day. `each` comes from perDollar. */
export const flowsInDollars = (flows: Flow[], currency: string, each: (day: string) => number): Flow[] =>
  flows.map(f => ({ ...f, coin: currency === "USC" ? "USD" : currency, amount: currency === "USC" ? f.amount / 100 : f.amount, usd: f.amount / each(isoDay(f.at)) }));

const isoDay = (at: Date | number) => new Date(at).toISOString().slice(0, 10);
const DAY = 86_400_000;
/** One change of the balance. `told` is the balance MetaTrader 5 writes behind it. */
interface Change { at: Date; amount: number; credit: boolean; told: number | null }

/** The balance at the end of each day. Null when the entries don't add up to what MetaTrader says itself: then something is missing. */
function balanceDays(changes: Change[], version: 4 | 5, sum: { balance: number | null; equity: number | null; credit: number }, end: number): MtDay[] | null {
  const own = changes.filter(c => !c.credit);
  if (!own.length || (version === 5 && own[0].told == null)) return null;
  const start = own[0].told == null ? 0 : own[0].told - own[0].amount;
  let now = start;
  for (const c of own) {
    now += c.amount;
    if (c.told != null && Math.abs(c.told - now) > 0.03) return null;
    now = c.told ?? now;
  }
  const last = sum.balance != null && Math.abs(sum.balance - now) < 0.05;
  if (version === 4 && !last) return null; // MetaTrader 4 lists only the period chosen, and no balance before it
  const first = Math.floor(+changes[0].at / DAY) * DAY - DAY, days: MtDay[] = [];
  if (end - first > 40 * 366 * DAY) return null;
  let held = start, i = 0;
  for (let d = first; d <= end; d += DAY) {
    let at = d; // a day without entries keeps the balance of the one before
    for (; i < changes.length && +changes[i].at < d + DAY; i++) { held += changes[i].amount; at = +changes[i].at; }
    held = Math.round(held * 100) / 100;
    days.push({ day: isoDay(d), at: new Date(at), balance: held, equity: held });
  }
  const today = days.at(-1)!;
  today.at = new Date(end);
  if (last && sum.equity != null) today.equity = today.balance + sum.equity - sum.balance! - sum.credit;
  return days;
}

type Section = "closed" | "open" | "deals" | null;
function sectionOf(cells: string[]): Section | undefined {
  if (cells.filter(Boolean).length !== 1) return undefined;
  const t = cells.find(Boolean)!.toLowerCase().replace(/:$/, "");
  if (t === "closed transactions" || t === "positions") return "closed";
  if (t === "open trades" || t === "open positions") return "open";
  if (t === "deals") return "deals";
  return null; // another section (orders, working orders, summary…)
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** When the report was saved: "Date: 2026.12.28 15:04" in MT5, "2026 December 28, 15:04" in MT4. */
function savedAt(head: string, zone: string): Date | null {
  const five = /Date:\s*(\d{4}\.\d{2}\.\d{2} \d{1,2}:\d{2})/i.exec(head), four = /\b(\d{4}) ([A-Z][a-z]+) (\d{1,2}), (\d{1,2}:\d{2})/.exec(head), month = MONTHS.indexOf((four?.[2] ?? "").toLowerCase()) + 1;
  return five ? date(five[1], zone) : four && month ? date(`${four[1]}.${String(month).padStart(2, "0")}.${four[3].padStart(2, "0")} ${four[4]}`, zone) : null;
}

export function readMtReport(html: string, zone: string, now = Date.now()): MtReport {
  const text = html.replace(/^\uFEFF/, "");
  const version: 4 | 5 = /Trade History Report/i.test(text) || />\s*Deals\s*</i.test(text) ? 5 : 4;
  const head = clean(text.slice(0, 20_000));
  const account = /Account:\s*(\d+)/i.exec(head)?.[1] ?? null;
  const currency = (/Currency:\s*([A-Z]{3})/i.exec(head)?.[1]
    ?? /Account:\s*\d+\s*\(([A-Z]{3})/i.exec(head)?.[1] ?? "USD").toUpperCase();
  const report: MtReport = { version, account, currency, trades: [], flows: [], days: null, open: {}, issues: [], notes: [], skipped: 0 };

  const sized: Parameters<typeof sizeLots>[0] = [], rowsOf = new Map<string, number>();
  let section: Section = null;
  let col: Record<string, number> | null = null;
  const all = rows(text), changes: Change[] = [];
  /** Money that is not a trade's. What is no deposit or withdrawal (credits, corrections, yearly charges) changes the balance too, but nobody paid it in or took it out. */
  const paid = (ticket: string, at: Date, type: string, amount: number) => {
    const money = type === "balance";
    report.flows.push({
      key: "mt:" + hash(account ?? "", "money", ticket || `${at.getTime()}|${amount}`), exchange: "metatrader", at, amount, coin: currency, usd: null, symbol: null,
      wallet: money ? "account" : "metatrader", kind: !money ? "other" : amount > 0 ? "deposit" : "withdrawal", via: money ? "bank" : "OTHER",
    });
  };
  all.forEach((cells, line) => {
    const s = sectionOf(cells);
    if (s !== undefined) { section = s; col = null; return; }
    if (!section) return;
    const lower = cells.map(c => c.toLowerCase());
    if (lower.includes("type") && (lower.includes("symbol") || lower.includes("item"))) {
      const idx = (name: string, nth = 0) => lower.reduce<number[]>((a, c, i) => (c === name ? [...a, i] : a), [])[nth] ?? -1;
      col = {
        ticket: Math.max(idx("ticket"), idx("position"), idx("deal")),
        open: Math.max(idx("open time"), idx("time")),
        close: idx("close time") >= 0 ? idx("close time") : idx("time", 1),
        type: idx("type"),
        size: Math.max(idx("size"), idx("volume")),
        symbol: Math.max(idx("item"), idx("symbol")),
        entry: idx("price"),
        exit: idx("price", 1),
        commission: idx("commission"),
        taxes: idx("taxes"),
        swap: idx("swap"),
        profit: idx("profit"),
        fee: idx("fee"),
        balance: idx("balance"),
      };
      return;
    }
    if (!col) return;
    const c = col as Record<string, number>;
    const type = (cells[c.type] ?? "").toLowerCase();
    if (section === "deals") {
      const at = date(cells[c.open], zone), parts = [c.profit, c.swap, c.commission, c.fee].map(i => num(cells[i]) ?? NaN), told = cells[c.balance] ? num(cells[c.balance]) : null;
      if (!at || !type) return; // the line of totals, and what follows the list
      const amount = c.fee < 0 ? parts[0] + parts[1] + parts[2] : parts[0] + parts[1] + parts[2] + parts[3];
      changes.push({ at, amount, credit: type === "credit", told });
      if (type !== "buy" && type !== "sell" && amount) paid(cells[c.ticket] ?? "", at, type, amount);
      return;
    }
    if (section === "closed" && (type === "balance" || type === "credit")) { // MetaTrader 4: ticket, time, "balance", a comment, and the amount at the end
      const at = date(cells[c.open], zone), amount = num(cells.at(-1));
      if (at && amount) { changes.push({ at, amount, credit: type === "credit", told: null }); paid(cells[c.ticket] ?? "", at, type, amount); }
      return;
    }
    if (type !== "buy" && type !== "sell") {
      if (type) report.skipped++;
      return;
    }
    const opened = date(cells[c.open], zone);
    const closed = section === "closed" ? date(cells[c.close], zone) : null;
    const size = num(cells[c.size]), entry = num(cells[c.entry]), exit = num(cells[c.exit]);
    const commission = num(cells[c.commission]) ?? 0, taxes = num(cells[c.taxes]) ?? 0, swap = num(cells[c.swap]) ?? 0;
    const profit = num(cells[c.profit]);
    const ticket = cells[c.ticket] ?? "";
    if (!opened || !size || !entry || (section === "closed" && (!closed || exit == null || profit == null))) {
      report.issues.push({ row: line + 1, code: "mt_row", value: ticket || cells.join(" ").slice(0, 60) });
      return;
    }
    const { symbol, asset } = symbolOf(cells[c.symbol] ?? "");
    const isOpen = section === "open";
    const base = mtKey(account ?? "", ticket || `${symbol}|${opened.getTime()}|${size}|${entry}`), nth = rowsOf.get(base) ?? 0;
    if (!isOpen) rowsOf.set(base, nth + 1); // a position turned the other way has two rows with one number
    const trade: TradeDraft = {
      key: base + (nth ? `.${nth}` : "") + (isOpen ? ":open" : ""),
      timestamp: opened,
      closedAt: isOpen ? null : closed,
      exchange: "metatrader",
      instrumentType: "futures",
      asset, symbol,
      direction: type,
      positionSize: size, // sizeLots puts the amount here
      lots: size,
      entryPrice: entry,
      exitPrice: isOpen ? null : exit,
      // Commission and taxes are costs (written negative); swap is part of the position's result.
      fees: -(commission + taxes),
      realizedPnl: isOpen ? null : profit! + swap,
      leverage: 1,
      marginUsed: null,
      remarks: ticket ? `MT${version} ticket ${ticket}` : null,
      isOpen,
    };
    report.trades.push(trade);
    if (isOpen && exit && profit != null) report.open[trade.key] = [exit, profit + swap];
    if (version === 4 && closed) changes.push({ at: closed, amount: profit! + swap + commission + taxes, credit: false, told: null });
    sized.push({ trade, now: exit, profit });
  });
  sizeLots(sized);
  if (changes.length) {
    const sum = (name: string) => { for (const cells of all) { const i = cells.findIndex(c => c.toLowerCase() === name); if (i >= 0) return num(cells.slice(i + 1).find(Boolean) ?? "x"); } return null; };
    changes.sort((a, b) => +a.at - +b.at);
    const latest = +changes.at(-1)!.at;
    report.days = balanceDays(changes, version, { balance: sum("balance:"), equity: sum("equity:"), credit: sum("credit facility:") ?? 0 }, Math.max(latest, Math.min(+(savedAt(head, zone) ?? 0), now)));
  }
  if (report.trades.length) report.notes.push({ code: "mt_server_time", count: report.trades.length, value: zone });
  return report;
}
