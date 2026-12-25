import { ExchangeError, asExchangeError, getJson, sign, type ApiRequest } from "./exchange-fills.ts";
import { BITGET, MoreError, bitgetCheck, bitgetHeaders, call } from "./exchange-okx-bitget.ts";
import { okxAsk } from "./okx.ts";
import { kucoinHeld, kucoinPrices } from "./kucoin.ts";
import { otherTickers } from "./more-prices.ts";

/**
 * What a customer's trading account is worth now, read with the same read-only key as their trades.
 *
 * Binance spot:    GET /api/v3/account, coins only, priced with /api/v3/ticker/price
 * Binance, other wallets: GET /sapi/v1/asset/wallet/balance (Funding, Earn, futures…), which reading alone allows
 * Binance futures: GET /fapi/v3/account, each margin coin with its open profit or loss
 * Bybit:           GET /v5/account/wallet-balance (UNIFIED), totalEquity in dollars
 * OKX:             GET /api/v5/account/balance, totalEq in dollars, and the Funding account's coins
 * KuCoin spot:     GET /api/v1/accounts (Funding, Trading and Margin), priced with /api/v1/market/allTickers
 * KuCoin futures:  GET /api/v1/account-overview for each coin it can hold
 * Bitget spot:     GET /api/v2/spot/account/assets, priced with /api/v2/spot/market/tickers
 * Bitget futures:  GET /api/v2/mix/account/accounts, usdtEquity
 *
 * On Bybit and Bitget, money in funding or savings wallets is not part of these accounts; on OKX and KuCoin, money in Earn is not.
 */
export interface HeldCoin { coin: string; amount: number; usd: number }
export interface Balance {
  /** In dollars (USDT and other dollar coins count as one dollar). */
  total: number;
  /** Largest first. */
  coins: HeldCoin[];
  /** Coins with no dollar price: listed, but not in the total. */
  unpriced: string[];
}
type Credentials = Pick<ApiRequest, "exchange" | "market" | "apiKey" | "apiSecret" | "passphrase">;
type Fetch = typeof fetch;

/** Bybit and OKX keep spot and futures in one account, so two connections there share one balance. */
export const accountOf = (exchange: string, market: string) => (exchange === "bybit" || exchange === "okx" ? "all" : market);
export const accountKey = (r: { exchange: string; account: string }) => `${r.exchange}:${r.account}`;

const DOLLARS = new Set(["USD", "USDT", "USDC", "FDUSD", "BUSD", "TUSD", "USDE", "USDS", "DAI", "USDP"]);
type Prices = Map<string, number>;

/** Dollars for one coin, or null when no pair gives a price. */
export function coinPrice(coin: string, prices: Prices): number | null {
  if (DOLLARS.has(coin)) return 1;
  for (const quote of ["USDT", "USDC", "FDUSD"]) {
    const p = prices.get(coin + quote);
    if (p) return p;
  }
  const inBtc = prices.get(coin + "BTC"), btc = prices.get("BTCUSDT");
  if (inBtc && btc) return inBtc * btc;
  return null;
}

function addUp(held: { coin: string; amount: number }[], prices: Prices): Balance {
  const coins: HeldCoin[] = [], unpriced: string[] = [];
  for (const h of held) {
    if (!Number.isFinite(h.amount) || h.amount === 0) continue;
    const coin = h.coin.toUpperCase(), price = coinPrice(coin, prices);
    if (price === null) unpriced.push(coin); else coins.push({ coin, amount: h.amount, usd: h.amount * price });
  }
  return finish(coins, unpriced);
}
function finish(coins: HeldCoin[], unpriced: string[] = [], total = coins.reduce((a, c) => a + c.usd, 0)): Balance {
  // A missing or odd number must never be saved as a balance.
  if (!Number.isFinite(total)) throw new ExchangeError("exchange_error", "balance was not a number");
  return { total, coins: coins.filter(c => c.amount !== 0 && Number.isFinite(c.usd)).sort((a, b) => b.usd - a.usd), unpriced };
}
/** A number the exchange must send: an empty or missing one is an error, not zero. */
const must = (v: unknown) => (v === undefined || v === null || v === "" ? NaN : Number(v));

export async function fetchBalance(r: Credentials, request: Fetch = fetch): Promise<Balance> {
  if (r.exchange === "binance") return binance(r, request);
  if (r.exchange === "bybit") return bybit(r, request);
  if (!r.passphrase) throw new ExchangeError("bad_key");
  const k = { apiKey: r.apiKey, apiSecret: r.apiSecret, passphrase: r.passphrase };
  return asExchangeError(() => (r.exchange === "okx" ? okx(k, request) : r.exchange === "kucoin" ? kucoin(k, r.market, request) : bitget(k, r.market === "futures", request)));
}

/** Coins in flexible savings show up in the spot account with "LD" in front (LDBTC). They belong to the Earn wallet. */
export const inSavings = (coin: string, prices: Prices) => coin.startsWith("LD") && coin.length > 3 && coinPrice(coin, prices) === null && coinPrice(coin.slice(2), prices) !== null;

export async function binancePrices(request: Fetch): Promise<Prices> {
  try {
    const { body } = await getJson(request, "https://api.binance.com/api/v3/ticker/price", {});
    if (!Array.isArray(body)) throw new ExchangeError("exchange_error");
    return new Map(body.map((p: any) => [String(p.symbol), Number(p.price)]));
  } catch (err) {
    // Another exchange's prices are better than no worth at all.
    return otherTickers(request).catch(() => { throw err; });
  }
}

export interface Wallet extends Balance { name: string }
/** Every Binance wallet except Spot, empty ones too, so money moved between wallets is never mistaken for a gain or a loss. */
export async function fetchBinanceWallets(r: Pick<Credentials, "apiKey" | "apiSecret">, request: Fetch = fetch): Promise<Wallet[]> {
  const query = new URLSearchParams({ quoteAsset: "USDT", needBalanceDetail: "true", recvWindow: "10000", timestamp: String(Date.now()) }).toString();
  const { body } = await getJson(request, `https://api.binance.com/sapi/v1/asset/wallet/balance?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
  if (!Array.isArray(body)) throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
  const others = body.filter((w: any) => w.walletName !== "Spot");
  const prices = others.some((w: any) => w.assetBalances?.length) ? await binancePrices(request) : new Map<string, number>();
  return others.map((w: any) => {
    const detail = addUp((w.assetBalances ?? []).map((a: any) => ({
      coin: String(a.asset), amount: Number(a.free || 0) + Number(a.locked || 0) + Number(a.freeze || 0) + Number(a.withdrawing || 0),
    })), prices);
    return { name: String(w.walletName), ...finish(detail.coins, detail.unpriced, must(w.balance)) };
  });
}

async function binance(r: Credentials, request: Fetch): Promise<Balance> {
  const futures = r.market === "futures";
  const query = new URLSearchParams({ ...(futures ? {} : { omitZeroBalances: "true" }), recvWindow: "10000", timestamp: String(Date.now()) }).toString();
  const url = futures ? "https://fapi.binance.com/fapi/v3/account" : "https://api.binance.com/api/v3/account";
  const { body } = await getJson(request, `${url}?${query}&signature=${sign(r.apiSecret, query)}`, { "X-MBX-APIKEY": r.apiKey });
  const list = futures ? body?.assets : body?.balances;
  if (!Array.isArray(list)) {
    if ([-2014, -2015, -1022, -2008].includes(body?.code)) throw new ExchangeError("bad_key");
    throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
  }
  const held = list.map((b: any) => ({
    coin: String(b.asset), amount: futures ? Number(b.walletBalance) + Number(b.unrealizedProfit || 0) : Number(b.free) + Number(b.locked),
  })).filter(h => h.amount !== 0);
  const prices: Prices = held.some(h => !DOLLARS.has(h.coin)) ? await binancePrices(request) : new Map();
  return addUp(futures ? held : held.filter(h => !inSavings(h.coin, prices)), prices);
}

async function bybit(r: Credentials, request: Fetch): Promise<Balance> {
  const query = "accountType=UNIFIED", ts = String(Date.now()), window = "10000";
  const { body } = await getJson(request, `https://api.bybit.com/v5/account/wallet-balance?${query}`, {
    "X-BAPI-API-KEY": r.apiKey, "X-BAPI-TIMESTAMP": ts, "X-BAPI-RECV-WINDOW": window,
    "X-BAPI-SIGN": sign(r.apiSecret, ts + r.apiKey + window + query),
  });
  const account = body?.result?.list?.[0];
  if (body?.retCode !== 0 || !account) {
    if ([10003, 10004, 10005, 10010, 33004].includes(body?.retCode)) throw new ExchangeError("bad_key");
    if (body?.retCode === 10006) throw new ExchangeError("rate_limited");
    throw new ExchangeError("exchange_error", String(body?.retMsg ?? ""));
  }
  return finish((account.coin ?? []).map((c: any) => ({ coin: String(c.coin), amount: Number(c.equity || 0), usd: Number(c.usdValue || 0) })), [], must(account.totalEquity));
}

type Keys = { apiKey: string; apiSecret: string; passphrase: string };

async function okx(k: Keys, request: Fetch): Promise<Balance> {
  const account = (await okxAsk(k, "/api/v5/account/balance", request))[0];
  const trading = finish((account?.details ?? []).map((c: any) => ({ coin: String(c.ccy), amount: Number(c.eq || 0), usd: Number(c.eqUsd || 0) })), [], must(account?.totalEq));
  // Deposits arrive in the Funding account, so without it they would look like a loss of money.
  let held: { coin: string; amount: number }[] = [];
  try { held = (await okxAsk(k, "/api/v5/asset/balances", request)).map((c: any) => ({ coin: String(c.ccy), amount: Number(c.bal || 0) })).filter((c: { amount: number }) => c.amount !== 0); }
  catch (err) { if (!(err instanceof MoreError) || err.code !== "exchange_error" || !err.message) throw err; }
  if (!held.length) return trading;
  const funding = addUp(held, held.some(h => !DOLLARS.has(h.coin.toUpperCase())) ? await binancePrices(request) : new Map()), coins = new Map(trading.coins.map(c => [c.coin, { ...c }]));
  for (const c of funding.coins) { const have = coins.get(c.coin); if (have) { have.amount += c.amount; have.usd += c.usd; } else coins.set(c.coin, c); }
  return finish([...coins.values()], funding.unpriced, trading.total + funding.total);
}

async function kucoin(k: Keys, market: "spot" | "futures", request: Fetch): Promise<Balance> {
  const all = new Map<string, number>();
  for (const h of await kucoinHeld(k, market, request)) all.set(h.coin, (all.get(h.coin) ?? 0) + h.amount);
  const held = [...all].map(([coin, amount]) => ({ coin, amount })).filter(h => h.amount !== 0);
  return addUp(held, held.some(h => !DOLLARS.has(h.coin.toUpperCase())) ? await kucoinPrices(request) : new Map());
}

async function bitget(k: Keys, futures: boolean, request: Fetch): Promise<Balance> {
  const path = futures ? "/api/v2/mix/account/accounts?productType=USDT-FUTURES" : "/api/v2/spot/account/assets?assetType=hold_only";
  const body = await call(request, BITGET + path, bitgetHeaders(k, path));
  bitgetCheck(body);
  if (!Array.isArray(body.data)) throw new ExchangeError("exchange_error");
  if (futures) return finish(body.data.map((a: any) => ({ coin: String(a.marginCoin).toUpperCase(), amount: must(a.accountEquity), usd: must(a.usdtEquity) })));
  const held = body.data.map((a: any) => ({ coin: String(a.coin).toUpperCase(), amount: Number(a.available || 0) + Number(a.frozen || 0) + Number(a.locked || 0) }));
  const prices: Prices = new Map();
  if (held.some((h: { coin: string; amount: number }) => h.amount !== 0 && !DOLLARS.has(h.coin))) {
    const all = await call(request, `${BITGET}/api/v2/spot/market/tickers`, {});
    bitgetCheck(all);
    for (const p of all.data ?? []) prices.set(p.symbol, Number(p.lastPr));
  }
  return addUp(held, prices);
}
