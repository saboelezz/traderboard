import { createHmac } from "node:crypto";

/**
 * Shared by the exchanges that also ask for the passphrase chosen when the key was made (OKX: lib/okx.ts,
 * KuCoin: lib/kucoin.ts), and reading executed trades from Bitget.
 *
 * Bitget: GET /api/v2/spot/trade/fills and /api/v2/mix/order/fill-history (USDT futures),
 *   at most a week per request, paged with `idLessThan`. Key rights: /api/v2/spot/account/info.
 */

export interface MoreRequest {
  exchange: "bitget";
  market: "spot" | "futures";
  apiKey: string; apiSecret: string; passphrase: string;
  since: Date | null; until: Date | null; symbols: string[];
}
export interface MoreFill {
  symbol: string; time: number; side: "buy" | "sell"; quantity: number; price: number;
  fee: number; feeCoin: string; pnl: number | null; positionSide: string; closes: boolean;
}
type Fetch = typeof fetch;
export type Fail = "bad_key" | "not_read_only" | "region_blocked" | "rate_limited" | "exchange_error";
export class MoreError extends Error {
  readonly code: Fail;
  constructor(code: Fail, message = "") { super(message); this.code = code; }
}

const DAY = 86_400_000, WEEK = 7 * DAY;
const MAX_PAGES = 50;
const b64 = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64");

export async function call(request: Fetch, url: string, headers: Record<string, string>, body?: string): Promise<any> {
  let resp: Response;
  try { resp = await request(url, { ...(body ? { method: "POST", body } : {}), headers, signal: AbortSignal.timeout(15_000) }); }
  catch { throw new MoreError("exchange_error"); }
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
  if (String(body?.code) === "429") throw new MoreError("rate_limited");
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

export async function bitgetFills(r: MoreRequest, request: Fetch = fetch, now = Date.now()): Promise<{ rows: MoreFill[]; limitedDays: number | null }> {
  const futures = r.market === "futures";
  const oldest = now - 89 * DAY;
  const since = Math.max(r.since?.getTime() ?? oldest, oldest);
  const until = Math.min(r.until?.getTime() ?? now, now);
  // Spot fills must name a pair; futures can read every pair at once.
  const symbols = r.symbols.length ? r.symbols : futures ? [""] : ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT"];
  const rows: MoreFill[] = [];
  const seen = new Set<string>();
  for (const symbol of symbols) {
    for (let start = since; start < until; start += WEEK) {
      let idLessThan = "";
      for (let page = 0; page < MAX_PAGES; page++) {
        const params: Record<string, string> = {
          startTime: String(start), endTime: String(Math.min(start + WEEK - 1, until)), limit: "100",
          ...(symbol ? { symbol } : {}), ...(futures ? { productType: "USDT-FUTURES" } : {}), ...(idLessThan ? { idLessThan } : {}),
        };
        const path = `${futures ? "/api/v2/mix/order/fill-history" : "/api/v2/spot/trade/fills"}?${new URLSearchParams(params).toString()}`;
        const body = await call(request, BITGET + path, bitgetHeaders(r, path));
        bitgetCheck(body);
        const list: any[] = futures ? body.data?.fillList ?? [] : body.data ?? [];
        for (const t of list) {
          if (seen.has(String(t.tradeId))) continue;
          seen.add(String(t.tradeId));
          const fee = Array.isArray(t.feeDetail) ? t.feeDetail[0] : t.feeDetail;
          const side = String(t.side).toLowerCase().startsWith("buy") ? "buy" : "sell";
          const closes = futures && /close/i.test(String(t.tradeSide ?? ""));
          rows.push({
            symbol: t.symbol, time: Number(t.cTime), side,
            quantity: Number(futures ? t.baseVolume : t.size), price: Number(futures ? t.price : t.priceAvg),
            fee: Math.abs(Number(fee?.totalFee ?? 0)), feeCoin: String(fee?.feeCoin ?? ""),
            pnl: futures ? Number(t.profit || 0) : null,
            positionSide: futures ? (closes ? (side === "buy" ? "short" : "long") : (side === "buy" ? "long" : "short")) : "",
            closes,
          });
        }
        if (list.length < 100) break;
        idLessThan = String(futures ? body.data?.endId ?? list[list.length - 1].tradeId : list[list.length - 1].tradeId);
      }
    }
  }
  return { rows, limitedDays: r.since === null || r.since.getTime() < oldest ? 89 : null };
}
