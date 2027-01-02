import { createHash, createHmac } from "node:crypto";
import { readSymbol, type Note, type RowIssue, type SymbolInfo } from "./trade-file.ts";
import { DOLLAR_COINS, MONEY, allPairs, dollarPrices, mapLimit, type PriceAt } from "./dollar-price.ts";
import { keyFills, type Fill, type Market } from "./round-trips.ts";
import { MoreError, addLeverage, bitgetFills, bitgetKeyAccess, okxAccess, pause, politely, type Forced } from "./exchange-okx-bitget.ts";
import { okxAsk, okxConverts, okxRecent } from "./okx.ts";
import { kucoinFutures, kucoinKeyAccess, kucoinSpot } from "./kucoin.ts";
import type { Flow } from "./trade-flows.ts";
import { noteAnswer, takeTurn } from "./binance-pace.ts";

/**
 * Reads a customer's executed trades straight from Binance, Bybit, OKX, Bitget or KuCoin with a read-only key.
 * Keys are never logged. They are stored (locked) only when the customer asks for automatic
 * updates, and only after checkKeyAccess has shown the key cannot trade on spot or move money.
 */

export interface ApiRequest {
  exchange: "binance" | "bybit" | "okx" | "bitget" | "kucoin";
  market: Extract<Market, "spot" | "futures">;
  apiKey: string;
  apiSecret: string;
  /** OKX, Bitget and KuCoin only: the passphrase chosen when the key was made. */
  passphrase?: string;
  /** Empty means the exchange's full available history. */
  since: Date | null;
  until: Date | null;
  symbols: string[];
  /** Binance spot, with no `symbols`: these as well as the likely ones. */
  known?: string[];
  /** Binance spot: also read coins bought and sold with Convert. */
  converts?: boolean;
}

export interface ApiResult { fills: Fill[]; notes: Note[]; issues: RowIssue[]; checked: string[]; /** Forced closes. */ flows?: Flow[] }

/** A problem the customer can act on. `code` is translated by the site. */
export class ExchangeError extends Error {
  readonly code: "bad_key" | "not_read_only" | "region_blocked" | "rate_limited" | "exchange_error";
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
/** Spot ranges up to this long are read by date (automatic updates); longer ones by trade number. */
const RECENT = 14 * DAY;

type Fetch = typeof fetch;
export const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex");

export async function fetchFills(r: ApiRequest, request: Fetch = fetch, now = Date.now()): Promise<ApiResult> {
  const raw = r.exchange === "binance" ? await binance(r, request, now)
    : r.exchange === "bybit" ? await bybit(r, request, now) : await withPassphrase(r, request, now);
  return { ...await priceFills(r, raw, request), flows: raw.flows };
}

/** Turns what an exchange sent into fills with every amount in dollars, whatever the pair is priced in. */
export async function priceFills(r: Pick<ApiRequest, "exchange" | "market">, raw: RawResult, request: Fetch, as: Market = r.market): Promise<ApiResult> {
  const notes = new Map<string, Note>();
  const issues: RowIssue[] = (raw.unknown ?? []).map(value => ({ row: 0, code: "contract_size", value }));
  raw.rows.sort((a, b) => a.time - b.time);

  // The two sides of each pair. Names such as BTCAEUR or BTCU can only be split with the exchange's own list.
  const sides = new Map<string, SymbolInfo | null>();
  for (const x of raw.rows) {
    if (sides.has(x.symbol)) continue;
    if (x.inverse) { sides.set(x.symbol, { symbol: x.symbol, asset: x.symbol.split("USD_")[0], quote: "USD", futures: true, coinMargined: true }); continue; }
    const s = readSymbol(x.symbol, r.exchange, r.market);
    if (s && r.exchange === "binance" && r.market === "spot" && !(s.quote && DOLLAR_COINS.includes(s.quote))) {
      const p = (await allPairs(request)).get(x.symbol);
      if (p) { s.asset = p.base; s.quote = p.quote; }
    }
    sides.set(x.symbol, s);
  }
  const quoteOf = (x: RawFill) => sides.get(x.symbol)?.quote || "USD";
  const quoted = await dollarPrices(raw.rows.map(x => ({ coin: quoteOf(x), time: x.time })), request);
  // Fees paid in some other coin, often BNB. A missing price only leaves out the fee, so it never stops the trades.
  const feeCoin = (x: RawFill) => x.feeCoin.toUpperCase();
  const odd = raw.rows.filter(x => x.fee && feeCoin(x) && ![quoteOf(x), sides.get(x.symbol)?.asset].includes(feeCoin(x)));
  let fees: PriceAt = coin => (DOLLAR_COINS.includes(coin) ? 1 : null);
  try { fees = await dollarPrices(odd.map(x => ({ coin: feeCoin(x), time: x.time })), request); } catch { /* noted below */ }

  const fills: (Omit<Fill, "key"> & { keyPrice: number })[] = [];
  for (const x of raw.rows) {
    const s = sides.get(x.symbol);
    if (!s) continue;
    // Lira into USDT, or BUSD into USDT, is changing money and not a trade.
    if (r.market === "spot" && (DOLLAR_COINS.includes(s.asset) || MONEY.includes(s.asset))) continue;
    const rate = quoted(quoteOf(x), x.time);
    if (rate === null) {
      if (!issues.some(i => i.value === s.symbol)) issues.push({ row: 0, code: "no_dollar_price", value: s.symbol });
      continue;
    }
    const price = x.price * rate, coin = feeCoin(x);
    const unit = !coin || coin === quoteOf(x) ? rate : coin === s.asset ? price : fees(coin, x.time);
    if (unit === null && x.fee) {
      const n = notes.get(coin);
      if (n) n.count++; else notes.set(coin, { code: "fee_coin", value: coin, count: 1 });
    }
    fills.push({
      exchange: r.exchange, market: x.market ?? as, symbol: s.symbol, asset: s.asset,
      positionSide: x.positionSide, executedAt: new Date(x.time), side: x.side,
      quantity: x.quantity, price, fee: x.fee * (unit ?? 0),
      feeInCoin: r.market === "spot" && x.side === "buy" && coin === s.asset ? x.fee : 0,
      pnl: x.pnl === null ? null : x.pnl * rate, closes: x.closes, leverage: x.leverage ?? null, keyPrice: x.price,
    });
  }
  const list = [...notes.values()];
  if (raw.limitedDays) list.push({ code: "history_limit", value: String(raw.limitedDays), count: 1 });
  if (raw.coinToCoin) list.push({ code: "coin_to_coin", value: "", count: raw.coinToCoin });
  return { fills: keyFills(fills), notes: list, issues, checked: raw.checked };
}

export interface RawFill {
  symbol: string; time: number; side: "buy" | "sell"; quantity: number; price: number;
  fee: number; feeCoin: string; pnl: number | null; positionSide: string; closes: boolean;
  /** A contract paid in the coin itself: `quantity` is in dollars. */
  inverse?: boolean;
  /** Where one list holds trades of two markets. */
  market?: Market;
  /** The order's number, by which its leverage is found. */
  order?: string;
  leverage?: number;
}
interface RawResult { rows: RawFill[]; checked: string[]; limitedDays: number | null; coinToCoin?: number; flows?: Flow[]; /** Contracts whose size is not known, so their trades are left out. */ unknown?: string[] }

export async function getJson(request: Fetch, url: string, headers: Record<string, string>, again = true): Promise<{ status: number; body: any }> {
  if (request === fetch && !await takeTurn(url)) throw new ExchangeError("rate_limited");
  let resp: Response | null = null;
  const sentAt = Date.now();
  try {
    resp = await request(url, { headers, signal: AbortSignal.timeout(15_000) });
  } catch {
    if (!again) throw new ExchangeError("exchange_error");
  }
  if (resp && request === fetch) noteAnswer(url, resp, sentAt);
  // A broken connection or a hiccup at the exchange: one more try, as these requests only read.
  if (!resp || (resp.status >= 500 && again)) { await pause(500); return getJson(request, url, headers, false); }
  if (resp.status === 451 || resp.status === 403) throw new ExchangeError("region_blocked");
  if (resp.status === 429 || resp.status === 418) throw new ExchangeError("rate_limited");
  return { status: resp.status, body: await resp.json().catch(() => null) };
}

// ── Key check ────────────────────────────────────────────────────────────────

/**
 * What a key is allowed to do. A key we store must not be able to withdraw, transfer, or trade spot.
 * One exception: Binance only shows futures trades to keys with "Enable Futures" switched on (and
 * may switch on options and portfolio margin with it), which also allows futures orders. We never
 * send orders, and Binance requires such keys to be limited to fixed IP addresses (our server's), so a
 * stolen copy is useless elsewhere.
 */
export interface KeyAccess { readOnly: boolean; canFutures: boolean; problems: string[] }

export async function checkKeyAccess(
  exchange: ApiRequest["exchange"], apiKey: string, apiSecret: string, request: Fetch = fetch, passphrase = "",
): Promise<KeyAccess> {
  if (exchange === "okx" || exchange === "bitget" || exchange === "kucoin") {
    const k = { apiKey, apiSecret, passphrase };
    return asExchangeError(() => exchange === "okx" ? okxAsk(k, "/api/v5/account/config", request).then(d => okxAccess(String(d[0]?.perm ?? "")))
      : exchange === "kucoin" ? kucoinKeyAccess(k, request) : bitgetKeyAccess(k, request));
  }
  if (exchange === "binance") {
    const query = new URLSearchParams({ recvWindow: "10000", timestamp: String(Date.now()) }).toString();
    const { body } = await getJson(request,
      `https://api.binance.com/sapi/v1/account/apiRestrictions?${query}&signature=${sign(apiSecret, query)}`,
      { "X-MBX-APIKEY": apiKey });
    if (!body || typeof body.enableReading !== "boolean") {
      if ([-2014, -2015, -1022, -2008].includes(body?.code)) throw new ExchangeError("bad_key");
      throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
    }
    return binanceAccess(body);
  }
  return bybitAccess(await bybitAsk({ apiKey, apiSecret }, "/v5/user/query-api", {}, request));
}

export function binanceAccess(r: Record<string, unknown>): KeyAccess {
  const risky = ["enableWithdrawals", "enableInternalTransfer", "permitsUniversalTransfer", "enableSpotAndMarginTrading",
    "enableMargin", "enableFixApiTrade"];
  const problems = risky.filter(k => r[k] === true);
  if (r["enableReading"] !== true) problems.push("enableReading");
  return { readOnly: problems.length === 0, canFutures: r["enableFutures"] === true, problems };
}

export function bybitAccess(r: { readOnly?: number; permissions?: Record<string, string[]> }): KeyAccess {
  const problems = r.readOnly === 1 ? [] : ["readOnly"];
  for (const [group, list] of Object.entries(r.permissions ?? {})) {
    if (r.readOnly !== 1 && group !== "Exchange" && Array.isArray(list) && list.length) problems.push(group);
  }
  return { readOnly: r.readOnly === 1, canFutures: true, problems };
}

// ── Binance ──────────────────────────────────────────────────────────────────

/** Pairs looked at first when the customer names none: the busiest ones, and every pair of the coins they hold now. */
const BUSY_PAIRS = 120;
let busy: { at: number; pairs: string[] } | null = null;
const REFUSED = [-2014, -2015, -1022, -2008];

export async function spotPairs(r: Pick<ApiRequest, "apiKey" | "apiSecret">, request: Fetch): Promise<string[]> {
  const known = await allPairs(request);
  if (!busy || Date.now() - busy.at > DAY || request !== fetch) {
    const { body } = await getJson(request, "https://api.binance.com/api/v3/ticker/24hr?type=MINI", {});
    if (!Array.isArray(body)) throw new ExchangeError("exchange_error");
    const last = new Map<string, number>(body.map((t: any) => [String(t.symbol), Number(t.lastPrice)]));
    const worth = (q: string) => (DOLLAR_COINS.includes(q) ? 1 : last.get(q + "USDT") || 1 / (last.get("USDT" + q) || Infinity));
    const pairs = body.map((t: any) => ({ symbol: String(t.symbol), p: known.get(String(t.symbol)), volume: Number(t.quoteVolume) }))
      .filter(t => t.p?.trading && !DOLLAR_COINS.includes(t.p.base))
      .sort((a, b) => b.volume * worth(b.p!.quote) - a.volume * worth(a.p!.quote)).slice(0, BUSY_PAIRS).map(t => t.symbol);
    busy = { at: Date.now(), pairs };
  }
  const query = new URLSearchParams({ omitZeroBalances: "true", recvWindow: "10000", timestamp: String(Date.now()) }).toString();
  const { body } = await getJson(request, `https://api.binance.com/api/v3/account?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
  const held = Array.isArray(body?.balances) ? body.balances.map((b: any) => String(b.asset)) : [];
  // "LDBTC" is BTC in flexible savings. BTC, ETH, BNB and SOL have so many pairs that the busy ones will do.
  const coins = new Set(held.flatMap((c: string) => (c.startsWith("LD") && c.length > 3 ? [c, c.slice(2)] : [c])).slice(0, 60));
  const theirs = [...known].filter(([, p]) => p.trading && coins.has(p.base) && !DOLLAR_COINS.includes(p.base)).map(([s]) => s).slice(0, 80);
  return [...new Set([...DEFAULT_SYMBOLS, ...theirs, ...busy.pairs])];
}

const FAPI = "https://fapi.binance.com/fapi/v1", DAPI = "https://dapi.binance.com/dapi/v1";
/** COIN-M contracts are named BTCUSD_PERP or BTCUSD_260327. */
const COIN_CONTRACT = /^[A-Z0-9]+USD_(PERP|\d{6})$/;

/**
 * A COIN-M contract is worth a fixed number of dollars (100 for BTC, 10 for every other coin), and its
 * profit and fee are paid in the coin. The amount is kept in dollars, because that is what stays equal
 * between opening and closing; lib/round-trips.ts turns it back into coins.
 */
export function coinContract(x: RawFill): RawFill {
  const dollars = x.symbol.startsWith("BTCUSD_") ? 100 : 10, coin = x.symbol.split("USD_")[0];
  const inCoin = !x.feeCoin || x.feeCoin === coin;
  return { ...x, inverse: true, quantity: x.quantity * dollars, fee: inCoin ? x.fee * x.price : x.fee, feeCoin: inCoin ? "USD" : x.feeCoin, pnl: (x.pnl ?? 0) * x.price };
}

/** The futures pairs that were traded since then: every trade pays a fee, and fees are listed for all pairs at once. */
async function futuresPairs(base: string, r: ApiRequest, request: Fetch, since: number, until: number): Promise<string[]> {
  const found = new Set<string>();
  // Realized profit too: some trades are free of fees.
  const coinPaid = base === DAPI;
  for (const incomeType of ["COMMISSION", "REALIZED_PNL"]) {
    for (let start = since, page = 0; start < until && page < MAX_PAGES; page++) {
      const query = new URLSearchParams({ incomeType, startTime: String(start), endTime: String(until), limit: "1000", recvWindow: "10000", timestamp: String(Date.now()) }).toString();
      const { body } = await getJson(request, `${base}/income?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
      if (!Array.isArray(body)) {
        if (REFUSED.includes(body?.code)) throw new ExchangeError("bad_key");
        throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
      }
      // Either address may list both kinds of contract, so each keeps its own.
      for (const x of body) if (x.symbol && COIN_CONTRACT.test(String(x.symbol)) === coinPaid) found.add(String(x.symbol));
      if (body.length < 1000) break;
      start = Math.max(start + 1, Number(body[body.length - 1].time));
    }
  }
  return [...found];
}

/**
 * Binance Convert, which the trade list leaves out, at most 30 days a request. Swapping one coin for
 * another is selling the first and buying the second, at that minute's dollar price.
 */
export async function convertFills(r: ApiRequest, request: Fetch, since: number, until: number): Promise<{ rows: RawFill[]; coinToCoin: number }> {
  const swaps = new Map<string, { from: string; to: string; gave: number; got: number; time: number }>();
  for (let start = since; start < until; ) {
    const end = Math.min(start + 30 * DAY - 1, until);
    const query = new URLSearchParams({ startTime: String(start), endTime: String(end), limit: "1000", recvWindow: "10000", timestamp: String(Date.now()) }).toString();
    const { body } = await getJson(request, `https://api.binance.com/sapi/v1/convert/tradeFlow?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
    if (body?.code) throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
    for (const x of body?.list ?? []) {
      const gave = Number(x.fromAmount), got = Number(x.toAmount);
      if (x.orderStatus === "SUCCESS" && gave > 0 && got > 0) swaps.set(String(x.orderId), { from: String(x.fromAsset), to: String(x.toAsset), gave, got, time: Number(x.createTime) });
    }
    start = end + 1;
  }
  const isDollar = (c: string) => DOLLAR_COINS.includes(c), isMoney = (c: string) => isDollar(c) || MONEY.includes(c);
  const list = [...swaps.values()].filter(s => !(isMoney(s.from) && isMoney(s.to)));
  const price = await dollarPrices(list.filter(s => !isDollar(s.from) && !isDollar(s.to)).flatMap(s => [{ coin: s.from, time: s.time }, { coin: s.to, time: s.time }]), request);
  const rows: RawFill[] = [];
  let coinToCoin = 0;
  for (const s of list) {
    const a = price(s.from, s.time), b = price(s.to, s.time);
    const dollars = isDollar(s.from) ? s.gave : isDollar(s.to) ? s.got : a !== null ? a * s.gave : b !== null ? b * s.got : null;
    if (dollars === null) { coinToCoin++; continue; }
    const leg = (coin: string, side: "buy" | "sell", quantity: number) => {
      if (!isMoney(coin)) rows.push({ symbol: coin + "USDT", time: s.time, side, quantity, price: dollars / quantity, fee: 0, feeCoin: "USDT", pnl: null, positionSide: "", closes: false });
    };
    leg(s.from, "sell", s.gave);
    leg(s.to, "buy", s.got);
  }
  return { rows, coinToCoin };
}

/** Binance margin, cross and isolated: the trades of these pairs. They are missing from the spot list. */
export async function marginFills(k: { apiKey: string; apiSecret: string }, symbols: string[], request: Fetch = fetch): Promise<ApiResult & { found: string[]; refused: string | null }> {
  const rows: RawFill[] = [], found = new Set<string>(), LIMIT = 500;
  let refused: string | null = null;
  await mapLimit(symbols.flatMap(symbol => [{ symbol, isolated: false }, { symbol, isolated: true }]), async ({ symbol, isolated }) => {
    for (let fromId = 0, page = 0; page < MAX_PAGES * 2; page++) {
      const query = new URLSearchParams({ symbol, isIsolated: isolated ? "TRUE" : "FALSE", fromId: String(fromId), limit: String(LIMIT), recvWindow: "10000", timestamp: String(Date.now()) }).toString();
      const { body } = await getJson(request, `https://api.binance.com/sapi/v1/margin/myTrades?${query}&signature=${sign(k.apiSecret, query)}`, { "X-MBX-APIKEY": k.apiKey });
      if (!Array.isArray(body)) {
        if (REFUSED.includes(body?.code)) throw new ExchangeError("bad_key");
        if (typeof body?.code !== "number" || [-1000, -1001, -1003, -1007, -1021].includes(body.code)) throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
        // A pair that was never on margin, or an isolated account that does not exist.
        if (![-1121, -11001].includes(body.code)) refused ??= `${body.code} ${body.msg}`;
        return;
      }
      for (const t of body) {
        found.add(symbol);
        rows.push({ symbol, time: Number(t.time), side: t.isBuyer ? "buy" : "sell", quantity: Number(t.qty), price: Number(t.price), fee: Number(t.commission ?? 0), feeCoin: String(t.commissionAsset ?? ""), pnl: null, positionSide: isolated ? "isolated" : "", closes: false });
      }
      if (body.length < LIMIT) return;
      fromId = Number(body.at(-1).id) + 1;
    }
  });
  return { ...await priceFills({ exchange: "binance", market: "spot" }, { rows, checked: symbols, limitedDays: null }, request, "margin"), found: [...found], refused };
}

async function binance(r: ApiRequest, request: Fetch, now: number): Promise<RawResult> {
  if (r.market !== "futures") return binanceTrades(r, "https://api.binance.com/api/v3/myTrades", r.symbols, request, now);
  // USDⓈ-M and COIN-M are two separate places at Binance, read with the same key.
  const coin = r.symbols.filter(s => COIN_CONTRACT.test(s)), usd = r.symbols.filter(s => !COIN_CONTRACT.test(s));
  const parts: RawResult[] = [];
  if (!r.symbols.length || usd.length) parts.push(await binanceTrades(r, `${FAPI}/userTrades`, usd, request, now));
  if (!r.symbols.length || coin.length) {
    try {
      const c = await binanceTrades(r, `${DAPI}/userTrades`, coin, request, now);
      parts.push({ ...c, rows: c.rows.map(coinContract) });
    } catch (err) {
      // An account without COIN-M still brings its other futures. Being too fast is worth another try later.
      if (!(err instanceof ExchangeError) || err.code === "rate_limited" || !parts.length) throw err;
    }
  }
  return { rows: parts.flatMap(p => p.rows), checked: parts.flatMap(p => p.checked), limitedDays: parts[0].limitedDays };
}

async function binanceTrades(r: ApiRequest, base: string, symbols: string[], request: Fetch, now: number): Promise<RawResult> {
  const futures = r.market === "futures";
  const call = async (params: Record<string, string | number>) => {
    const query = new URLSearchParams({ ...params, limit: "1000", recvWindow: "10000", timestamp: String(Date.now()) } as Record<string, string>).toString();
    const { body } = await getJson(request, `${base}?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
    if (Array.isArray(body)) return body as any[];
    if (body?.code === -1121) return null; // unknown symbol
    if (REFUSED.includes(body?.code)) throw new ExchangeError("bad_key");
    throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
  };

  const until = Math.min(r.until?.getTime() ?? now, now);
  // Binance futures only answers for the last three months.
  const oldest = now - 89 * DAY;
  const since = futures ? Math.max(r.since?.getTime() ?? oldest, oldest) : r.since?.getTime() ?? 0;
  const rows: RawFill[] = [], checked: string[] = [];
  const pairs = symbols.length ? symbols : futures ? await futuresPairs(base.replace("/userTrades", ""), r, request, since, until) : [...new Set([...r.known ?? [], ...await spotPairs(r, request)])];
  let coinToCoin = 0;

  const readPair = async (symbol: string) => {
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
    } else if (r.since && until - since <= RECENT) {
      // Automatic updates ask for the last few hours: read them by time, one day per request at most.
      for (let start = since, page = 0; start < until && page < MAX_PAGES; page++) {
        const end = Math.min(start + DAY - 1, until);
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
    if (!known) return;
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
  };
  await mapLimit(pairs, readPair);
  if (r.converts && !futures) {
    // Two years at most. A key that may not read Convert still brings its trades.
    try {
      const c = await convertFills(r, request, Math.max(since, now - 730 * DAY), until);
      rows.push(...c.rows);
      coinToCoin = c.coinToCoin;
    } catch (err) { if (!(err instanceof ExchangeError)) throw err; }
  }
  return { rows, checked, coinToCoin, limitedDays: futures && (r.since === null || r.since.getTime() < oldest) ? 89 : null };
}

// ── Bybit ────────────────────────────────────────────────────────────────────

/** Bybit keeps customers of these countries on addresses of their own, and a key only works at its own. */
export const BYBIT_HOSTS = ["https://api.bybit.com", "https://api.bybit.tr", "https://api.bybit.ae", "https://api.bybit.kz", "https://api.bybit.eu", "https://api.bybitgeorgia.ge", "https://api.bybit.id"];
const bybitHome = new Map<string, string>();

/** One signed request, at the address that knows this key. */
export async function bybitAsk(k: { apiKey: string; apiSecret: string }, path: string, params: Record<string, string>, request: Fetch = fetch): Promise<any> {
  const query = new URLSearchParams(params).toString(), name = createHash("sha256").update(k.apiKey).digest("hex"), known = bybitHome.get(name), window = "10000";
  for (const host of known ? [known] : BYBIT_HOSTS) {
    const ts = String(Date.now());
    const { body } = await getJson(request, host + path + (query ? `?${query}` : ""), {
      "X-BAPI-API-KEY": k.apiKey, "X-BAPI-TIMESTAMP": ts, "X-BAPI-RECV-WINDOW": window, "X-BAPI-SIGN": sign(k.apiSecret, ts + k.apiKey + window + query),
    });
    if (body?.retCode === 10003 && !known) continue; // no such key here
    if ([10003, 10004, 10005, 10010, 33004].includes(body?.retCode)) throw new ExchangeError("bad_key");
    if ([10006, 10018].includes(body?.retCode)) throw new ExchangeError("rate_limited");
    if (body?.retCode !== 0) throw new ExchangeError("exchange_error", String(body?.retMsg ?? ""));
    bybitHome.set(name, host);
    return body.result;
  }
  throw new ExchangeError("bad_key");
}

async function bybitPages(k: { apiKey: string; apiSecret: string }, path: string, params: Record<string, string>, request: Fetch): Promise<any[]> {
  const out: any[] = [];
  for (let page = 0, cursor = ""; page < MAX_PAGES; page++) {
    const part = await politely(() => bybitAsk(k, path, { ...params, limit: "100", ...(cursor ? { cursor } : {}) }, request));
    out.push(...part?.list ?? []);
    if (!(cursor = part?.nextPageCursor ?? "")) break;
  }
  return out;
}

async function bybit(r: ApiRequest, request: Fetch, now: number): Promise<RawResult> {
  const until = Math.min(r.until?.getTime() ?? now, now);
  const oldest = now - 729 * DAY; // two years is all Bybit keeps
  const since = Math.max(r.since?.getTime() ?? oldest, oldest);
  const futures = r.market === "futures", category = futures ? "linear" : "spot";
  const rows: RawFill[] = [], forced: Forced[] = [];
  const seen = new Set<string>();

  for (const symbol of r.symbols.length ? r.symbols : [""]) {
    for (let start = since; start < until; start += WEEK) {
      const part = { category, startTime: String(start), endTime: String(Math.min(start + WEEK - 1, until)), ...(symbol ? { symbol } : {}) }, closed: RawFill[] = [];
      for (const t of await bybitPages(r, "/v5/execution/list", part, request)) {
        // Funding and daily settlement move money and no coins. All else does, also what Bybit closed itself.
        if (seen.has(t.execId) || /^(Funding|SessionSettlePnL)$/.test(t.execType) || !(Number(t.execQty) > 0)) continue;
        seen.add(t.execId);
        const row: RawFill = {
          symbol: t.symbol, time: Number(t.execTime), side: t.side === "Buy" ? "buy" : "sell",
          quantity: Number(t.execQty), price: Number(t.execPrice),
          fee: Number(t.execFee || 0), feeCoin: String(t.feeCurrency ?? ""), pnl: null, positionSide: "",
          // One order can close a position and open the opposite one, so this is true only for a pure close.
          closes: futures && Number(t.closedSize || 0) >= Number(t.execQty), order: String(t.orderId),
        };
        rows.push(row);
        if (futures && Number(t.closedSize) > 0) closed.push(row);
        if (/^(BustTrade|AdlTrade)$/.test(t.execType)) forced.push({ id: String(t.execId), time: row.time, symbol: row.symbol, quantity: row.quantity, adl: t.execType === "AdlTrade" });
      }
      // The leverage is told with the result of each order that closed something. Open trades: lib/leverage.ts.
      await addLeverage(closed, async () => (await bybitPages(r, "/v5/position/closed-pnl", part, request)).map(o => [o.orderId, o.leverage]));
    }
  }
  return { rows, checked: r.symbols, limitedDays: r.since !== null && r.since.getTime() < oldest ? 729 : null, flows: forcedAsFlows("bybit", forced) };
}

// ── OKX, KuCoin and Bitget ──────────────────────────────

export async function asExchangeError<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); }
  catch (err) { if (err instanceof MoreError) throw new ExchangeError(err.code, err.message); throw err; }
}

/** Liquidations and auto-deleveraging, to be marked on the trades they ended. */
export const forcedAsFlows = (exchange: Exclude<ApiRequest["exchange"], "binance">, list: Forced[]): Flow[] => list.map(f => ({
  key: `${exchange}:force:${f.id}`, exchange, wallet: /USD_(PERP|\d{6})$/.test(f.symbol) ? "coinm" : "usdm", at: new Date(f.time), kind: f.adl ? "adl" : "liquidation", via: "force",
  coin: "", amount: f.quantity, usd: null, symbol: /USD_(PERP|\d{6})$/.test(f.symbol) ? f.symbol : readSymbol(f.symbol, exchange, "futures")?.symbol ?? f.symbol,
}));

async function withPassphrase(r: ApiRequest, request: Fetch, now: number): Promise<RawResult> {
  if (!r.passphrase) throw new ExchangeError("bad_key");
  const k = { apiKey: r.apiKey, apiSecret: r.apiSecret, passphrase: r.passphrase };
  if (r.exchange === "bitget") {
    const got = await asExchangeError(() => bitgetFills({ ...r, exchange: "bitget", passphrase: k.passphrase }, request, now));
    return { rows: got.rows, checked: r.symbols, limitedDays: got.limitedDays, flows: forcedAsFlows("bitget", got.forced) };
  }
  // KuCoin's spot list is read a week at a time: one week when connecting, up to eight when the server was off for a while.
  // lib/older-okx-kucoin.ts reads what is older, for OKX too.
  const days = r.exchange === "kucoin" && r.market === "spot" ? (r.since ? 56 : 7) : 89, oldest = now - days * DAY;
  const since = Math.max(r.since?.getTime() ?? oldest, oldest), until = Math.min(r.until?.getTime() ?? now, now);
  const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(SWAP|PERP)$/, ""), wanted = new Set(r.symbols.map(plain));
  const keep = <T extends { symbol: string }>(list: T[]) => (wanted.size ? list.filter(x => wanted.has(plain(x.symbol))) : list);
  return asExchangeError(async () => {
    let rows: RawFill[], forced: Forced[] = [], unknown: string[] = [];
    if (r.exchange === "okx") {
      ({ rows, forced, unknown } = await okxRecent(k, r.market, since, until, request));
      if (r.market === "spot") {
        try { rows.push(...await okxConverts(k, r.since?.getTime() ?? 0, until, request)); }
        catch (err) { if (!(err instanceof MoreError) || err.code !== "exchange_error" || !err.message) throw err; } // Convert is not offered everywhere
      }
    } else if (r.market === "futures") ({ rows, forced, unknown } = await kucoinFutures(k, since, until + 1, request, now));
    else {
      rows = [];
      for (let end = until + 1; end > since; end -= 7 * DAY) rows.push(...(await kucoinSpot(k, Math.max(since, end - 7 * DAY), end, [], request, now)).rows);
    }
    return {
      rows: keep(rows), checked: r.symbols, limitedDays: r.since === null || r.since.getTime() < oldest ? days : null,
      flows: forcedAsFlows(r.exchange as "okx" | "kucoin", keep(forced)), unknown: wanted.size ? [] : unknown,
    };
  });
}
