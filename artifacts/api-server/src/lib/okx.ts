import { createHash, createHmac } from "node:crypto";
import type { FlowInfo } from "@workspace/db";
import { MoreError, ORDER_WAITS, addLeverage, call, okxCheck, politely, type Forced } from "./exchange-okx-bitget.ts";
import { cells } from "./binance-history.ts";
import type { RawFill } from "./exchange-fills.ts";

/**
 * Everything read from OKX with a read-only key.
 *
 * - The last three months: GET /api/v5/trade/fills-history, spot, margin, perpetual and dated futures,
 *   and the leverage of each futures order, GET /api/v5/trade/orders-history-archive.
 * - Before that: one file per quarter since February 2021, made on request
 *   (POST then GET /api/v5/account/bills-history-archive). It lists every change of the balance, so the
 *   trades are put together from it. OKX allows about 12 requests a day.
 * - Coins swapped with Convert, funding, deposits and withdrawals.
 */
export interface OkxKey { apiKey: string; apiSecret: string; passphrase: string }
type Fetch = typeof fetch;

/** OKX keeps customers of Europe, and of the US and Australia, on servers of their own. */
export const OKX_HOSTS = ["https://www.okx.com", "https://eea.okx.com", "https://us.okx.com"];
const UNKNOWN_KEY = "50119";
const home = new Map<string, string>();
const nameOf = (k: OkxKey) => createHash("sha256").update(k.apiKey).digest("hex");

export function okxHeaders(k: OkxKey, path: string, body = "") {
  const ts = new Date().toISOString();
  return {
    "OK-ACCESS-KEY": k.apiKey, "OK-ACCESS-SIGN": createHmac("sha256", k.apiSecret).update(ts + (body ? "POST" : "GET") + path + body).digest("base64"),
    "OK-ACCESS-TIMESTAMP": ts, "OK-ACCESS-PASSPHRASE": k.passphrase, ...(body ? { "Content-Type": "application/json" } : {}),
  };
}

/** One signed request, at the server that knows this key. With `body` it is a POST. */
export async function okxAsk(k: OkxKey, path: string, request: Fetch = fetch, body = ""): Promise<any> {
  const known = home.get(nameOf(k));
  for (const host of known ? [known] : OKX_HOSTS) {
    const answer = await call(request, host + path, okxHeaders(k, path, body), body || undefined);
    if (String(answer?.code) === UNKNOWN_KEY && !known) continue;
    okxCheck(answer);
    home.set(nameOf(k), host);
    return answer.data ?? [];
  }
  throw new MoreError("bad_key");
}

// ── what a contract is ───────────────────────────────────────────────────────

/** `size`: coins in one contract, or dollars when the contract is paid in the coin (`inverse`). */
export interface Contract { size: number; inverse: boolean }

export async function okxContracts(k: OkxKey | null, request: Fetch = fetch): Promise<Map<string, Contract>> {
  const out = new Map<string, Contract>(), host = (k && home.get(nameOf(k))) || OKX_HOSTS[0];
  for (const type of ["SWAP", "FUTURES"]) {
    const answer = await politely(() => call(request, `${host}/api/v5/public/instruments?instType=${type}`, {}).then(a => { okxCheck(a); return a; }));
    for (const i of answer.data ?? []) if (Number(i.ctVal) > 0) out.set(String(i.instId), { size: Number(i.ctVal) * (Number(i.ctMult) || 1), inverse: i.ctType === "inverse" });
  }
  return out;
}

const isInverse = (instId: string) => /^[A-Z0-9]+-USD-/.test(instId);
/** Contracts paid in the coin get the name Binance gives them, BTCUSD_PERP, which the rest of the site knows. */
export const okxName = (instId: string, inverse = isInverse(instId)) =>
  inverse ? instId.replace(/-USD-SWAP$/, "USD_PERP").replace(/-USD-(\d{6})$/, "USD_$1") : instId;

/**
 * Contracts no longer listed have no known size. Sizes are 0.01, 0.1, 1, 10 and so on, and the fee is close
 * to 0.05% of the value for whoever takes an order, so the fee gives the size away. Null when it can't.
 */
export function sizeFromFees(rows: { size: number; price: number; fee: number; taker: boolean }[]): number | null {
  const powers = new Map<number, number>();
  for (const r of rows) {
    const share = Math.abs(r.fee) / (r.size * r.price);
    if (!r.taker || !(share > 0) || !Number.isFinite(share)) continue;
    const p = Math.ceil(Math.log10(share / 0.0011)); // a fee between 0.011% and 0.11%
    powers.set(p, (powers.get(p) ?? 0) + 1);
  }
  const best = [...powers].sort((a, b) => b[1] - a[1])[0];
  return best ? 10 ** best[0] : null;
}

// ── one trade ────────────────────────────────────────────────────────────────

/** Side and position for OKX's kinds of entry. Moves that are no trade are not in this list. */
const KINDS: Record<string, ["buy" | "sell", "long" | "short" | ""]> = {};
for (const [codes, side, position] of [
  ["1 102 106 127 204 236 270 324 376", "buy", ""], ["2 103 107 128 205 237 271 325 377", "sell", ""],
  ["3 206 272 326", "buy", "long"], ["4 207 273 327", "sell", "short"],
  ["5 100 104 112 125 208 274 328", "sell", "long"], ["6 101 105 113 126 209 275 329", "buy", "short"],
] as const) for (const c of codes.split(" ")) KINDS[c] = [side, position];
/** Entries that also happen in accounts holding one position per contract, without saying so. */
const EITHER = ["100", "101", "104", "105", "112", "113", "125", "126"];
const NO_TRADE = ["110", "111", "118", "119", "212", "213"];
export const isForced = (kind: string) => { const n = Number(kind); return (n >= 100 && n <= 107) || (n >= 125 && n <= 128); };

function futuresRow(instId: string, c: Contract, x: { time: number; side: "buy" | "sell"; contracts: number; price: number; fee: number; feeCoin: string; pnl: number; position: string }): RawFill {
  const coin = instId.split("-")[0], inCoin = c.inverse && (!x.feeCoin || x.feeCoin === coin);
  return {
    symbol: okxName(instId, c.inverse), time: x.time, side: x.side, quantity: Number((x.contracts * c.size).toPrecision(12)), price: x.price,
    fee: inCoin ? x.fee * x.price : x.fee, feeCoin: inCoin ? "USD" : x.feeCoin, pnl: c.inverse ? x.pnl * x.price : x.pnl,
    positionSide: x.position, closes: x.position !== "" && (x.position === "long") !== (x.side === "buy"), ...(c.inverse ? { inverse: true } : {}),
  };
}

// ── the last three months ────────────────────────────────────────────────────

const MAX_PAGES = 400;
export async function okxRecent(k: OkxKey, market: "spot" | "futures", since: number, until: number, request: Fetch = fetch): Promise<{ rows: RawFill[]; forced: Forced[]; unknown: string[] }> {
  const rows: RawFill[] = [], forced: Forced[] = [], unknown = new Set<string>();
  let contracts: Map<string, Contract> | null = null;
  for (const instType of market === "futures" ? ["SWAP", "FUTURES"] : ["SPOT", "MARGIN"]) {
    const from = rows.length;
    let after = "";
    for (let page = 0; page < MAX_PAGES; page++) {
      const query = new URLSearchParams({ instType, begin: String(since), end: String(until), limit: "100", ...(after ? { after } : {}) }).toString();
      const list: any[] = await politely(() => okxAsk(k, `/api/v5/trade/fills-history?${query}`, request));
      for (const t of list) {
        const instId = String(t.instId), kind = String(t.subType ?? "");
        const time = Number(t.fillTime) || Number(t.ts), size = Number(t.fillSz), price = Number(t.fillPx), side = t.side === "buy" ? "buy" as const : "sell" as const;
        if (NO_TRADE.includes(kind) || !(size > 0) || !(price > 0)) continue;
        // OKX writes a cost as a negative number and a rebate as a positive one.
        const fee = -Number(t.fee || 0) || 0, feeCoin = String(t.feeCcy ?? "");
        if (market === "spot") {
          rows.push({ symbol: instId, time, side, quantity: size, price, fee, feeCoin, pnl: null, positionSide: "", closes: false, ...(instType === "MARGIN" ? { market: "margin" as const } : {}) });
          continue;
        }
        contracts ??= await okxContracts(k, request);
        const c = contracts.get(instId) ?? guess(instId, []);
        if (!c) { unknown.add(instId); continue; }
        const row = futuresRow(instId, c, { time, side, contracts: size, price, fee, feeCoin, pnl: Number(t.fillPnl || 0), position: t.posSide === "long" || t.posSide === "short" ? t.posSide : "" });
        row.order = String(t.ordId);
        rows.push(row);
        if (isForced(kind)) forced.push({ id: String(t.billId), time, symbol: row.symbol, quantity: row.quantity, adl: Number(kind) >= 125 });
      }
      if (list.length < 100) break;
      after = String(list[list.length - 1].billId);
    }
    if (market === "futures") await addLeverage(rows.slice(from), async () => {
      const found: [unknown, unknown][] = [];
      for (let page = 0, last = ""; page < MAX_PAGES; page++) {
        const query = new URLSearchParams({ instType, state: "filled", begin: String(since - ORDER_WAITS), end: String(until), limit: "100", ...(last ? { after: last } : {}) });
        const list: any[] = await politely(() => okxAsk(k, `/api/v5/trade/orders-history-archive?${query}`, request));
        found.push(...list.map((o): [unknown, unknown] => [o.ordId, o.lever]));
        if (list.length < 100) break;
        last = String(list.at(-1).ordId);
      }
      return found;
    });
  }
  return { rows, forced, unknown: [...unknown] };
}

function guess(instId: string, fees: Parameters<typeof sizeFromFees>[0]): Contract | null {
  if (isInverse(instId)) return { size: instId.startsWith("BTC-") ? 100 : 10, inverse: true };
  const size = sizeFromFees(fees);
  return size ? { size, inverse: false } : null;
}

/** Coins swapped with Convert, newest first. OKX states no age limit. */
export async function okxConverts(k: OkxKey, since: number, until: number, request: Fetch = fetch): Promise<RawFill[]> {
  const rows: RawFill[] = [];
  for (let page = 0, after = String(until); page < 100; page++) {
    const list: any[] = await politely(() => okxAsk(k, `/api/v5/asset/convert/history?${new URLSearchParams({ after, limit: "100" })}`, request));
    for (const t of list) {
      const time = Number(t.ts), quantity = Number(t.fillBaseSz), value = Number(t.fillQuoteSz);
      if (time < since || t.state !== "fullyFilled" || !(quantity > 0) || !(value > 0)) continue;
      rows.push({ symbol: `${t.baseCcy}-${t.quoteCcy}`, time, side: t.side === "buy" ? "buy" : "sell", quantity, price: Number(t.fillPx) || value / quantity, fee: 0, feeCoin: "", pnl: null, positionSide: "", closes: false });
    }
    const last = Number(list.at(-1)?.ts);
    if (list.length < 100 || last < since) break;
    after = String(last);
  }
  return rows;
}

// ── older quarters, as files ─────────────────────────────────────────────────

/** The quarters OKX still has files of, newest first: "2026Q3" … "2021Q1". This quarter is not ready yet. */
export function okxQuarters(now: number, from = 0): string[] {
  const d = new Date(now), out: string[] = [];
  let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3) + 1;
  for (;;) {
    if (--q < 1) { q = 4; y--; }
    if (y < 2021 || Date.UTC(y, q * 3, 1) <= from) return out;
    out.push(`${y}Q${q}`);
  }
}
const split = (quarter: string) => ({ year: quarter.slice(0, 4), quarter: quarter.slice(4) });

/** The file's address once it is ready, "wait" while OKX is making it, or null when it was never asked for or failed. */
export async function okxFile(k: OkxKey, quarter: string, request: Fetch = fetch): Promise<{ url: string } | "wait" | null> {
  let list: any[];
  try { list = await politely(() => okxAsk(k, `/api/v5/account/bills-history-archive?${new URLSearchParams(split(quarter))}`, request)); }
  catch (err) { if (err instanceof MoreError && err.code === "exchange_error" && err.message) return null; throw err; }
  const f = list[0];
  if (f?.state === "finished" && f.fileHref) {
    const url = new URL(String(f.fileHref).replace(/^http:/, "https:"));
    if (url.protocol !== "https:") throw new MoreError("exchange_error");
    return { url: url.href };
  }
  return f?.state === "ongoing" ? "wait" : null;
}
export const askOkxFile = (k: OkxKey, quarter: string, request: Fetch = fetch) => okxAsk(k, "/api/v5/account/bills-history-archive", request, JSON.stringify(split(quarter)));

export interface Funding { id: string; time: number; symbol: string; coin: string; amount: number }
export interface Bills { spot: RawFill[]; futures: RawFill[]; forced: Forced[]; funding: Funding[]; total: number; bad: number; guessed: string[]; unknown: string[]; headers: string[] | null }

/** The trades, forced closes and funding in one file, between two moments. */
export function readBills(text: string, contracts: Map<string, Contract>, from: number, to: number): Bills {
  const out: Bills = { spot: [], futures: [], forced: [], funding: [], total: 0, bad: 0, guessed: [], unknown: [], headers: null };
  let col: Map<string, number> | null = null;
  const futures: Record<string, string>[] = [], pairs = new Map<string, Record<string, string>[]>();
  for (const line of text.replace(/\uFEFF/g, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const c = cells(line), names = c.map(h => h.toLowerCase().replace(/[^a-z]/g, ""));
    if (names.includes("billid") && names.includes("subtype")) {
      col = new Map(names.map((n, i) => [n, i]));
      if (["ts", "instid", "sz", "px", "ccy", "balchg", "fee", "pnl"].some(n => !col!.has(n))) { out.headers = c; col = null; }
      continue;
    }
    if (!col) { out.headers ??= c; continue; }
    out.total++;
    const r = Object.fromEntries([...col].map(([n, i]) => [n, c[i] ?? ""]));
    r.time = String(Number(r.filltime) || Number(r.ts));
    if (!(Number(r.time) > 0)) { out.bad++; continue; }
    if (Number(r.time) < from || Number(r.time) >= to) continue;
    if (r.subtype === "173" || r.subtype === "174") {
      const amount = Number(r.pnl) || Number(r.balchg);
      if (amount) out.funding.push({ id: r.billid, time: Number(r.ts), symbol: r.instid, coin: r.ccy.toUpperCase(), amount });
      continue;
    }
    if (!KINDS[r.subtype] || !(Number(r.px) > 0) || !r.instid) continue;
    if (/^(SWAP|FUTURES)$/i.test(r.insttype)) futures.push(r);
    else if (/^(SPOT|MARGIN)$/i.test(r.insttype)) {
      // A spot trade is two entries, one for each coin that changed.
      const key = [r.instid, r.tradeid || r.time, r.ordid, r.px].join("|");
      pairs.set(key, [...(pairs.get(key) ?? []), r]);
    }
  }

  for (const list of pairs.values()) {
    const [base, quote] = list[0].instid.split("-"), of = (coin: string) => list.filter(r => r.ccy.toUpperCase() === coin);
    const coins = of(base), money = of(quote), price = Number(list[0].px), sum = (l: typeof list, f: string) => l.reduce((a, r) => a + (Number(r[f]) || 0), 0);
    // What the coin's balance changed by, without the fee, is what was traded.
    const change = sum(coins, "balchg") - sum(coins, "fee"), paid = sum(money, "balchg") - sum(money, "fee");
    const stated = sum(coins, "sz"), side = change ? (change > 0 ? "buy" : "sell") : paid ? (paid < 0 ? "buy" : "sell") : KINDS[(coins[0] ?? list[0]).subtype][0];
    const worked = change ? Math.abs(change) : Math.abs(paid) / price;
    const quantity = Number((stated > 0 && (!worked || Math.abs(stated - worked) < worked * 1e-6) ? stated : worked).toPrecision(12));
    if (!(quantity > 0)) { out.bad++; continue; }
    const charged = list.filter(r => Number(r.fee)), feeCoin = charged[0]?.ccy.toUpperCase() ?? "";
    out.spot.push({
      symbol: list[0].instid, time: Number(list[0].time), side, quantity, price, fee: -sum(charged.filter(r => r.ccy.toUpperCase() === feeCoin), "fee") || 0, feeCoin,
      pnl: null, positionSide: "", closes: false, ...(/^MARGIN$/i.test(list[0].insttype) ? { market: "margin" as const } : {}),
    });
  }

  const byContract = new Map<string, typeof futures>();
  for (const r of futures) byContract.set(r.instid, [...(byContract.get(r.instid) ?? []), r]);
  for (const [instId, list] of byContract) {
    let c = contracts.get(instId) ?? null;
    if (!c) {
      c = guess(instId, list.map(r => ({ size: Number(r.sz), price: Number(r.px), fee: Number(r.fee), taker: r.exectype === "T" })));
      (c ? out.guessed : out.unknown).push(instId);
      if (!c) continue;
    }
    // "Buy" and "sell" are only written for accounts that hold one position per contract.
    const single = list.some(r => KINDS[r.subtype][1] === "");
    for (const r of list) {
      const [side, own] = KINDS[r.subtype], size = Math.abs(Number(r.sz));
      if (!(size > 0)) { out.bad++; continue; }
      const row = futuresRow(instId, c, { time: Number(r.time), side, contracts: size, price: Number(r.px), fee: -Number(r.fee) || 0, feeCoin: r.ccy.toUpperCase(), pnl: Number(r.pnl) || 0, position: single && EITHER.includes(r.subtype) ? "" : own });
      out.futures.push(row);
      if (isForced(r.subtype)) out.forced.push({ id: r.billid, time: row.time, symbol: row.symbol, quantity: row.quantity, adl: Number(r.subtype) >= 125 });
    }
  }
  if (out.total) out.headers = null;
  return out;
}

// ── money that moved without a trade ─────────────────────────────────────────

/** Funding of the last three months. */
export async function okxFunding(k: OkxKey, since: number, until: number, request: Fetch = fetch): Promise<Funding[]> {
  const rows: Funding[] = [];
  for (let page = 0, after = ""; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({ type: "8", begin: String(since), end: String(until), limit: "100", ...(after ? { after } : {}) });
    const list: any[] = await politely(() => okxAsk(k, `/api/v5/account/bills-archive?${query}`, request));
    for (const b of list) {
      const amount = Number(b.pnl) || Number(b.balChg);
      if (amount && ["173", "174"].includes(String(b.subType))) rows.push({ id: String(b.billId), time: Number(b.ts), symbol: String(b.instId), coin: String(b.ccy).toUpperCase(), amount });
    }
    if (list.length < 100) break;
    after = String(list.at(-1).billId);
  }
  return rows;
}

export interface Move { id: string; time: number; coin: string; amount: number; info?: FlowInfo }
/** Deposits and withdrawals that went through. */
export async function okxMoves(k: OkxKey, since: number, request: Fetch = fetch): Promise<Move[]> {
  const rows: Move[] = [];
  for (const [kind, sign, id] of [["deposit", 1, "depId"], ["withdrawal", -1, "wdId"]] as const) {
    for (let page = 0, after = String(Date.now()); page < 100; page++) {
      const list: any[] = await politely(() => okxAsk(k, `/api/v5/asset/${kind}-history?${new URLSearchParams({ after, limit: "100" })}`, request));
      for (const x of list) if (Number(x.ts) >= since && (x.state === "2" || (sign > 0 && x.state === "1"))) rows.push({ id: `okx:${kind}:${x[id]}`, time: Number(x.ts), coin: String(x.ccy).toUpperCase(), amount: sign * Number(x.amt), info: {
        ...(String(x.type) === "3" || String(x.toAddrType) === "3" || (sign < 0 && !x.txId && !x.chain) ? { type: "internal" as const } : {}), ...(x.chain ? { network: String(x.chain) } : {}),
        ...((sign > 0 ? x.from : x.to) ? { address: String(sign > 0 ? x.from : x.to) } : {}), ...(Number(x.fee) > 0 ? { fee: Number(x.fee) } : {}),
      } });
      const last = Number(list.at(-1)?.ts);
      if (list.length < 100 || last < since) break;
      after = String(last);
    }
  }
  return rows;
}
