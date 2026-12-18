import { createHmac } from "node:crypto";
import { feeInDollars, readSymbol, type Note, type RowIssue } from "./trade-file.ts";
import { keyFills, type Fill, type Market } from "./round-trips.ts";

/**
 * Reads a customer's executed trades straight from Binance or Bybit with a read-only key.
 * Keys are used for these requests only; they are never stored or logged.
 */

export interface ApiRequest {
  exchange: "binance" | "bybit";
  market: Extract<Market, "spot" | "futures">;
  apiKey: string;
  apiSecret: string;
  /** Empty means the exchange's full available history. */
  since: Date | null;
  until: Date | null;
  symbols: string[];
}

export interface ApiResult { fills: Fill[]; notes: Note[]; issues: RowIssue[]; checked: string[] }

/** A problem the customer can act on. `code` is translated by the site. */
export class ExchangeError extends Error {
  readonly code: "bad_key" | "region_blocked" | "rate_limited" | "exchange_error";
  constructor(code: ExchangeError["code"], message = "") {
    super(message);
    this.code = code;
  }
}

const DAY = 86_400_000;
const WEEK = 7 * DAY;
export const DEFAULT_SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];
// Enough for 50,000 trades per symbol. Stops a surprise from looping for ever.
const MAX_PAGES = 50;

type Fetch = typeof fetch;
const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex");

export async function fetchFills(r: ApiRequest, request: Fetch = fetch, now = Date.now()): Promise<ApiResult> {
  const raw = r.exchange === "binance" ? await binance(r, request, now) : await bybit(r, request, now);
  const notes = new Map<string, Note>();
  const issues: RowIssue[] = [];
  const fills: Omit<Fill, "key">[] = [];
  raw.rows.sort((a, b) => a.time - b.time);
  for (const x of raw.rows) {
    const s = readSymbol(x.symbol, r.exchange, r.market);
    if (!s) continue;
    if (s.quote && !["USDT", "USDC", "FDUSD", "BUSD", "TUSD", "USDE", "USDS", "DAI", "USD"].includes(s.quote)) {
      issues.push({ row: 0, code: "not_dollars", value: s.symbol });
      continue;
    }
    let fee = feeInDollars(x.fee, x.feeCoin, s, x.price);
    if (fee === null) {
      const coin = x.feeCoin.toUpperCase();
      const n = notes.get(coin);
      if (n) n.count++; else notes.set(coin, { code: "fee_coin", value: coin, count: 1 });
      fee = 0;
    }
    fills.push({
      exchange: r.exchange, market: r.market, symbol: s.symbol, asset: s.asset,
      positionSide: x.positionSide, executedAt: new Date(x.time), side: x.side,
      quantity: x.quantity, price: x.price, fee,
      feeInCoin: r.market === "spot" && x.side === "buy" && x.feeCoin.toUpperCase() === s.asset ? x.fee : 0,
      pnl: x.pnl, closes: x.closes, leverage: null,
    });
  }
  const list = [...notes.values()];
  if (raw.limitedDays) list.push({ code: "history_limit", value: String(raw.limitedDays), count: 1 });
  return { fills: keyFills(fills), notes: list, issues, checked: raw.checked };
}

interface RawFill {
  symbol: string; time: number; side: "buy" | "sell"; quantity: number; price: number;
  fee: number; feeCoin: string; pnl: number | null; positionSide: string; closes: boolean;
}
interface RawResult { rows: RawFill[]; checked: string[]; limitedDays: number | null }

async function getJson(request: Fetch, url: string, headers: Record<string, string>): Promise<{ status: number; body: any }> {
  let resp: Response;
  try {
    resp = await request(url, { headers, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ExchangeError("exchange_error");
  }
  if (resp.status === 451 || resp.status === 403) throw new ExchangeError("region_blocked");
  if (resp.status === 429 || resp.status === 418) throw new ExchangeError("rate_limited");
  return { status: resp.status, body: await resp.json().catch(() => null) };
}

// ── Binance ──────────────────────────────────────────────────────────────────

async function binance(r: ApiRequest, request: Fetch, now: number): Promise<RawResult> {
  const futures = r.market === "futures";
  const base = futures ? "https://fapi.binance.com/fapi/v1/userTrades" : "https://api.binance.com/api/v3/myTrades";
  const call = async (params: Record<string, string | number>) => {
    const query = new URLSearchParams({ ...params, limit: "1000", recvWindow: "10000", timestamp: String(Date.now()) } as Record<string, string>).toString();
    const { body } = await getJson(request, `${base}?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
    if (Array.isArray(body)) return body as any[];
    if (body?.code === -1121) return null; // unknown symbol
    if ([-2014, -2015, -1022, -2008].includes(body?.code)) throw new ExchangeError("bad_key");
    throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
  };

  const until = Math.min(r.until?.getTime() ?? now, now);
  // Binance futures only answers for the last three months.
  const oldest = now - 89 * DAY;
  const since = futures ? Math.max(r.since?.getTime() ?? oldest, oldest) : r.since?.getTime() ?? 0;
  const rows: RawFill[] = [], checked: string[] = [];

  for (const symbol of r.symbols.length ? r.symbols : DEFAULT_SYMBOLS) {
    const seen = new Map<number, any>();
    let known = true;
    if (futures) {
      // At most seven days per request; a full page continues from its last trade.
      for (let start = since, page = 0; start < until && page < MAX_PAGES; page++) {
        const end = Math.min(start + WEEK - 1, until);
        const part = await call({ symbol, startTime: start, endTime: end });
        if (!part) { known = false; break; }
        for (const t of part) seen.set(t.id, t);
        const last = part.at(-1)?.time ?? start;
        start = part.length >= 1000 ? Math.max(last, start + 1) : end + 1;
      }
    } else {
      // Spot dates are limited to one day per request, so walk the history by trade number instead.
      for (let fromId = 0, page = 0; page < MAX_PAGES; page++) {
        const part = await call({ symbol, fromId });
        if (!part) { known = false; break; }
        for (const t of part) seen.set(t.id, t);
        if (part.length < 1000) break;
        fromId = part[part.length - 1].id + 1;
      }
    }
    if (!known) continue;
    checked.push(symbol);
    for (const t of seen.values()) {
      if (t.time < since || t.time > until) continue;
      const positionSide = t.positionSide === "LONG" ? "long" : t.positionSide === "SHORT" ? "short" : "";
      const buy = futures ? (t.side ? t.side === "BUY" : Boolean(t.buyer)) : Boolean(t.isBuyer);
      rows.push({
        symbol, time: t.time, side: buy ? "buy" : "sell", quantity: Number(t.qty), price: Number(t.price),
        fee: Number(t.commission ?? 0), feeCoin: String(t.commissionAsset ?? ""),
        pnl: futures ? Number(t.realizedPnl ?? 0) : null, positionSide,
        closes: positionSide !== "" && (positionSide === "long") !== buy,
      });
    }
  }
  return { rows, checked, limitedDays: futures && (r.since === null || r.since.getTime() < oldest) ? 89 : null };
}

// ── Bybit ────────────────────────────────────────────────────────────────────

async function bybit(r: ApiRequest, request: Fetch, now: number): Promise<RawResult> {
  const window = "10000";
  const until = Math.min(r.until?.getTime() ?? now, now);
  const oldest = now - 729 * DAY; // two years is all Bybit keeps
  const since = Math.max(r.since?.getTime() ?? oldest, oldest);
  const rows: RawFill[] = [];
  const seen = new Set<string>();

  for (const symbol of r.symbols.length ? r.symbols : [""]) {
    for (let start = since; start < until; start += WEEK) {
      let cursor = "";
      for (let page = 0; page < MAX_PAGES; page++) {
        const query = new URLSearchParams({
          category: r.market === "futures" ? "linear" : "spot", limit: "100",
          startTime: String(start), endTime: String(Math.min(start + WEEK - 1, until)),
          ...(symbol ? { symbol } : {}), ...(cursor ? { cursor } : {}),
        }).toString();
        const ts = String(Date.now());
        const { body } = await getJson(request, `https://api.bybit.com/v5/execution/list?${query}`, {
          "X-BAPI-API-KEY": r.apiKey, "X-BAPI-TIMESTAMP": ts, "X-BAPI-RECV-WINDOW": window,
          "X-BAPI-SIGN": sign(r.apiSecret, ts + r.apiKey + window + query),
        });
        if (body?.retCode !== 0) {
          if ([10003, 10004, 10005, 10010, 33004].includes(body?.retCode)) throw new ExchangeError("bad_key");
          if (body?.retCode === 10006) throw new ExchangeError("rate_limited");
          throw new ExchangeError("exchange_error", String(body?.retMsg ?? ""));
        }
        for (const t of body.result?.list ?? []) {
          if (seen.has(t.execId) || (t.execType && t.execType !== "Trade")) continue; // skips funding payments
          seen.add(t.execId);
          rows.push({
            symbol: t.symbol, time: Number(t.execTime), side: t.side === "Buy" ? "buy" : "sell",
            quantity: Number(t.execQty), price: Number(t.execPrice),
            fee: Number(t.execFee || 0), feeCoin: String(t.feeCurrency ?? ""), pnl: null, positionSide: "",
            // One order can close a position and open the opposite one, so this is true only for a pure close.
            closes: r.market === "futures" && Number(t.closedSize || 0) >= Number(t.execQty),
          });
        }
        cursor = body.result?.nextPageCursor ?? "";
        if (!cursor) break;
      }
    }
  }
  return { rows, checked: r.symbols, limitedDays: r.since !== null && r.since.getTime() < oldest ? 729 : null };
}
