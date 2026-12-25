import { DOLLAR_COINS, dollarPrices } from "./dollar-price.ts";
import { ExchangeError, getJson, sign } from "./exchange-fills.ts";
import { cells, timeOf, type FuturesKind } from "./binance-history.ts";
import { hash } from "./round-trips.ts";
import { readSymbol } from "./trade-file.ts";
import type { FlowInfo } from "@workspace/db";
import type { Flow, FlowKind } from "./trade-flows.ts";

/**
 * Reads everything on Binance that moved money without being a trade.
 * - Futures ledger: GET /fapi|dapi/v1/income (three months) and its yearly files (lib/binance-history.ts)
 * - Liquidations: GET /fapi|dapi/v1/forceOrders (three months); older ones show in the ledger as INSURANCE_CLEAR
 * - Money in and out of Binance: crypto deposits and withdrawals, bank, card, P2P (six months) and Pay (18 months)
 */
const DAY = 86_400_000;
const ROOT = { usdm: "https://fapi.binance.com/fapi/v1", coinm: "https://dapi.binance.com/dapi/v1" };
const SAPI = "https://api.binance.com/sapi/v1";
/** Currencies fixed to the dollar, which Binance has no price for. */
const PEGS: Record<string, number> = { SAR: 1 / 3.75, AED: 1 / 3.6725, QAR: 1 / 3.64, BHD: 1 / 0.376, OMR: 1 / 0.3845 };
interface Key { apiKey: string; apiSecret: string }
type Fetch = typeof fetch;

async function signed(url: string, params: Record<string, string | number>, k: Key, request: Fetch): Promise<any> {
  const query = new URLSearchParams({ ...params, recvWindow: "10000", timestamp: String(Date.now()) } as Record<string, string>).toString();
  const { body } = await getJson(request, `${url}?${query}&signature=${sign(k.apiSecret, query)}`, { "X-MBX-APIKEY": k.apiKey });
  if (body === null) throw new ExchangeError("exchange_error");
  return body;
}

export interface LedgerRow { type: string; time: number; coin: string; amount: number; symbol: string }

/** What an entry of the futures ledger is. Null for fees and results, which the trades already have. */
export function ledgerKind(type: string): FlowKind | null {
  const t = type.toUpperCase().replace(/[^A-Z]+/g, "_");
  if (/FUNDING/.test(t)) return "funding";
  if (/INSURANCE|LIQUIDAT/.test(t)) return "liquidation_fee";
  if (/^(COMMISSION|TRADING_FEE|FEE|REALI[SZ]ED_(PNL|PROFIT.*))$/.test(t)) return null;
  if (/TRANSFER|DEPOSIT|WITHDRAW/.test(t)) return "transfer";
  return "other";
}

/** The rows of a yearly ledger file. `headers` is given when its columns are not the ones we know. */
export function readLedger(text: string): { rows: LedgerRow[]; bad: number; headers: string[] | null } {
  const rows: LedgerRow[] = [];
  let col: Record<"time" | "type" | "amount" | "coin" | "symbol", number> | null = null, bad = 0, headers: string[] | null = null;
  for (const line of text.replace(/\uFEFF/g, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const c = cells(line), names = c.map(h => h.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, ""));
    const find = (re: RegExp) => names.findIndex(n => re.test(n));
    const next = { time: find(/^(time|date)/), type: find(/^(type|incometype|transactiontype)$/), amount: find(/^(amount|income|change)$/), coin: find(/^(asset|coin|currency)$/), symbol: find(/^(symbol|pair|contract)$/) };
    if (next.time >= 0 && next.type >= 0 && next.amount >= 0) { col = next; continue; }
    if (!col) { headers ??= c; continue; }
    const amount = Number((c[col.amount] ?? "").replace(/,/g, "")), time = timeOf(c[col.time] ?? "");
    if (!Number.isFinite(amount) || !(time > 0)) { bad++; continue; }
    rows.push({ type: c[col.type] ?? "", time, coin: (c[col.coin] ?? "").toUpperCase(), amount, symbol: (c[col.symbol] ?? "").toUpperCase() });
  }
  return { rows, bad, headers: rows.length ? null : headers };
}

/** The ledger as Binance answers it directly: the last three months at most. */
export async function fetchLedger(kind: FuturesKind, from: number, to: number, k: Key, request: Fetch = fetch): Promise<LedgerRow[]> {
  const seen = new Map<string, LedgerRow>();
  for (let start = from, page = 0; start <= to && page < 200; page++) {
    const body = await signed(`${ROOT[kind]}/income`, { startTime: start, endTime: to, limit: 1000 }, k, request);
    if (!Array.isArray(body)) throw new ExchangeError([-2014, -2015, -1022, -2008].includes(body?.code) ? "bad_key" : "exchange_error", String(body?.msg ?? ""));
    for (const x of body) seen.set([x.incomeType, x.tranId, x.symbol, x.asset, x.time, x.tradeId].join("|"), { type: String(x.incomeType), time: Number(x.time), coin: String(x.asset), amount: Number(x.income), symbol: String(x.symbol ?? "") });
    if (body.length < 1000) break;
    start = Math.max(start + 1, Number(body.at(-1).time));
  }
  return [...seen.values()];
}

/** Positions Binance closed by force, a week per request. Either address lists both wallets, so each keeps its own. */
export async function fetchForced(kind: FuturesKind, from: number, to: number, k: Key, request: Fetch = fetch): Promise<{ time: number; symbol: string; quantity: number; adl: boolean; id: string }[]> {
  const out = new Map<string, { time: number; symbol: string; quantity: number; adl: boolean; id: string }>();
  for (let start = from; start < to; start += 7 * DAY) {
    const body = await signed(`${ROOT[kind]}/forceOrders`, { startTime: start, endTime: Math.min(start + 7 * DAY - 1, to), limit: 100 }, k, request);
    if (!Array.isArray(body)) throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
    for (const x of body) {
      if (!(Number(x.executedQty) > 0) || /_(PERP|\d{6})$/.test(String(x.symbol)) !== (kind === "coinm")) continue;
      const id = `${x.symbol}:${x.orderId}`;
      out.set(id, { id, time: Number(x.updateTime || x.time), symbol: String(x.symbol), quantity: Number(x.executedQty), adl: /^adl/i.test(String(x.clientOrderId ?? "")) });
    }
  }
  return [...out.values()];
}

/** Whether margin was ever opened. Null when this key can't tell. */
export async function fetchMargin(k: Key, request: Fetch = fetch): Promise<{ cross: boolean; isolated: number } | null> {
  const cross = await signed(SAPI + "/margin/account", {}, k, request), isolated = await signed(SAPI + "/margin/isolated/account", {}, k, request);
  if (cross?.code && isolated?.code) return null;
  return { cross: cross?.created === true, isolated: Array.isArray(isolated?.assets) ? isolated.assets.length : 0 };
}

interface Moved { id: string; time: number; via: string; coin: string; amount: number; info?: FlowInfo }
const utc = (s: unknown) => Date.parse(String(s ?? "").replace(" ", "T") + "Z");

const text = (v: unknown) => { const s = String(v ?? "").trim(); return s && s !== "null" ? s.slice(0, 120) : undefined; };
const positive = (v: unknown) => (Number(v) > 0 ? Number(v) : undefined);
/** Leaves out what is not known, so an empty list of details is not saved. */
const about = (i: FlowInfo): FlowInfo | undefined => { const e = Object.entries(i).filter(([, v]) => v !== undefined); return e.length ? Object.fromEntries(e) as FlowInfo : undefined; };

/** Who a Binance Pay payment went to or came from. Their email and phone number are left out on purpose. */
export function payInfo(x: any): FlowInfo | undefined {
  const out = Number(x.amount) < 0, side = (out ? x.receiverInfo : x.payerInfo) ?? {}, order = String(x.orderType ?? "").toUpperCase();
  const business = [side.type, side.accountType].some(t => /MERCHANT|BUSINESS|CORPORATE/i.test(String(t ?? ""))) || order === "PAY" || order === "PAYOUT";
  return about({
    type: /REFUND|_RF$/.test(order) ? "refund" : /BOX/.test(order) ? "gift" : business ? "business" : order || side.type ? "person" : undefined,
    who: text(side.name) ?? text(side.nickname) ?? text(side.binanceId ?? side.accountId),
  });
}

/** Money that entered or left Binance. A list this key can't read is skipped and named in `refused`. */
export async function fetchCapital(from: number, to: number, k: Key, request: Fetch = fetch, now = Date.now()): Promise<{ rows: Moved[]; refused: string[] }> {
  const rows: Moved[] = [], refused: string[] = [];
  const windows = (days: number, oldest = 0) => {
    const list: [number, number][] = [];
    for (let s = Math.max(from, oldest); s < to; s += days * DAY) list.push([s, Math.min(s + days * DAY - 1, to)]);
    return list;
  };
  const source = async (name: string, read: () => Promise<void>) => {
    try { await read(); } catch (err) {
      // No message means it did not get through: try the whole part again later.
      if (!(err instanceof ExchangeError) || err.code === "rate_limited" || (err.code === "exchange_error" && !err.message)) throw err;
      refused.push(name);
    }
  };
  const list = (body: any, at: any): any[] => { if (!Array.isArray(at)) throw new ExchangeError("exchange_error", String(body?.msg ?? body?.message ?? "refused")); return at; };
  const paged = async (path: string, params: Record<string, string | number>, size: number, pick: (b: any) => any, each: (x: any) => void, page = (n: number): Record<string, number> => ({ page: n + 1, rows: size })) => {
    for (let n = 0; n < 50; n++) {
      const body = await signed(SAPI + path, { ...params, ...page(n) }, k, request);
      const got = list(body, pick(body));
      got.forEach(each);
      if (got.length < size) break;
    }
  };
  const offset = (n: number) => ({ offset: n * 1000, limit: 1000 });

  await source("deposits", async () => {
    for (const [startTime, endTime] of windows(89)) await paged("/capital/deposit/hisrec", { startTime, endTime }, 1000, b => b, x => {
      if ([1, 6].includes(Number(x.status))) rows.push({ id: `dep:${x.id ?? x.txId}`, time: Number(x.insertTime), via: "crypto", coin: String(x.coin), amount: Number(x.amount), info: about({ type: Number(x.transferType) === 1 ? "internal" : undefined, network: text(x.network), address: text(x.sourceAddress) }) });
    }, offset);
  });
  await source("withdrawals", async () => {
    for (const [startTime, endTime] of windows(89)) await paged("/capital/withdraw/history", { startTime, endTime }, 1000, b => b, x => {
      if (Number(x.status) === 6) rows.push({ id: `wd:${x.id}`, time: utc(x.applyTime), via: "crypto", coin: String(x.coin), amount: -(Number(x.amount) + Number(x.transactionFee || 0)), info: about({ type: Number(x.transferType) === 1 ? "internal" : undefined, network: text(x.network), address: text(x.address), fee: positive(x.transactionFee) }) });
    }, offset);
  });
  await source("bank", async () => {
    for (const type of [0, 1]) await paged("/fiat/orders", { transactionType: type, beginTime: from, endTime: to }, 500, b => b?.data ?? (b?.success ? [] : null), x => {
      if (/^(successful|finished)$/i.test(String(x.status))) rows.push({ id: `fiat:${x.orderNo}`, time: Number(x.createTime), via: "bank", coin: String(x.fiatCurrency), amount: (type ? -1 : 1) * Number(x.amount), info: about({ method: text(x.method), fee: positive(x.totalFee) }) });
    });
  });
  await source("card", async () => {
    // Paid from money already on Binance is not new money. A sale stays on Binance until it is withdrawn.
    await paged("/fiat/payments", { transactionType: 0, beginTime: from, endTime: to }, 500, b => b?.data ?? (b?.success ? [] : null), x => {
      if (/^completed$/i.test(String(x.status)) && !/cash balance/i.test(String(x.paymentMethod))) rows.push({ id: `card:${x.orderNo}`, time: Number(x.createTime), via: "card", coin: String(x.cryptoCurrency), amount: Number(x.obtainAmount), info: about({ method: text(x.paymentMethod), fiat: text(x.fiatCurrency), fiatAmount: positive(x.sourceAmount), rate: positive(x.price) }) });
    });
  });
  await source("p2p", async () => {
    for (const [startTimestamp, endTimestamp] of windows(30, now - 179 * DAY)) for (const tradeType of ["BUY", "SELL"]) await paged("/c2c/orderMatch/listUserOrderHistory", { tradeType, startTimestamp, endTimestamp }, 100, b => b?.data ?? (b?.success ? [] : null), x => {
      if (x.orderStatus === "COMPLETED") rows.push({ id: `p2p:${x.orderNumber}`, time: Number(x.createTime), via: "p2p", coin: String(x.asset), amount: (tradeType === "BUY" ? 1 : -1) * Number(x.amount), info: about({ who: text(x.counterPartNickName), fiat: text(x.fiat), fiatAmount: positive(x.totalPrice), rate: positive(x.unitPrice), fee: positive(x.commission), method: text(x.payMethodName) }) });
    });
  });
  await source("pay", async () => {
    // A hundred at most and no next page: a fuller stretch of time is asked again in halves.
    const todo = windows(89, now - 540 * DAY), seen = new Set<string>();
    for (let n = 0; todo.length && n < 60; n++) {
      const [startTime, endTime] = todo.shift()!;
      const body = await signed(SAPI + "/pay/transactions", { startTime, endTime, limit: 100 }, k, request);
      const got = list(body, body?.data ?? (body?.success ? [] : null)), middle = Math.floor((startTime + endTime) / 2);
      if (got.length >= 100 && middle > startTime) { todo.unshift([startTime, middle], [middle + 1, endTime]); continue; }
      for (const x of got) if (!seen.has(x.transactionId) && seen.add(x.transactionId)) rows.push({ id: `pay:${x.transactionId}`, time: Number(x.transactionTime), via: "pay", coin: String(x.currency), amount: Number(x.amount), info: payInfo(x) });
    }
  });
  return { rows: rows.filter(r => r.time > 0 && Number.isFinite(r.amount) && r.amount !== 0), refused };
}

async function inDollars<T extends { coin: string; time: number }>(rows: T[], request: Fetch): Promise<(r: T) => number | null> {
  const known = (c: string) => DOLLAR_COINS.includes(c) || c in PEGS;
  const price = await dollarPrices(rows.filter(r => r.coin && !known(r.coin)).map(r => ({ coin: r.coin, time: r.time })), request, "1h");
  return r => (r.coin in PEGS ? PEGS[r.coin] : price(r.coin || "USDT", r.time));
}

export interface LedgerTotal { day: string; symbol: string; coin: string; pnl: number; fee: number; pnlUsd: number; feeUsd: number }
/** Results and fees of the ledger per day, contract and coin. A fee can be paid in BNB. */
export async function ledgerTotals(rows: LedgerRow[], request: Fetch = fetch): Promise<LedgerTotal[]> {
  const kept = rows.flatMap(r => {
    const t = r.type.toUpperCase().replace(/[^A-Z]+/g, "_");
    return /^REALI[SZ]ED_(PNL|PROFIT.*)$/.test(t) ? [{ ...r, pnl: true }] : /^(COMMISSION|TRADING_FEE|FEE)$/.test(t) ? [{ ...r, pnl: false }] : [];
  });
  const price = await dollarPrices(kept.filter(r => !DOLLAR_COINS.includes(r.coin)).map(r => ({ coin: r.coin, time: r.time })), request), out = new Map<string, LedgerTotal>();
  for (const r of kept) {
    const day = new Date(r.time).toISOString().slice(0, 10), key = `${day}|${r.symbol}|${r.coin}`, usd = r.amount * (price(r.coin || "USDT", r.time) ?? 0);
    const t = out.get(key) ?? { day, symbol: r.symbol, coin: r.coin, pnl: 0, fee: 0, pnlUsd: 0, feeUsd: 0 };
    if (r.pnl) { t.pnl += r.amount; t.pnlUsd += usd; } else { t.fee -= r.amount; t.feeUsd -= usd; }
    out.set(key, t);
  }
  return [...out.values()];
}

/** Ledger entries as flows. The key uses whole seconds, so the file and the direct answer give the same one. */
export async function ledgerFlows(kind: FuturesKind, rows: LedgerRow[], request: Fetch = fetch): Promise<Flow[]> {
  const kept = rows.flatMap(r => { const k = ledgerKind(r.type); return k && r.amount !== 0 ? [{ ...r, k }] : []; });
  const rate = await inDollars(kept, request), seen = new Map<string, number>();
  return kept.map(r => {
    const base = hash("binance", kind, r.k, r.symbol, r.coin, Math.floor(r.time / 1000), r.amount), n = seen.get(base) ?? 0, d = rate(r);
    seen.set(base, n + 1);
    return { key: `${base}.${n}`, exchange: "binance", wallet: kind, at: new Date(r.time), kind: r.k, via: r.type, coin: r.coin, amount: r.amount, usd: d === null ? null : r.amount * d, symbol: symbolIn(kind, r.symbol) };
  });
}

const symbolIn = (kind: FuturesKind, s: string) => (!s ? null : kind === "coinm" ? s : readSymbol(s, "binance", "futures")?.symbol ?? s);

export const forcedFlows = (kind: FuturesKind, list: Awaited<ReturnType<typeof fetchForced>>): Flow[] => list.map(f => ({
  key: `force:${kind}:${f.id}`, exchange: "binance", wallet: kind, at: new Date(f.time), kind: f.adl ? "adl" : "liquidation", via: "force", coin: "", amount: f.quantity, usd: null, symbol: symbolIn(kind, f.symbol),
}));

export async function capitalFlows(rows: Moved[], request: Fetch = fetch): Promise<Flow[]> {
  const rate = await inDollars(rows, request);
  return rows.map(r => {
    const d = rate(r);
    return { key: r.id, exchange: "binance", wallet: "account", at: new Date(r.time), kind: r.amount > 0 ? "deposit" : "withdrawal", via: r.via, coin: r.coin, amount: r.amount, usd: d === null ? null : r.amount * d, symbol: null, info: r.info ?? null };
  });
}
