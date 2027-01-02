import { createHash, createHmac } from "node:crypto";
import { MoreError, ORDER_WAITS, addLeverage, call, politely, type Forced } from "./exchange-okx-bitget.ts";
import type { Funding, Move } from "./okx.ts";
import { mapLimit } from "./dollar-price.ts";
import type { RawFill } from "./exchange-fills.ts";

/**
 * Everything read from KuCoin with a read-only key (the permission "General" and nothing else).
 *
 * KuCoin has no list of the pairs someone traded, and its trade list wants a pair. So the account ledger is
 * read first: it names the pair of every trade.
 * - The last 7 days: /api/v1/hf/accounts/ledgers and /api/v3/hf/margin/account/ledgers, then each pair's trades.
 * - The last year: /api/v1/accounts/ledgers, a day at a time. Trades that the trade list no longer has are put
 *   together from the ledger.
 * - Before that: the old trade list /api/v1/fills, a week at a time, back to when KuCoin opened.
 * - Futures: /api/v1/fills on the futures address, at most three months, and the leverage of each order, /api/v1/orders.
 * - Unified accounts have one list for everything: /api/ua/v2/unified/order/execution.
 */
export interface KucoinKey { apiKey: string; apiSecret: string; passphrase: string }
type Fetch = typeof fetch;
const SPOT = "https://api.kucoin.com", FUTURES = "https://api-futures.kucoin.com";
const DAY = 86_400_000;
export const WEEK = 7 * DAY;
export const KUCOIN_OPENED = Date.UTC(2017, 8, 1);
/** Before this day trades were kept in another list. */
const OLD_LIST_ENDS = Date.UTC(2019, 1, 18);
/** Trading on the "high frequency" accounts, whose trade list wants a pair, and unified accounts. */
const HF_BEGAN = Date.UTC(2022, 0, 1), UNIFIED_BEGAN = Date.UTC(2025, 0, 1);
const LEDGER_AGE = 364 * DAY;

const b64 = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64");
const nameOf = (k: KucoinKey) => createHash("sha256").update(k.apiKey).digest("hex");
const version = new Map<string, string>();

export async function kucoinAsk(k: KucoinKey, base: string, path: string, request: Fetch = fetch): Promise<any> {
  const ask = async (v: string) => {
    const ts = String(Date.now());
    return call(request, base + path, {
      "KC-API-KEY": k.apiKey, "KC-API-SIGN": b64(k.apiSecret, `${ts}GET${path}`), "KC-API-TIMESTAMP": ts,
      "KC-API-PASSPHRASE": b64(k.apiSecret, k.passphrase), "KC-API-KEY-VERSION": v,
    });
  };
  const id = nameOf(k);
  let answer = await ask(version.get(id) ?? "3");
  // Keys made before 2025 have version 2.
  if (!version.has(id) && ["400004", "400005"].includes(String(answer?.code))) {
    const second = await ask("2");
    if (String(second?.code) === "200000") { version.set(id, "2"); answer = second; }
  }
  kucoinCheck(answer);
  if (!version.has(id)) version.set(id, "3");
  return answer.data;
}

export function kucoinCheck(answer: any) {
  const code = String(answer?.code ?? "");
  if (code === "200000") return;
  // Unknown key, wrong passphrase or signature, an address that is not on the key's list, or a missing right.
  if (["400001", "400003", "400004", "400005", "400006", "400007", "411100"].includes(code)) throw new MoreError("bad_key", String(answer?.msg ?? ""));
  if (["429000", "1015", "200002"].includes(code)) throw new MoreError("rate_limited");
  if (code === "400302") throw new MoreError("region_blocked");
  throw new MoreError("exchange_error", String(answer?.msg ?? (code || "no answer")));
}

/** "General" alone can only read. Every other permission can trade, move or lend something. */
export function kucoinAccess(permission: string) {
  const list = permission.split(",").map(s => s.trim()).filter(Boolean), problems = list.filter(p => p !== "General");
  return { readOnly: list.includes("General") && problems.length === 0, canFutures: true, problems };
}
export async function kucoinKeyAccess(k: KucoinKey, request: Fetch = fetch) {
  return kucoinAccess(String((await kucoinAsk(k, SPOT, "/api/v1/user/api-key", request))?.permission ?? ""));
}

const modes = new Map<string, { at: number; unified: boolean }>();
export async function isUnified(k: KucoinKey, request: Fetch = fetch): Promise<boolean> {
  const id = nameOf(k), known = modes.get(id);
  if (known && Date.now() - known.at < DAY && request === fetch) return known.unified;
  let unified = false;
  try { unified = (await kucoinAsk(k, SPOT, "/api/ua/v2/account/mode", request))?.selfAccountMode === "UNIFIED"; }
  catch (err) { if (!(err instanceof MoreError) || err.code === "rate_limited") throw err; }
  modes.set(id, { at: Date.now(), unified });
  return unified;
}

const query = (o: Record<string, string | number | undefined>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([a, v]) => [a, String(v)])).toString();
const get = (k: KucoinKey, base: string, path: string, o: Parameters<typeof query>[0], request: Fetch) => politely(() => kucoinAsk(k, base, `${path}?${query(o)}`, request), 2_500);
const MAX_PAGES = 300;

/** Lists with numbered pages. */
async function pages(k: KucoinKey, base: string, path: string, o: Parameters<typeof query>[0], pageSize: number, request: Fetch): Promise<any[]> {
  const out: any[] = [];
  for (let currentPage = 1; currentPage <= MAX_PAGES; currentPage++) {
    const d = await get(k, base, path, { ...o, currentPage, pageSize }, request), items: any[] = d?.items ?? [];
    out.push(...items);
    if (!items.length || currentPage >= Number(d?.totalPage ?? 1)) break;
  }
  return out;
}
/** Lists where the next part is asked for with the last entry's number. */
async function chain(k: KucoinKey, path: string, o: Parameters<typeof query>[0], size: [name: string, n: number], request: Fetch): Promise<any[]> {
  const out: any[] = [];
  let lastId: string | undefined;
  for (let n = 0; n < MAX_PAGES; n++) {
    const d = await get(k, SPOT, path, { ...o, [size[0]]: size[1], lastId }, request), items: any[] = Array.isArray(d) ? d : d?.items ?? [];
    out.push(...items);
    const next = String((Array.isArray(d) ? items.at(-1)?.id : d?.lastId) ?? "");
    if (items.length < size[1] || !next || next === lastId) break;
    lastId = next;
  }
  return out;
}

// ── spot and margin ──────────────────────────────────────────────────────────

type SpotRow = RawFill & { order: string };
const spotRow = (t: any, margin: string | false = false): SpotRow => ({
  symbol: String(t.symbol), time: Number(t.createdAt), side: /^buy$/i.test(t.side) ? "buy" : "sell", quantity: Number(t.size), price: Number(t.price),
  fee: Number(t.fee || 0), feeCoin: String(t.feeCurrency ?? ""), pnl: null, positionSide: margin === "MARGIN_ISOLATED_TRADE" ? "isolated" : "", closes: false,
  ...(margin ? { market: "margin" as const } : {}), order: String(t.orderId),
});

/** What the ledger says about one trade: its pair and order, and what each coin's balance changed by. */
interface Entry { symbol: string; order: string; trade: string; coin: string; amount: number; fee: number; incoming: boolean; time: number; margin: string | false }
function entryOf(x: any): Entry | null {
  let about: any;
  try { about = typeof x.context === "string" ? JSON.parse(x.context) : x.context; } catch { return null; }
  if (!about?.symbol || !about.orderId || !/^[A-Z0-9]+-[A-Z0-9]+$/i.test(about.symbol)) return null;
  const kind = `${x.accountType ?? ""} ${x.bizType ?? ""}`.toUpperCase();
  return {
    symbol: about.symbol, order: String(about.orderId), trade: String(about.tradeId ?? x.createdAt), coin: String(x.currency).toUpperCase(),
    amount: Number(x.amount), fee: Number(x.fee || 0), incoming: x.direction === "in", time: Number(x.createdAt),
    margin: kind.includes("ISOLATED") ? "MARGIN_ISOLATED_TRADE" : kind.includes("MARGIN") ? "MARGIN_TRADE" : false,
  };
}

/** Trades put together from the ledger: the coin that came in and the one that went out. The amounts include the fee. */
export function tradesFromLedger(entries: Entry[]): { rows: RawFill[]; bad: number } {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) { const key = `${e.symbol}|${e.order}|${e.trade}`; groups.set(key, [...(groups.get(key) ?? []), e]); }
  const rows: RawFill[] = [];
  let bad = 0;
  for (const list of groups.values()) {
    const [base, quote] = list[0].symbol.toUpperCase().split("-"), clean = (e: Entry) => (e.incoming ? e.amount + e.fee : e.amount - e.fee);
    const coin = list.find(e => e.coin === base), money = list.find(e => e.coin === quote);
    const quantity = coin ? clean(coin) : 0, value = money ? clean(money) : 0;
    if (!coin || !money || coin.incoming === money.incoming || !(quantity > 0) || !(value > 0)) { bad++; continue; }
    const paid = list.find(e => e.fee > 0);
    rows.push({
      symbol: coin.symbol, time: coin.time, side: coin.incoming ? "buy" : "sell", quantity: Number(quantity.toPrecision(12)), price: Number((value / quantity).toPrecision(12)),
      fee: paid?.fee ?? 0, feeCoin: paid?.coin ?? "", pnl: null, positionSide: coin.margin === "MARGIN_ISOLATED_TRADE" ? "isolated" : "", closes: false, ...(coin.margin ? { market: "margin" as const } : {}),
    });
  }
  return { rows, bad };
}

/** A list some accounts don't have (never used, or replaced by the unified account) is not a reason to stop. */
async function maybe<T>(run: () => Promise<T[]>, refused?: Set<string>): Promise<T[]> {
  try { return await run(); }
  catch (err) { if (!(err instanceof MoreError) || err.code !== "exchange_error" || !err.message) throw err; refused?.add(err.message.slice(0, 120)); return []; }
}

export interface SpotPart { rows: RawFill[]; symbols: string[]; bad: number; refused: string[]; rebuilt: number }

/**
 * Spot and margin trades from one moment up to another, at most a week apart. `known` are pairs found before:
 * they are asked for as well where the ledger no longer reaches.
 */
export async function kucoinSpot(k: KucoinKey, from: number, to: number, known: string[] = [], request: Fetch = fetch, now = Date.now()): Promise<SpotPart> {
  const inside = (time: number) => time >= from && time < to, refused = new Set<string>(), entries: Entry[] = [];
  const recent = from >= now - WEEK - DAY, range = { startAt: from, endAt: to };
  if (recent) {
    entries.push(...(await maybe(() => chain(k, "/api/v1/hf/accounts/ledgers", { bizType: "TRADE_EXCHANGE", ...range }, ["limit", 200], request), refused)).flatMap(x => entryOf(x) ?? []));
    entries.push(...(await maybe(() => chain(k, "/api/v3/hf/margin/account/ledgers", range, ["limit", 200], request), refused)).flatMap(x => entryOf({ ...x, accountType: `MARGIN ${x.accountType}` }) ?? []));
  } else if (to > now - LEDGER_AGE) {
    const days: number[] = [];
    for (let t = Math.max(from, now - LEDGER_AGE); t < to; t += DAY) days.push(t);
    await mapLimit(days, async t => {
      const got = await maybe(() => pages(k, SPOT, "/api/v1/accounts/ledgers", { startAt: t, endAt: Math.min(t + DAY - 1, to) }, 500, request), refused);
      entries.push(...got.flatMap(x => entryOf(x) ?? []));
    }, 3);
  }
  const seen = entries.filter(e => inside(e.time)), rows: SpotRow[] = [];
  const wanted = new Map<string, Set<string | false>>();
  for (const e of seen) wanted.set(e.symbol, (wanted.get(e.symbol) ?? new Set()).add(e.margin));
  if (!recent && to <= now - LEDGER_AGE + WEEK && from >= HF_BEGAN) for (const s of known) if (!wanted.has(s)) wanted.set(s, new Set([false]));
  await mapLimit([...wanted].flatMap(([symbol, kinds]) => [...kinds].map(kind => ({ symbol, kind }))), async ({ symbol, kind }) => {
    const list = await maybe(() => (kind
      ? chain(k, "/api/v3/hf/margin/fills", { symbol, tradeType: kind, ...range }, ["limit", 100], request)
      : chain(k, "/api/v1/hf/fills", { symbol, ...range }, ["limit", 100], request)), refused);
    // Outside its limits KuCoin answers with the newest week instead of the one asked for.
    rows.push(...list.map(t => spotRow(t, kind)).filter(r => inside(r.time)));
  }, 4);
  if (!recent && to > OLD_LIST_ENDS) for (const tradeType of ["TRADE", "MARGIN_TRADE", "MARGIN_ISOLATED_TRADE"]) {
    if (tradeType !== "TRADE" && to < Date.UTC(2019, 5, 1)) continue; // margin came later
    const orders = new Set(rows.map(r => r.order));
    const list = await maybe(() => pages(k, SPOT, "/api/v1/fills", { tradeType, startAt: Math.max(from, OLD_LIST_ENDS), endAt: to }, 500, request), refused);
    rows.push(...list.map(t => spotRow(t, tradeType === "TRADE" ? false : tradeType)).filter(r => inside(r.time) && !orders.has(r.order)));
  }
  if (from < OLD_LIST_ENDS) {
    const list = await maybe(() => pages(k, SPOT, "/api/v1/hist-orders", { startAt: from, endAt: Math.min(to, OLD_LIST_ENDS) }, 500, request), refused);
    for (const t of list) {
      const time = Number(t.createdAt) < 1e11 ? Number(t.createdAt) * 1000 : Number(t.createdAt), symbol = String(t.symbol);
      if (inside(time)) rows.push({ ...spotRow({ symbol, side: t.side, size: t.amount, price: t.dealPrice, fee: t.fee, feeCurrency: symbol.split("-")[1] }), time, order: "" });
    }
  }
  if (to > UNIFIED_BEGAN && await isUnified(k, request)) for (const tradeType of ["SPOT", "MARGIN"] as const) {
    const orders = new Set(rows.map(r => r.order));
    rows.push(...(await maybe(() => unified(k, tradeType, from, to, request), refused)).filter(t => inside(t.time) && !orders.has(String(t.raw.orderId))).map(t => ({
      ...spotRow({ ...t.raw, createdAt: t.time }, tradeType === "MARGIN" && (t.raw.marginMode === "ISOLATED" ? "MARGIN_ISOLATED_TRADE" : "MARGIN_TRADE")),
    })));
  }
  const have = new Set(rows.map(r => r.order)), lost = tradesFromLedger(seen.filter(e => !have.has(e.order)));
  const good = rows.filter(r => r.quantity > 0 && r.price > 0);
  return {
    rows: [...good.map(({ order: _, ...r }) => r), ...lost.rows], symbols: [...new Set([...good, ...lost.rows].map(r => r.symbol))],
    bad: lost.bad + rows.length - good.length, refused: [...refused], rebuilt: lost.rows.length,
  };
}

const unified = async (k: KucoinKey, tradeType: "SPOT" | "MARGIN" | "FUTURES", from: number, to: number, request: Fetch) =>
  (await chain(k, "/api/ua/v2/unified/order/execution", { tradeType, startAt: from, endAt: to }, ["pageSize", 200], request)).map(raw => ({ raw, time: Math.floor(Number(raw.executionTime) / 1e6) }));

// ── futures ──────────────────────────────────────────────────────────────────

export interface KucoinContract { name: string; size: number; inverse: boolean }
const coinOf = (c: unknown) => (String(c).toUpperCase() === "XBT" ? "BTC" : String(c).toUpperCase());

/** KuCoin writes XBTUSDTM for BTC against USDT. Contracts paid in the coin are worth one dollar each. */
export function contractOf(c: any): KucoinContract {
  const base = coinOf(c.baseCurrency), quote = coinOf(c.quoteCurrency), inverse = c.isInverse === true;
  // A perpetual gets an end date too when KuCoin is about to stop it, but keeps its name.
  const ends = c.type === "FFICSX" && Number(c.expireDate) ? new Date(Number(c.expireDate)).toISOString().slice(2, 10).replace(/-/g, "") : "";
  return { name: inverse ? `${base}USD_${ends || "PERP"}` : `${base}-${quote}-${ends || "SWAP"}`, size: Math.abs(Number(c.multiplier)) || 1, inverse };
}

let listed: { at: number; map: Map<string, KucoinContract> } | null = null;
async function contracts(symbols: string[], request: Fetch): Promise<Map<string, KucoinContract>> {
  if (!listed || Date.now() - listed.at > DAY || request !== fetch) {
    const answer = await politely(() => call(request, `${FUTURES}/api/v1/contracts/active`, {}).then(a => { kucoinCheck(a); return a; }));
    listed = { at: Date.now(), map: new Map((answer.data ?? []).map((c: any) => [String(c.symbol), contractOf(c)])) };
  }
  for (const s of symbols) if (!listed.map.has(s)) {
    const answer = await politely(() => call(request, `${FUTURES}/api/v1/contracts/${encodeURIComponent(s)}`, {})).catch(() => null);
    if (String(answer?.code) === "200000" && answer.data?.symbol) listed.map.set(s, contractOf(answer.data));
  }
  return listed.map;
}

export interface FuturesPart { rows: RawFill[]; forced: Forced[]; symbols: string[]; unknown: string[]; refused: string[] }
export async function kucoinFutures(k: KucoinKey, from: number, to: number, request: Fetch = fetch, now = Date.now()): Promise<FuturesPart> {
  const found: any[] = [], refused = new Set<string>(), weeks: [number, number][] = [];
  for (let end = to; end > from; end -= WEEK) weeks.push([Math.max(from, end - WEEK), end]);
  const both = to > UNIFIED_BEGAN && await isUnified(k, request), seen = new Set<string>();
  await mapLimit(weeks, async ([startAt, endAt]) => {
    if (endAt > now - 92 * DAY) found.push(...await (both ? maybe(() => pages(k, FUTURES, "/api/v1/fills", { startAt, endAt }, 1000, request), refused) : pages(k, FUTURES, "/api/v1/fills", { startAt, endAt }, 1000, request)));
    if (both) found.push(...(await maybe(() => unified(k, "FUTURES", startAt, endAt, request), refused)).map(t => ({ ...t.raw, tradeTime: t.raw.executionTime, tradeType: t.raw.fillType })));
  }, 3);
  const list = found.filter(t => {
    const id = `${t.symbol}|${t.tradeId}|${t.orderId}`;
    if (/funding/i.test(String(t.tradeType)) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const symbols = [...new Set(list.map(t => String(t.symbol)))], info = symbols.length ? await contracts(symbols, request) : new Map<string, KucoinContract>();
  const rows: RawFill[] = [], forced: Forced[] = [], unknown = new Set<string>();
  for (const t of list) {
    const c = info.get(String(t.symbol)), price = Number(t.price), lots = Number(t.size), time = Math.floor(Number(t.tradeTime) / 1e6) || Number(t.createdAt);
    if (!c) { unknown.add(String(t.symbol)); continue; }
    if (time < from || time >= to || !(price > 0) || !(lots > 0)) continue;
    const side = /^buy$/i.test(t.side) ? "buy" as const : "sell" as const, position = /^long$/i.test(t.positionSide) ? "long" : /^short$/i.test(t.positionSide) ? "short" : "";
    const feeCoin = coinOf(t.feeCurrency ?? t.settleCurrency ?? ""), fee = Number(t.fee || 0), pnl = t.fillPnl === undefined || t.fillPnl === "" ? null : Number(t.fillPnl);
    const row: RawFill = {
      symbol: c.name, time, side, quantity: Number((lots * c.size).toPrecision(12)), price, fee: c.inverse ? fee * price : fee, feeCoin: c.inverse ? "USD" : feeCoin,
      pnl: pnl !== null && c.inverse ? pnl * price : pnl, positionSide: position, closes: position !== "" && (position === "long") !== (side === "buy"), order: String(t.orderId), ...(c.inverse ? { inverse: true } : {}),
    };
    rows.push(row);
    if (/^(liquid|adl)$/i.test(String(t.tradeType))) forced.push({ id: `${t.symbol}:${t.tradeId}`, time, symbol: row.symbol, quantity: row.quantity, adl: /adl/i.test(t.tradeType) });
  }
  await addLeverage(rows, async () => {
    const found: [unknown, unknown][] = [], first = Math.max(from - ORDER_WAITS, now - 92 * DAY), parts: number[] = [];
    for (let end = to; end > first; end -= WEEK) parts.push(end);
    await mapLimit(parts, async endAt => { for (const o of await pages(k, FUTURES, "/api/v1/orders", { status: "done", startAt: Math.max(first, endAt - WEEK), endAt }, 1000, request)) found.push([o.id, o.leverage]); }, 3);
    return found;
  });
  return { rows, forced, symbols, unknown: [...unknown], refused: [...refused] };
}

/** Funding for these contracts (KuCoin's own names). */
export async function kucoinFunding(k: KucoinKey, symbols: string[], since: number, until: number, request: Fetch = fetch): Promise<Funding[]> {
  const rows: Funding[] = [], info = symbols.length ? await contracts(symbols, request) : new Map<string, KucoinContract>();
  await mapLimit(symbols, async symbol => {
    const c = info.get(symbol);
    if (!c) return;
    for (let n = 0, offset: string | undefined; n < MAX_PAGES; n++) {
      const d = await get(k, FUTURES, "/api/v1/funding-history", { symbol, startAt: since, endAt: until, maxCount: 100, offset }, request), list: any[] = d?.dataList ?? [];
      for (const f of list) if (Number(f.funding)) rows.push({ id: String(f.id), time: Number(f.timePoint), symbol: c.name, coin: coinOf(f.settleCurrency), amount: Number(f.funding) });
      const next = String(list.at(-1)?.id ?? "");
      if (d?.hasMore !== true || !next || next === offset) break;
      offset = next;
    }
  }, 3);
  return rows;
}

// ── deposits, withdrawals and balances ───────────────────────────────────────

export async function kucoinMoves(k: KucoinKey, from: number, to: number, request: Fetch = fetch): Promise<Move[]> {
  const rows: Move[] = [], parts: { kind: "deposit" | "withdrawal"; startAt: number; endAt: number }[] = [];
  for (const kind of ["deposit", "withdrawal"] as const) for (let t = from; t < to; t += 30 * DAY) parts.push({ kind, startAt: t, endAt: Math.min(t + 30 * DAY - 1, to) });
  await mapLimit(parts, async ({ kind, startAt, endAt }) => {
    for (const x of await pages(k, SPOT, `/api/v1/${kind}s`, { status: "SUCCESS", startAt, endAt }, 500, request)) {
      const id = x.id ?? createHash("sha1").update([x.currency, x.createdAt, x.amount, x.walletTxId].join("|")).digest("hex").slice(0, 20);
      rows.push({ id: `kucoin:${kind}:${id}`, time: Number(x.createdAt), coin: coinOf(x.currency), amount: (kind === "deposit" ? 1 : -1) * Number(x.amount), info: {
        ...(x.isInner === true ? { type: "internal" as const } : {}), ...(x.chain ? { network: String(x.chain) } : {}), ...(x.address ? { address: String(x.address) } : {}), ...(Number(x.fee) > 0 ? { fee: Number(x.fee) } : {}),
      } });
    }
  }, 3);
  return rows;
}

export async function kucoinHeld(k: KucoinKey, market: "spot" | "futures", request: Fetch = fetch): Promise<{ coin: string; amount: number }[]> {
  if (market === "spot") return ((await kucoinAsk(k, SPOT, "/api/v1/accounts", request)) ?? []).map((a: any) => ({ coin: coinOf(a.currency), amount: Number(a.available || 0) + Number(a.holds || 0) }));
  const out: { coin: string; amount: number }[] = [];
  for (const currency of ["USDT", "USDC", "XBT"]) out.push({ coin: coinOf(currency), amount: Number((await kucoinAsk(k, FUTURES, `/api/v1/account-overview?currency=${currency}`, request))?.accountEquity ?? 0) });
  return out;
}
export async function kucoinPrices(request: Fetch = fetch): Promise<Map<string, number>> {
  const answer = await call(request, `${SPOT}/api/v1/market/allTickers`, {});
  kucoinCheck(answer);
  return new Map((answer.data?.ticker ?? []).map((t: any) => [String(t.symbol).replace("-", ""), Number(t.last)]));
}
