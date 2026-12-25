import { wallToUtc } from "./user-time.ts";
import { hash, keyFills, type Exchange, type Fill, type Market, type TradeDraft } from "./round-trips.ts";
import type { RawFill } from "./exchange-fills.ts";

/**
 * Reads a trade file (CSV text) from Binance, Bybit, OKX, Bitget, KuCoin or a spreadsheet.
 *
 * Rule: never guess silently. A value that cannot be read rejects its row, a missing column
 * stops the import, and dates that could be read two ways are put to the customer.
 */

export const FIELDS = [
  "time", "closeTime", "symbol", "side", "quantity", "price", "entryPrice", "exitPrice",
  "fee", "feeCoin", "pnl", "netPnl", "leverage", "margin", "remarks",
] as const;
export type Field = typeof FIELDS[number];
export type DateOrder = "dmy" | "mdy";

export interface FileOptions {
  /** Give a Binance, OKX or KuCoin spot file's trades as `raw`, to be priced like the live ones (pairs such as ETHBTC, fees in BNB). */
  raw?: boolean;
  exchange: Exchange;
  market: Market;
  /** The customer's zone, used when nothing better is known. */
  userZone: string;
  /** Zone chosen by the customer for this file. */
  zone?: string;
  dateOrder?: DateOrder;
  /** Columns chosen by the customer, by header text. */
  columns?: Partial<Record<Field, string>>;
  now?: Date;
}

export interface RowIssue { row: number; code: string; value?: string }
export interface Note { code: string; count: number; value?: string }

export interface FileResult {
  /** Trades still in the exchange's own prices. Only with the option `raw`. */
  raw: RawFill[];
  /** Why nothing could be read at all. */
  problem: "empty" | "not_text" | "balance_log" | "too_many_rows" | null;
  headers: string[];
  mapping: Partial<Record<Field, string>>;
  missing: Field[];
  /** Set when every date could be day-first or month-first. Holds one example. */
  dateQuestion: string | null;
  zone: { value: string; fromFile: boolean };
  fills: Fill[];
  trades: TradeDraft[];
  issues: RowIssue[];
  notes: Note[];
  /** Rows that are not trades, such as deposits. */
  skipped: number;
}

export const MAX_ROWS = 50_000;

// ── text → rows ──────────────────────────────────────────────────────────────

interface Row { line: number; cells: string[] }

function splitRows(text: string, delimiter: string, limit = Infinity): Row[] {
  const rows: Row[] = [];
  let cells: string[] = [], cell = "", quoted = false, line = 1, start = 1;
  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some(c => c !== "")) rows.push({ line: start, cells });
    cells = []; cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (c === delimiter) { cells.push(cell.trim()); cell = ""; }
    else if (c === "\n") { endRow(); start = line; if (rows.length >= limit) return rows; }
    else if (c !== "\r") cell += c;
  }
  endRow();
  return rows;
}

// ── headers ──────────────────────────────────────────────────────────────────

const UTC_MARK = /\b(?:utc|gmt)\b\s*([+-]\s*\d{1,2})?(?::?(\d{2}))?/i;

/** Offset in minutes if the text names one, e.g. "Time(UTC+3)". */
function zoneIn(text: string): number | null {
  const m = text.replace(/_/g, " ").match(UTC_MARK);
  if (!m) return null;
  const hours = m[1] ? Number(m[1].replace(/\s/g, "")) : 0;
  return hours * 60 + Math.sign(hours || 1) * (m[1] && m[2] ? Number(m[2]) : 0);
}

const plain = (header: string) => header.toLowerCase().replace(/_/g, " ").replace(UTC_MARK, "")
  .replace(/\([^)]*\)/g, "").replace(/[^a-z0-9ؠ-ي]/g, "");

// Most specific name first: the first one present in the file wins.
const NAMES: Record<Field, string[]> = {
  time: ["opentime", "openedat", "opened", "opendate", "entrytime", "entrydate", "timestamp", "datetime", "date", "time",
    "createdtime", "createtime", "executiontime", "exectime", "tradetime", "tradedate", "filltime", "filledtime", "tradecreatedat", "ordertime", "التاريخ", "الوقت"],
  closeTime: ["closetime", "closedat", "closed", "closedtime", "closedate", "exittime", "exitdate", "filledsettlementtime", "settlementtime"],
  symbol: ["symbol", "pair", "tradingpair", "spotpairs", "contracts", "contract", "instrument", "instrumentid", "instid", "ticker", "market", "asset", "coin", "الرمز"],
  side: ["side", "direction", "action", "closingdirection", "positionside", "type", "tradetype", "الاتجاه"],
  quantity: ["executed", "filledquantity", "filledqty", "fillsize", "fillsz", "executedqty", "closedvol", "closedsize", "closedamount",
    "tradequantity", "tradeqty", "quantity", "qty", "orderquantity", "size", "positionsize", "units", "shares", "volume", "amount", "filledamount", "الكمية"],
  price: ["filledprice", "fillprice", "fillpx", "executedprice", "execprice", "tradeprice", "averageprice", "avgprice", "avgfilledprice", "price", "السعر"],
  entryPrice: ["entryprice", "avgentryprice", "averageentryprice", "openprice", "avgopenprice", "entry", "سعرالدخول"],
  exitPrice: ["exitprice", "avgcloseprice", "avgexitprice", "averageexitprice", "averagecloseprice", "closeprice", "closingprice", "exit", "سعرالخروج"],
  fee: ["fees", "fee", "commission", "commissions", "tradingfee", "tradingfees", "totalfee", "totalfees", "feepaid", "الرسوم"],
  feeCoin: ["feecoin", "feeunit", "feecurrency", "feeasset", "commissionasset"],
  pnl: ["realizedpnl", "realisedpnl", "realizedprofit", "realizedpl", "closedpnl", "closedpl", "closingpnl", "closingpl", "grosspnl", "pnl", "pl", "profit", "profitloss", "الربح"],
  netPnl: ["netpnl", "netpl", "netprofit"],
  leverage: ["leverage", "الرافعة"],
  margin: ["marginused", "margin"],
  remarks: ["remarks", "remark", "notes", "note", "comment"],
};
const KNOWN = new Set(Object.values(NAMES).flat());

const NOT_A_TRADE = /^(deposit|withdraw|transfer|funding|interest|airdrop|rebate|exchange ?(in|out)$)/i;

// ── values ───────────────────────────────────────────────────────────────────

/** Eastern Arabic digits and separators to the Western ones. */
const latin = (s: string) => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0)).replace(/٫/g, ".").replace(/٬/g, ",");

const EMPTY = /^(?:|-+|—|n\/?a|null|none|nan)$/i;
const GROUPED = /^\d{1,3}(?:,\d{3})+$/;

/** Does this file write 0,5 for a half? Decided once for the whole file. */
function usesDecimalComma(values: string[], delimiter: string): boolean {
  let comma = 0, dot = 0, unclear = 0;
  for (const raw of values) {
    const n = latin(raw).match(/\d[\d.,]*/)?.[0];
    if (!n) continue;
    const c = n.lastIndexOf(","), d = n.lastIndexOf(".");
    if (c >= 0 && d >= 0) { if (c > d) comma++; else dot++; }
    else if (c >= 0) { if (!GROUPED.test(n) || n.startsWith("0")) comma++; else unclear++; }
    else if (d >= 0) dot++;
  }
  return comma > 0 ? comma > dot : unclear > 0 && dot === 0 && delimiter === ";";
}

/** Reads "40,000.50", "-$10", "(5)", "0.5BTC". Returns undefined when it is not a number. */
function readNumber(raw: string, decimalComma: boolean, coin?: string): { value: number; unit: string } | null | undefined {
  let s = latin(raw).trim();
  if (EMPTY.test(s)) return null;
  let unit = "";
  if (coin && s.toUpperCase().endsWith(coin)) { unit = coin; s = s.slice(0, -coin.length); }
  const negative = /^\(.*\)$/.test(s);
  s = s.replace(/[()\s '’]/g, "").replace(/−/g, "-");
  const m = s.match(/^([+-]?)(?:[$€£]|US\$|USD[TC]?)?([+-]?)([\d.,]+(?:e[+-]?\d+)?)([a-z%][a-z0-9%]*)?$/i);
  if (!m) return undefined;
  let digits = m[3];
  if (decimalComma) digits = digits.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
  else {
    const whole = digits.split(/[.e]/i)[0];
    if (whole.includes(",") && !GROUPED.test(whole)) return undefined;
    digits = digits.replace(/,/g, "");
  }
  const value = Number(digits);
  if (!Number.isFinite(value)) return undefined;
  return { value: (m[1] === "-" || m[2] === "-" || negative ? -1 : 1) * value, unit: unit || (m[4] ?? "").toUpperCase() };
}

type SideInfo = { side: "buy" | "sell"; positionSide: string; closes: boolean };

function readSide(raw: string): SideInfo | null {
  const s = raw.toLowerCase().replace(/[_\-]+/g, " ").trim();
  const both = s.match(/^(open|close|buy|sell)\s*\/?\s*(long|short)$/);
  if (both) {
    const opens = both[1] === "open" || (both[1] === "buy") === (both[2] === "long");
    const long = both[2] === "long";
    const closes = both[1] === "close" || (both[1] !== "open" && !opens);
    return { side: long !== closes ? "buy" : "sell", positionSide: both[2], closes };
  }
  if (["buy", "b", "long", "bid", "bought", "شراء"].includes(s)) return { side: "buy", positionSide: "", closes: false };
  if (["sell", "s", "short", "ask", "sold", "بيع"].includes(s)) return { side: "sell", positionSide: "", closes: false };
  return null;
}

// ── dates ────────────────────────────────────────────────────────────────────

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NUMERIC_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?=$|[\sT,])/;
const SHORT_YEAR_FIRST = /^\d{2}-\d{2}-\d{2}(?=$|[\sT])/; // Binance writes 26-11-05

function readDate(raw: string, order: DateOrder, yearFirst: boolean, zone: string | number): Date | null {
  // Bybit's closed P&L writes the time first: "12:25 2025-01-05".
  const s = latin(raw).trim().replace(/^(\d{1,2}:\d{2}(?::\d{2})?)\s+(\d{4}-\d{1,2}-\d{1,2})$/, "$2 $1");
  if (/^\d{13}$/.test(s)) return new Date(Number(s));
  if (/^\d{10}$/.test(s)) return new Date(Number(s) * 1000);

  let y: number, mo: number, d: number, rest: string;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/);
  if (m) [y, mo, d, rest] = [+m[1], +m[2], +m[3], m[4]];
  else if (yearFirst && SHORT_YEAR_FIRST.test(s)) [y, mo, d, rest] = [2000 + +s.slice(0, 2), +s.slice(3, 5), +s.slice(6, 8), s.slice(8)];
  else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(.*)$/))) {
    const a = +m[1], b = +m[2];
    [d, mo] = order === "dmy" ? [a, b] : [b, a];
    y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    rest = m[4];
  } else if ((m = s.match(/^(\d{1,2})[-\s]([a-z]{3,9})\.?[-\s,]+(\d{4}|\d{2})(.*)$/i))) {
    [d, mo, y, rest] = [+m[1], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[3] < 100 ? 2000 + +m[3] : +m[3], m[4]];
  } else if ((m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(.*)$/i))) {
    [mo, d, y, rest] = [MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2], +m[3], m[4]];
  } else return null;

  let h = 0, mi = 0, sec = 0, ms = 0, offset: number | null = null;
  rest = rest.replace(/^[\sT,]+/, "").trim();
  if (rest) {
    const t = rest.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?\s*(am|pm)?\s*(z|utc|gmt)?\s*(?:([+-]\d{1,2}):?(\d{2})?)?$/i);
    if (!t) return null;
    [h, mi, sec] = [+t[1], +t[2], +(t[3] ?? 0)];
    ms = t[4] ? Math.floor(Number("0." + t[4]) * 1000) : 0;
    if (t[5]) { if (h < 1 || h > 12) return null; h = (h % 12) + (t[5].toLowerCase() === "pm" ? 12 : 0); }
    if (t[6]) offset = 0;
    if (t[7]) offset = +t[7] * 60 + (t[7].startsWith("-") ? -1 : 1) * +(t[8] ?? 0);
  }
  if (h > 23 || mi > 59 || sec > 59) return null;
  const wall = Date.UTC(y, mo - 1, d, h, mi, sec, ms);
  const check = new Date(wall);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return new Date(wallToUtc(wall, offset ?? zone));
}

/** "ask" when every date could be read both ways and the two readings differ. */
function findDateOrder(values: string[], now: Date): DateOrder | { ask: string } {
  let dayFirst = 0, monthFirst = 0, example = "";
  let futureDmy = false, futureMdy = false;
  const limit = now.getTime() + 86_400_000;
  for (const raw of values) {
    const s = latin(raw).trim();
    const m = s.match(NUMERIC_DATE);
    if (!m) continue;
    const a = +m[1], b = +m[2], y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    if (a > 12) dayFirst++;
    else if (b > 12) monthFirst++;
    else if (a !== b) {
      example ||= raw;
      futureDmy ||= Date.UTC(y, b - 1, a) > limit;
      futureMdy ||= Date.UTC(y, a - 1, b) > limit;
    }
  }
  if (dayFirst || monthFirst) return dayFirst >= monthFirst ? "dmy" : "mdy";
  if (!example) return "dmy";
  if (futureDmy !== futureMdy) return futureDmy ? "mdy" : "dmy"; // trades cannot be in the future
  return { ask: example };
}

// ── symbols and fees ─────────────────────────────────────────────────────────

const DOLLARS = ["FDUSD", "USDT", "USDC", "BUSD", "TUSD", "USDE", "USDS", "DAI", "USD"];
const OTHER_QUOTES = ["EUR", "GBP", "TRY", "BRL", "JPY", "AUD", "RUB", "UAH", "PLN", "RON", "ARS", "ZAR", "MXN", "SAR", "AED", "BTC", "ETH", "BNB", "SOL", "TRX"];

export interface SymbolInfo { symbol: string; asset: string; quote: string | null; futures: boolean; coinMargined: boolean }

export function readSymbol(raw: string, exchange: Exchange, market: Market): SymbolInfo | null {
  const written = raw.toUpperCase().trim().replace(/\s*PERPETUAL$/, "-PERP");
  // OKX's futures settled in dollars: BTC-USD_UM-261225, and BTC-USD_UM_XPERP-310912, which goes on like a perpetual.
  const inDollars = /-USD_UM/.test(written);
  const text = written.replace(/-USD_UM_XPERP-\d+$/, "-USD-PERP").replace(/-USD_UM-/, "-USD-");
  if (!text) return null;
  const parts = text.split(/[-/_\s]+/).filter(Boolean);
  const futures = parts.slice(1).some(p => /^(SWAP|PERP|\d{6,8})$/.test(p));
  const core = parts.filter((p, i) => i === 0 || !/^(SWAP|PERP)$/.test(p));
  const dated = core.length > 1 && /^\d{6,8}$/.test(core[core.length - 1]);
  if (dated) core.pop();

  let asset = core[0], quote: string | null = core[1] ?? null;
  if (!quote) {
    const crypto = exchange !== "manual";
    quote = [...DOLLARS, ...(crypto ? OTHER_QUOTES : [])].find(q => asset.length > q.length && asset.endsWith(q)) ?? null;
    if (quote) asset = asset.slice(0, -quote.length);
  }
  const symbol = dated ? parts.join("-") : core.length > 1 ? core.join("") : text.replace(/[-_](SWAP|PERP)$/, "");
  return {
    symbol, asset, quote, futures,
    coinMargined: !inDollars && exchange !== "manual" && quote === "USD" && (futures || market === "futures"),
  };
}

/** A fee in dollars, or null when it was paid in a coin whose price is not in the row. */
export function feeInDollars(amount: number, coin: string, s: SymbolInfo, price: number): number | null {
  const c = coin.toUpperCase();
  if (!c || c === s.quote || DOLLARS.includes(c)) return amount;
  return c === s.asset ? amount * price : null;
}

/** Finds the delimiter and the header line: whichever pair names the most columns we know. */
function findHeader(text: string, chosen: string[] = []) {
  let best = { delimiter: ",", index: 0, score: 0, width: 0 };
  for (const delimiter of [",", ";", "\t", "|"]) {
    splitRows(text, delimiter, 20).forEach(({ cells }, index) => {
      const score = new Set(cells.map(plain).filter(h => KNOWN.has(h))).size + cells.filter(c => chosen.includes(c)).length;
      const looksLikeHeader = cells.length > 2 && cells.every(c => !/^[-+]?[\d.,]+$/.test(c));
      if (cells.length > 1 && (score > best.score || (score === best.score && looksLikeHeader && cells.length > best.width))) {
        best = { delimiter, index, score, width: cells.length };
      }
    });
  }
  return best;
}

const clean = (input: string) => input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

export interface Source { exchange: "binance" | "bybit" | "okx" | "kucoin"; market: "spot" | "futures" }

/**
 * Which exchange's own layout this file has, or null when it fits none (a spreadsheet, or an
 * exchange whose layout we have not seen). Only column names that no other exchange uses together
 * count, so a file is never given to the wrong exchange on a guess.
 */
export function detectSource(input: string): Source | null {
  const text = clean(input);
  const best = findHeader(text);
  const rows = splitRows(text, best.delimiter, best.index + 200);
  const header = rows[best.index];
  if (!header || best.width < 3) return null;
  const names = header.cells.map(plain);
  const has = (...all: string[]) => all.every(n => names.includes(n));
  const cells = (name: string) => rows.slice(best.index + 1).map(r => r.cells[names.indexOf(name)] ?? "");

  if (has("avgfilledprice", "filledamount", "filledvolume", "filledtime") || has("tradecreatedat", "symbol", "size", "funds", "feecurrency")) return { exchange: "kucoin", market: "spot" };
  if (has("spotpairs")) return { exchange: "bybit", market: "spot" };
  if (has("contracts", "closingdirection") || has("contracts", "tradeprice", "tradequantity")
    || has("market", "orderquantity", "entryprice", "exitprice", "tradetype", "tradetime")) return { exchange: "bybit", market: "futures" };
  if (has("contract", "cashflow", "walletbalance", "feepaid")) {
    return { exchange: "bybit", market: cells("direction").some(v => /open|close/i.test(v)) ? "futures" : "spot" };
  }
  if (has("tradingunit", "feeunit") || has("instid", "fillpx", "fillsz")) {
    const symbols = cells(names.includes("symbol") ? "symbol" : "instid");
    return { exchange: "okx", market: symbols.some(v => /-(SWAP|PERP|\d{6,8})$/i.test(v.trim())) ? "futures" : "spot" };
  }
  if (has("date", "pair", "side", "price", "executed", "amount", "fee")) return { exchange: "binance", market: "spot" };
  if (has("date", "type", "price", "amount", "total", "fee", "feecoin") && (has("market") || has("pair"))) return { exchange: "binance", market: "spot" };
  if (has("side", "price", "quantity", "amount", "fee", "realizedprofit") && (has("symbol") || has("pair"))) return { exchange: "binance", market: "futures" };
  return null;
}

// ── the whole file ───────────────────────────────────────────────────────────

export function readTradeFile(input: string, o: FileOptions): FileResult {
  const now = o.now ?? new Date();
  const result: FileResult = {
    problem: null, headers: [], mapping: {}, missing: [], dateQuestion: null,
    zone: { value: o.zone ?? o.userZone, fromFile: false },
    fills: [], raw: [], trades: [], issues: [], notes: [], skipped: 0,
  };
  const text = clean(input);
  if (text.startsWith("PK") || text.includes("\u0000")) return { ...result, problem: "not_text" };

  const best = findHeader(text, Object.values(o.columns ?? {}));
  const rows = splitRows(text, best.delimiter, MAX_ROWS + 25);
  const header = rows[best.index];
  const body = rows.slice(best.index + 1);
  if (!header || best.width < 2 || body.length === 0) return { ...result, problem: "empty" };
  if (body.length > MAX_ROWS) return { ...result, problem: "too_many_rows" };

  const headers = header.cells.map((h, i) => h || `#${i + 1}`);
  const names = headers.map(plain);
  result.headers = headers;

  // Match columns.
  const at: Partial<Record<Field, number>> = {};
  for (const field of FIELDS) {
    const chosen = o.columns?.[field];
    if (chosen !== undefined) { const i = headers.indexOf(chosen); if (i >= 0) at[field] = i; continue; }
    for (const name of NAMES[field]) {
      const i = names.indexOf(name);
      if (i < 0) continue;
      // "Type" can be the direction or "Limit/Market"; accept it only if its values are directions.
      if (field === "side" && !body.slice(0, 200).some(r => readSide(r.cells[i] ?? ""))) continue;
      at[field] = i;
      break;
    }
  }
  for (const f of FIELDS) if (at[f] !== undefined) result.mapping[f] = headers[at[f]!];

  if (names.includes("operation") && names.includes("change") || (names.includes("transactionid") && at.price === undefined && at.entryPrice === undefined)) {
    return { ...result, problem: "balance_log" };
  }
  const positions = at.entryPrice !== undefined;
  const missing: Field[] = [];
  if (at.time === undefined && at.closeTime === undefined) missing.push("time");
  if (at.symbol === undefined) missing.push("symbol");
  // Bybit's newer closed P&L names no direction, but the prices and the stated result give it away.
  const sideFromResult = at.side === undefined && o.exchange === "bybit" && positions && at.exitPrice !== undefined && at.pnl !== undefined;
  if (at.side === undefined && !sideFromResult) missing.push("side");
  if (at.quantity === undefined) missing.push("quantity");
  if (!positions && at.price === undefined) missing.push(at.exitPrice !== undefined || at.pnl !== undefined ? "entryPrice" : "price");
  if (missing.length) return { ...result, missing };

  const cell = (r: Row, f: Field) => (at[f] === undefined ? "" : r.cells[at[f]!] ?? "");
  const extra = (r: Row, name: string) => { const i = names.indexOf(name); return i < 0 ? "" : r.cells[i] ?? ""; };

  // Separate "Date" and "Time" columns belong together.
  const timeOfDay = names[at.time ?? -1] === "date" ? names.indexOf("time") : -1;
  const when = (r: Row) => {
    const t = timeOfDay >= 0 ? r.cells[timeOfDay] ?? "" : "";
    return /^\d{1,2}:\d{2}/.test(t) ? `${cell(r, "time")} ${t}` : cell(r, "time");
  };

  const numeric: Field[] = ["quantity", "price", "entryPrice", "exitPrice", "fee", "pnl", "netPnl", "margin"];
  const decimalComma = usesDecimalComma(body.slice(0, 5000).flatMap(r => numeric.map(f => cell(r, f))), best.delimiter);

  // Time zone: the file's own statement wins, then the customer's choice, then the usual one.
  const stated = [at.time, at.closeTime].map(i => (i === undefined ? null : zoneIn(headers[i]))).find(z => z !== null)
    ?? rows.slice(0, best.index).map(r => zoneIn(r.cells.join(" "))).find(z => z !== null) ?? null;
  const usual = o.exchange === "binance" || o.exchange === "bybit" ? "UTC" : o.exchange === "kucoin" ? "Asia/Singapore" : o.userZone;
  const zone: string | number = stated ?? o.zone ?? usual;
  result.zone = typeof zone === "number"
    ? { value: zone === 0 ? "UTC" : `UTC${zone > 0 ? "+" : "-"}${Math.floor(Math.abs(zone) / 60)}${zone % 60 ? ":" + String(Math.abs(zone % 60)).padStart(2, "0") : ""}`, fromFile: true }
    : { value: zone, fromFile: false };

  const yearFirst = o.exchange === "binance" && o.dateOrder === undefined;
  let order = o.dateOrder;
  if (!order) {
    const dates = body.flatMap(r => [cell(r, "time"), cell(r, "closeTime")]).filter(v => v && !(yearFirst && SHORT_YEAR_FIRST.test(v)));
    const found = findDateOrder(dates, now);
    if (typeof found === "object") return { ...result, dateQuestion: found.ask };
    order = found;
  }

  const notes = new Map<string, Note>();
  const note = (code: string, value?: string) => {
    const k = `${code}|${value ?? ""}`;
    const n = notes.get(k);
    if (n) n.count++; else notes.set(k, { code, value, count: 1 });
  };
  const latest = now.getTime() + 86_400_000;
  const fills: Omit<Fill, "key">[] = [];
  const drafts: Omit<TradeDraft, "key">[] = [];
  const closingColumn = names[at.side!] === "closingdirection";
  const hasPnl = at.pnl !== undefined || at.netPnl !== undefined;

  for (const r of body) {
    const reject = (code: string, value?: string) => {
      result.issues.push({ row: r.line, code, ...(value ? { value: value.slice(0, 60) } : {}) });
    };
    if (["type", "tradetype", "action"].some(n => NOT_A_TRADE.test(extra(r, n)))) { result.skipped++; continue; }

    const rawSide = cell(r, "side");
    const side: SideInfo | null = sideFromResult ? { side: "buy", positionSide: "", closes: false } : readSide(rawSide);
    if (!side) { reject("side", rawSide); continue; }

    const s = readSymbol(cell(r, "symbol"), o.exchange, o.market);
    if (!s) { reject("symbol"); continue; }
    if (s.coinMargined) { reject("coin_margined", s.symbol); continue; }
    const asRaw = !!o.raw && ["binance", "okx", "kucoin"].includes(o.exchange) && o.market === "spot" && !positions && !s.futures;
    if (s.quote && !DOLLARS.includes(s.quote) && !asRaw) { reject("not_dollars", s.symbol); continue; }
    // Exchanges only state a profit per fill for futures.
    const market: Market = o.market === "spot" && o.exchange !== "manual" && (s.futures || (hasPnl && !positions && side.positionSide !== "")) ? "futures" : o.market;

    const unit = (extra(r, "tradingunit") || extra(r, "unit")).toUpperCase();
    if (unit && market === "spot" && unit !== s.asset) { result.skipped++; continue; } // OKX lists the dollar side of a spot trade as its own row
    if (/^(CONT|CONTRACT|张)/.test(unit)) { reject("contracts", s.symbol); continue; }

    const rawOpen = when(r), rawClose = cell(r, "closeTime");
    const open = rawOpen ? readDate(rawOpen, order, yearFirst, zone) : null;
    const close = rawClose ? readDate(rawClose, order, yearFirst, zone) : null;
    if ((rawOpen && !open) || (rawClose && !close) || (!open && !close)) { reject("date", (rawOpen && !open ? rawOpen : rawClose) || rawOpen); continue; }
    const main = open ?? close!;
    if (main.getTime() > latest || (close && close.getTime() > latest)) { reject("future", rawOpen || rawClose); continue; }
    if (main.getUTCFullYear() < 2000) { reject("date", rawOpen || rawClose); continue; }

    const bad: Field[] = [];
    const num = (f: Field, coin?: string) => {
      const v = readNumber(cell(r, f), decimalComma, coin);
      if (v === undefined) bad.push(f);
      return v ?? null;
    };
    const quantityCell = num("quantity", s.asset);
    const quantity = quantityCell ? Math.abs(quantityCell.value) : 0;
    const price = positions ? num("entryPrice") : num("price");
    const exit = positions ? num("exitPrice") : null;
    const feeCell = num("fee"), pnlCell = num("pnl"), netCell = num("netPnl"), leverageCell = num("leverage"), marginCell = num("margin");
    if (bad.length) { reject("number", `${result.mapping[bad[0]]}: ${cell(r, bad[0])}`); continue; }
    if (!(quantity > 0) && /cancel|reject|expire|new/i.test(extra(r, "status"))) { result.skipped++; continue; }
    if (!(quantity > 0)) { reject("quantity", cell(r, "quantity")); continue; }
    if (!price || !(price.value > 0)) { reject("price", positions ? cell(r, "entryPrice") : cell(r, "price")); continue; }
    if (exit && !(exit.value > 0)) { reject("price", cell(r, "exitPrice")); continue; }

    // OKX shows a cost as a negative number, the others as a positive one. A spreadsheet may do either.
    const cost = (v: number) => (o.exchange === "okx" ? -v : o.exchange === "manual" || o.exchange === "bitget" ? Math.abs(v) : v);
    const coin = cell(r, "feeCoin") || feeCell?.unit || "";
    const rowFee = feeCell ? cost(feeCell.value) : 0;
    const parts = ["openingfee", "closingfee", "openfee", "closefee", "cumclosedpzopenfeeinfo", "cumclosedpztradefeeinfo"].map(n => readNumber(extra(r, n), decimalComma)).filter(v => v != null);
    const feeKnown = feeCell != null || parts.length > 0;
    if (asRaw) {
      result.raw.push({ symbol: o.exchange === "binance" ? s.symbol : `${s.asset}-${s.quote}`, time: main.getTime(), side: side.side, quantity, price: price.value, fee: rowFee, feeCoin: coin.toUpperCase(), pnl: null, positionSide: "", closes: false });
      continue;
    }
    let fee = feeCell ? feeInDollars(rowFee, coin, s, price.value) : parts.reduce((sum, v) => sum + cost(v!.value), 0);
    if (fee === null) { note("fee_coin", coin.toUpperCase()); fee = 0; }
    const leverage = leverageCell && leverageCell.value >= 1 ? leverageCell.value : null;

    if (!positions) {
      fills.push({
        exchange: o.exchange, market, symbol: s.symbol, asset: s.asset,
        positionSide: side.positionSide || hedgeSide(extra(r, "positionside")),
        executedAt: main, side: side.side, quantity, price: price.value, fee,
        feeInCoin: market === "spot" && side.side === "buy" && coin.toUpperCase() === s.asset ? rowFee : 0,
        pnl: market === "spot" ? null : pnlCell?.value ?? null, closes: side.closes, leverage,
      });
      continue;
    }

    // A finished (or still open) position per row.
    let long = side.positionSide ? side.positionSide === "long" : (side.side === "buy") !== closingColumn;
    const gross = exit ? (exit.value - price.value) * quantity : null;
    const statedPnl = pnlCell?.value ?? netCell?.value ?? null;
    if (sideFromResult) {
      // Without a price move or a result, both directions fit: leave the row out rather than guess.
      if (!gross || statedPnl === null) { reject("side"); continue; }
      long = Math.abs(gross - fee - statedPnl) <= Math.abs(-gross - fee - statedPnl);
    }
    if (!sideFromResult && gross !== null && statedPnl !== null && o.exchange !== "manual" && Math.abs(gross) > 0
      && Math.abs((long ? -gross : gross) - statedPnl) < Math.abs((long ? gross : -gross) - statedPnl) / 4) {
      long = !long; // the direction column named the closing order
    }
    const expected = gross === null ? null : long ? gross : -gross;
    let pnl = expected;
    if (statedPnl !== null) {
      const net = pnlCell ? expected !== null && feeKnown && fee > 0 && Math.abs(statedPnl - (expected - fee)) < Math.abs(statedPnl - expected) : true;
      pnl = net ? statedPnl + fee : statedPnl;
      // Bybit's closed P&L is after fees, and older files do not list the fees.
      if (pnlCell && !feeKnown && o.exchange === "bybit" && expected !== null) {
        const implied = expected - statedPnl;
        if (implied > 0 && implied < price.value * quantity * 0.01) { pnl = expected; fee = implied; }
      }
      if (expected !== null && Math.abs(pnl - expected) > Math.max(1, Math.abs(expected) * 0.05) && o.exchange === "manual") note("pnl_differs");
    }
    const isOpen = !exit && statedPnl === null;
    if (isOpen && close) { reject("no_exit"); continue; }
    // Bybit's closed P&L gives one time per trade, so how long it was held is not in the file.
    if (!isOpen && !(open && close && close > open)) note(o.exchange === "bybit" ? "bybit_one_time" : "no_close_time");
    drafts.push({
      timestamp: main, closedAt: !isOpen && open && close && close > open ? close : null,
      exchange: o.exchange, instrumentType: market, asset: s.asset, symbol: s.symbol,
      direction: long ? "buy" : "sell", positionSize: quantity, entryPrice: price.value,
      exitPrice: exit?.value ?? null, fees: fee, realizedPnl: isOpen ? null : pnl,
      leverage: leverage ?? 1, marginUsed: marginCell?.value ?? null,
      remarks: cell(r, "remarks") || null, isOpen,
    });
  }

  // Exports are often newest first. Keep the true order for fills in the same second.
  if (fills.length > 1 && fills[0].executedAt > fills[fills.length - 1].executedAt) fills.reverse();
  if (result.raw.length > 1 && result.raw[0].time > result.raw.at(-1)!.time) result.raw.reverse();
  result.fills = keyFills(fills);
  result.trades = keyTrades(drafts);
  result.notes = [...notes.values()];
  return result;
}

function hedgeSide(raw: string): string {
  const s = raw.toLowerCase().trim();
  return s === "long" || s === "short" ? s : "";
}

/** What a position looked like when it was opened. An open row later re-imported as closed is the same trade. */
export const openKey = (t: Pick<TradeDraft, "exchange" | "symbol" | "timestamp" | "direction" | "positionSize" | "entryPrice">) =>
  "row:open:" + hash(t.exchange, t.symbol, t.timestamp.getTime(), t.direction, t.positionSize, t.entryPrice);

function keyTrades(drafts: Omit<TradeDraft, "key">[]): TradeDraft[] {
  const seen = new Map<string, number>();
  return drafts.map(t => {
    const base = t.isOpen ? openKey(t)
      : "row:" + hash(t.exchange, t.symbol, t.timestamp.getTime(), t.closedAt?.getTime() ?? "", t.direction, t.positionSize, t.entryPrice, t.exitPrice ?? "", t.realizedPnl?.toFixed(6) ?? "");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return { ...t, key: n ? `${base}.${n}` : base };
  });
}
