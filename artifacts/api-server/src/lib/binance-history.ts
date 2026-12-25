import { gunzipSync, inflateRawSync } from "node:zlib";
import { ExchangeError, coinContract, getJson, priceFills, sign, type ApiResult, type RawFill } from "./exchange-fills.ts";

/**
 * Futures trades older than three months. Binance leaves them out of its trade list, but makes a
 * file of up to one year on request: ask for it, wait until it is ready, download it. Binance allows
 * only a few such files a month, whatever their age (5 for USDⓈ-M, 8 for COIN-M, shared with its own website).
 */
export type FuturesKind = "usdm" | "coinm";
export const YEAR = 365 * 86_400_000 - 1;
const ASK = { usdm: "https://fapi.binance.com/fapi/v1", coinm: "https://dapi.binance.com/dapi/v1" };
/** "trade": the trades. "income": the ledger with funding, transfers and liquidation costs (100 files a month). */
export type FileOf = "trade" | "income";
interface Key { apiKey: string; apiSecret: string }
type Fetch = typeof fetch;

async function signed(url: string, params: Record<string, string>, k: Key, request: Fetch): Promise<any> {
  const query = new URLSearchParams({ ...params, recvWindow: "10000", timestamp: String(Date.now()) }).toString();
  const { body } = await getJson(request, `${url}?${query}&signature=${sign(k.apiSecret, query)}`, { "X-MBX-APIKEY": k.apiKey });
  return body;
}

/** Orders the file. Null when Binance refuses, for example because this month's files are used up. */
export async function askFile(kind: FuturesKind, from: number, to: number, k: Key, request: Fetch = fetch, of: FileOf = "trade", onRefused?: (code: number, message: string) => void): Promise<string | null> {
  const body = await signed(`${ASK[kind]}/${of}/asyn`, { startTime: String(from), endTime: String(to) }, k, request);
  if (body?.downloadId) return String(body.downloadId);
  if ([-2014, -2015, -1022, -2008].includes(body?.code)) throw new ExchangeError("bad_key");
  if (typeof body?.code === "number" && ![-1000, -1001, -1003, -1007, -1021].includes(body.code)) { onRefused?.(body.code, String(body.msg ?? "")); return null; }
  throw new ExchangeError("exchange_error", String(body?.msg ?? "")); // busy: ask again later
}

/** The file's text once it is ready, "wait" while Binance is still making it, "gone" when it expired. */
export async function takeFile(kind: FuturesKind, id: string, k: Key, request: Fetch = fetch, of: FileOf = "trade"): Promise<{ text: string } | "wait" | "gone"> {
  const body = await signed(`${ASK[kind]}/${of}/asyn/id`, { downloadId: id }, k, request);
  if (body?.isExpired === true) return "gone";
  if (body?.status !== "completed" || !body.url) return "wait";
  const url = new URL(String(body.url));
  if (url.protocol !== "https:") throw new ExchangeError("exchange_error");
  const r = await request(url, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!r?.ok) throw new ExchangeError("exchange_error");
  return { text: unpack(Buffer.from(await r.arrayBuffer())) };
}

const MAX_BYTES = 200_000_000;
/** The text inside a zip, gzip or tar file, or of a plain one. */
export function unpack(b: Buffer): string {
  if (b.length > 4 && b.readUInt32LE(0) === 0x04034b50) {
    const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0) throw new ExchangeError("exchange_error");
    const texts: string[] = [];
    for (let i = 0, at = b.readUInt32LE(end + 16); i < b.readUInt16LE(end + 10); i++) {
      const method = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), local = b.readUInt32LE(at + 42);
      const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
      const part = b.subarray(start, start + size);
      if (size) texts.push(unpack(method === 0 ? part : inflateRawSync(part, { maxOutputLength: MAX_BYTES })));
      at += 46 + b.readUInt16LE(at + 28) + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    }
    return texts.join("\n");
  }
  if (b[0] === 0x1f && b[1] === 0x8b) return unpack(gunzipSync(b, { maxOutputLength: MAX_BYTES }));
  if (b.length > 262 && b.toString("latin1", 257, 262) === "ustar") {
    const texts: string[] = [];
    for (let at = 0; at + 512 <= b.length && b[at]; ) {
      const size = parseInt(b.toString("latin1", at + 124, at + 136).replace(/\0/g, "").trim() || "0", 8), type = b[at + 156];
      if (type === 0 || type === 48) texts.push(b.toString("utf8", at + 512, at + 512 + size));
      at += 512 + Math.ceil(size / 512) * 512;
    }
    return texts.join("\n");
  }
  return b.toString("utf8");
}

export const cells = (line: string) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => (m[1]?.replace(/""/g, '"') ?? m[2] ?? "").trim());
const NAMES = {
  time: /^(time|date)/, symbol: /^(symbol|pair|contract)$/, side: /^side$/, price: /^price$/, quantity: /^(quantity|qty|executed)$/,
  fee: /^(fee|commission)$/, feeCoin: /^(fee|commission)(coin|asset)$/, pnl: /^(realizedprofit|realizedpnl|realizedprofitandloss)$/, positionSide: /^positionside$/,
};
type Column = keyof typeof NAMES;

/** Binance writes times in UTC, as "2026-01-31 10:00:00", "26-01-31 10:00:00" or milliseconds. */
export function timeOf(text: string): number {
  if (/^\d{13}$/.test(text)) return Number(text);
  const m = /^(\d{2}|\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text);
  return m ? Date.UTC(m[1].length === 2 ? 2000 + +m[1] : +m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) : NaN;
}

/** The trades in such a file. `headers` is given when the file's columns are not the ones we know. */
export function readHistory(text: string, kind: FuturesKind): { rows: RawFill[]; bad: number; headers: string[] | null } {
  const rows: RawFill[] = [];
  let col: Partial<Record<Column, number>> | null = null, bad = 0, headers: string[] | null = null, paid = 0;
  for (const line of text.replace(/\uFEFF/g, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const c = cells(line), names = c.map(h => h.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, ""));
    if (names.includes("side") && names.includes("price")) { // each file inside a zip has its own header
      col = {};
      for (const [k, re] of Object.entries(NAMES) as [Column, RegExp][]) { const i = names.findIndex(n => re.test(n)); if (i >= 0) col[k] = i; }
      if ([col.time, col.symbol, col.quantity, col.pnl].includes(undefined)) { headers = c; col = null; }
      continue;
    }
    if (!col) { headers ??= c; continue; }
    const at = (k: Column) => (col![k] === undefined ? "" : c[col![k]!] ?? "");
    const num = (k: Column) => Number(/-?[\d.]+(?:e-?\d+)?/i.exec(at(k).replace(/,/g, ""))?.[0] ?? NaN);
    const symbol = at("symbol").toUpperCase().replace(/\s+/g, ""), time = timeOf(at("time")), side = /^buy/i.test(at("side")) ? "buy" as const : /^sell/i.test(at("side")) ? "sell" as const : null;
    const quantity = Math.abs(num("quantity")), price = num("price");
    if (!symbol || !side || !(time > 0) || !(quantity > 0) || !(price > 0)) { bad++; continue; }
    const p = at("positionSide").toUpperCase(), positionSide = p === "LONG" ? "long" : p === "SHORT" ? "short" : "";
    const row: RawFill = {
      symbol, time, side, quantity, price, fee: num("fee") || 0, feeCoin: (at("feeCoin") || /[A-Z]{2,}\d*$/i.exec(at("fee"))?.[0] || "").toUpperCase(),
      pnl: num("pnl") || 0, positionSide, closes: positionSide !== "" && (positionSide === "long") !== (side === "buy"),
    };
    // Which sign means paid: the highest rates decide, as a rebate is always smaller than the normal fee.
    paid += Math.sign(row.fee) * (Math.abs(row.fee) * (kind === "coinm" ? price : 1 / price) / quantity) ** 3;
    rows.push(kind === "coinm" ? coinContract(row) : row);
  }
  // Some orders earn a rebate, which has the other sign than a fee.
  if (paid < 0) for (const r of rows) r.fee = r.fee === 0 ? 0 : -r.fee;
  return { rows, bad, headers: rows.length ? null : headers };
}

export const historyFills = (rows: RawFill[], request: Fetch = fetch): Promise<ApiResult> =>
  priceFills({ exchange: "binance", market: "futures" }, { rows, checked: [], limitedDays: null }, request);
