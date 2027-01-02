import { createHmac } from "node:crypto";

/**
 * Shared by the exchanges that also ask for the passphrase chosen when the key was made (OKX: lib/okx.ts,
 * KuCoin: lib/kucoin.ts), and reading executed trades from Bitget.
 *
 * Bitget: GET /api/v2/spot/trade/fills and /api/v2/mix/order/fill-history (USDT futures),
 *   at most a week per request, paged with `idLessThan`. The leverage of each order: /api/v2/mix/order/orders-history.
 *   Key rights: /api/v2/spot/account/info.
 */

export interface MoreRequest {
  exchange: "bitget";
  market: "spot" | "futures";
  apiKey: string; apiSecret: string; passphrase: string;
  since: Date | null; until: Date | null; symbols: string[];
}
export interface MoreFill {
  symbol: string; time: number; side: "buy" | "sell"; quantity: number; price: number;
  fee: number; feeCoin: string; pnl: number | null; positionSide: string; closes: boolean; order?: string; leverage?: number;
}
/** A position the exchange closed itself. */
export interface Forced { id: string; time: number; symbol: string; quantity: number; adl: boolean }
type Fetch = typeof fetch;
export type Fail = "bad_key" | "not_read_only" | "region_blocked" | "rate_limited" | "exchange_error";
export class MoreError extends Error {
  readonly code: Fail;
  constructor(code: Fail, message = "") { super(message); this.code = code; }
}

const DAY = 86_400_000, WEEK = 7 * DAY;
const MAX_PAGES = 50;
const b64 = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64");

export const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Tries again shortly after "too many requests". */
export async function politely<T>(run: () => Promise<T>, wait = 1_500): Promise<T> {
  for (let n = 0; ; n++) {
    try { return await run(); }
    catch (err) { if ((err as { code?: unknown } | null)?.code !== "rate_limited" || n >= 3) throw err; await pause(wait * (n + 1)); }
  }
}

/** Adds the leverage of the order behind each trade. The trades are complete without it, so a refusal stops nothing. */
export async function addLeverage(rows: { order?: string; leverage?: number }[], read: () => Promise<[order: unknown, leverage: unknown][]>) {
  if (!rows.length) return;
  try {
    const of = new Map((await read()).map(([order, leverage]) => [String(order), Number(leverage)]));
    for (const r of rows) { const n = of.get(r.order ?? ""); if (n && n >= 1) r.leverage = n; }
  } catch { /* asked again with the next read, lib/trade-store.ts fills it in */ }
}
/** An order can wait for days before it trades, and orders are listed by the day they were placed. */
export const ORDER_WAITS = 7 * 86_400_000;

export async function call(request: Fetch, url: string, headers: Record<string, string>, body?: string, again = !body): Promise<any> {
  let resp: Response | null = null;
  try { resp = await request(url, { ...(body ? { method: "POST", body } : {}), headers, signal: AbortSignal.timeout(15_000) }); }
  catch { if (!again) throw new MoreError("exchange_error"); }
  // A broken connection or a hiccup at the exchange: one more try, as these requests only read.
  if (!resp || (resp.status >= 500 && again)) { await pause(500); return call(request, url, headers, body, false); }
  if (resp.status === 451 || resp.status === 403) throw new MoreError("region_blocked");
  if (resp.status === 429) throw new MoreError("rate_limited");
  return resp.json().catch(() => null);
}

// ── OKX ──────────────────────────────────────────────────────────────────────

const OKX_BAD_KEY = ["50100", "50101", "50102", "50103", "50104", "50105", "50110", "50111", "50113", "50114", "50119"];
export function okxCheck(body: any) {
  if (String(body?.code) === "0") return;
  if (OKX_BAD_KEY.includes(String(body?.code))) throw new MoreError("bad_key");
  if (["50011", "50061"].includes(String(body?.code))) throw new MoreError("rate_limited");
  throw new MoreError("exchange_error", String(body?.msg ?? ""));
}

/** "read_only" alone is safe; "trade" or "withdraw" is not. */
export function okxAccess(perm: string) {
  const list = perm.split(",").map(s => s.trim()).filter(Boolean);
  const problems = list.filter(p => p !== "read_only");
  return { readOnly: list.includes("read_only") && problems.length === 0, canFutures: true, problems };
}

// ── Bitget ───────────────────────────────────────────────────────────────────

export const BITGET = "https://api.bitget.com";
const BITGET_BAD_KEY = ["40006", "40009", "40011", "40012", "40014", "40037"];

export function bitgetHeaders(r: Pick<MoreRequest, "apiKey" | "apiSecret" | "passphrase">, path: string) {
  const ts = String(Date.now());
  return {
    "ACCESS-KEY": r.apiKey, "ACCESS-SIGN": b64(r.apiSecret, ts + "GET" + path),
    "ACCESS-TIMESTAMP": ts, "ACCESS-PASSPHRASE": r.passphrase, locale: "en-US",
  };
}
export function bitgetCheck(body: any) {
  if (body?.code === "00000") return;
  if (BITGET_BAD_KEY.includes(String(body?.code))) throw new MoreError("bad_key");
  if (["429", "30007"].includes(String(body?.code))) throw new MoreError("rate_limited");
  throw new MoreError("exchange_error", String(body?.msg ?? ""));
}

/**
 * Bitget lists a key's rights as short names; one ending in "w" (write) or naming withdrawals or
 * transfers can change the account, so the key is refused.
 */
export function bitgetAccess(authorities: string[]) {
  const problems = authorities.filter(a => /w$|withdraw|transfer|trade/i.test(a));
  return { readOnly: authorities.length > 0 && problems.length === 0, canFutures: true, problems };
}

export async function bitgetKeyAccess(r: Pick<MoreRequest, "apiKey" | "apiSecret" | "passphrase">, request: Fetch = fetch) {
  const path = "/api/v2/spot/account/info";
  const body = await call(request, BITGET + path, bitgetHeaders(r, path));
  bitgetCheck(body);
  return bitgetAccess(Array.isArray(body.data?.authorities) ? body.data.authorities.map(String) : []);
}

/** One list, page by page: each page starts below the last number of the one before. */
async function bitgetPages(r: MoreRequest, path: string, params: Record<string, string>, request: Fetch, max = MAX_PAGES): Promise<any[]> {
  const out: any[] = [];
  for (let page = 0, idLessThan = ""; page < max; page++) {
    const full = `${path}?${new URLSearchParams({ ...params, limit: "100", ...(idLessThan ? { idLessThan } : {}) })}`;
    const body = await politely(() => call(request, BITGET + full, bitgetHeaders(r, full)).then(b => { bitgetCheck(b); return b; }));
    const list: any[] = (Array.isArray(body.data) ? body.data : body.data?.fillList ?? body.data?.entrustedList) ?? [];
    out.push(...list);
    if (list.length < 100) break;
    idLessThan = String(body.data.endId ?? list.at(-1).tradeId);
  }
  return out;
}

/**
 * What one futures trade did. In accounts that hold long and short at once ("hedge mode") Bitget's `side` is the side
 * of the position: closing a long is written as "buy" and "close".
 */
export function bitgetSide(t: { side?: unknown; tradeSide?: unknown; posMode?: unknown }): Pick<MoreFill, "side" | "positionSide" | "closes"> {
  const said = /^buy/i.test(String(t.side)) ? "buy" as const : "sell" as const, how = String(t.tradeSide ?? "").toLowerCase();
  if (t.posMode === "one_way_mode" || how.includes("single")) return { side: said, positionSide: "", closes: false };
  const long = how.includes("long") || (!how.includes("short") && said === "buy"), closes = how.includes("close");
  return { side: long !== closes ? "buy" : "sell", positionSide: long ? "long" : "short", closes };
}

export async function bitgetFills(r: MoreRequest, request: Fetch = fetch, now = Date.now()): Promise<{ rows: MoreFill[]; forced: Forced[]; limitedDays: number | null }> {
  const futures = r.market === "futures";
  const oldest = now - 89 * DAY;
  const since = Math.max(r.since?.getTime() ?? oldest, oldest);
  const until = Math.min(r.until?.getTime() ?? now, now);
  const product: Record<string, string> = futures ? { productType: "USDT-FUTURES" } : {};
  const rows: MoreFill[] = [], forced: Forced[] = [];
  const seen = new Set<string>();
  // Without a pair Bitget lists the trades of all of them.
  for (const symbol of r.symbols.length ? r.symbols : [""]) {
    for (let start = since; start < until; start += WEEK) {
      const dates = { startTime: String(start), endTime: String(Math.min(start + WEEK - 1, until)) };
      for (const t of await bitgetPages(r, futures ? "/api/v2/mix/order/fill-history" : "/api/v2/spot/trade/fills", { ...dates, ...product, ...(symbol ? { symbol } : {}) }, request)) {
        if (seen.has(String(t.tradeId))) continue;
        seen.add(String(t.tradeId));
        const fee = Array.isArray(t.feeDetail) ? t.feeDetail[0] : t.feeDetail;
        const row: MoreFill = {
          symbol: t.symbol, time: Number(t.cTime), quantity: Number(futures ? t.baseVolume : t.size), price: Number(futures ? t.price : t.priceAvg),
          // Bitget writes a cost as a negative number and a rebate as a positive one.
          fee: -Number(fee?.totalFee ?? 0) || 0, feeCoin: String(fee?.feeCoin ?? ""), pnl: futures ? Number(t.profit || 0) : null,
          ...(futures ? { ...bitgetSide(t), order: String(t.orderId) } : { side: /^buy/i.test(String(t.side)) ? "buy" : "sell", positionSide: "", closes: false }),
        };
        rows.push(row);
        // "burst" and "reduce": liquidated, wholly or in part. "dte_sys_adl": closed to cover somebody else's loss.
        if (futures && /^(burst|reduce|dte_sys_adl)_/i.test(String(t.tradeSide))) forced.push({ id: String(t.tradeId), time: row.time, symbol: row.symbol, quantity: row.quantity, adl: /adl/i.test(t.tradeSide) });
      }
    }
  }
  if (futures) await addLeverage(rows, async () => (await bitgetPages(r, "/api/v2/mix/order/orders-history", { ...product, startTime: String(Math.max(since - ORDER_WAITS, oldest)), endTime: String(until) }, request, 400)).map(o => [o.orderId, o.leverage]));
  return { rows, forced, limitedDays: r.since === null || r.since.getTime() < oldest ? 89 : null };
}
