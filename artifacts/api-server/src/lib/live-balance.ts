import type { ExchangeLink } from "@workspace/db";
import type { ApiRequest } from "./exchange-fills.ts";
import { accountOf, binancePrices, coinPrice, fetchBalance, fetchBinanceWallets, type Balance } from "./exchange-balance.ts";

/**
 * What the accounts are worth this moment, for a page that is open. Nothing is asked of an exchange when
 * nobody is looking. Coins held are read again every few seconds to a minute, whatever the exchange's limits
 * allow for many customers at once; in between, Binance's coins follow the live prices, which one question
 * gives for everybody.
 */
type Keys = { apiKey: string; apiSecret: string; passphrase: string };
type LiveLink = Pick<ExchangeLink, "id" | "exchange" | "market">;
export interface LiveAccount extends Balance { exchange: string; account: string; readAt: Date }
interface Kept { at: number; walletsAt: number; triedAt: number; seen: number; failed: boolean; held: string; parts: Map<string, LiveAccount>; busy: Promise<boolean> | null }

const every = (l: LiveLink) => (l.exchange === "binance" ? (l.market === "futures" ? 10_000 : 30_000) : 15_000);
const WALLETS_EVERY = 60_000, RETRY = 45_000, FORGET = 10 * 60_000, PRICES_EVERY = 5_000;
const kept = new Map<number, Kept>();
let prices: { at: number; map: Promise<Map<string, number>> } | null = null;

function livePrices(request: typeof fetch, now: number) {
  if (!prices || now - prices.at > PRICES_EVERY) {
    const map = binancePrices(request);
    prices = { at: now, map };
    map.catch(() => { prices = null; });
  }
  return prices.map;
}

/** The same coins at the prices of now. */
export function reprice(b: LiveAccount, map: Map<string, number>, now: number): LiveAccount {
  let total = b.total;
  const coins = b.coins.map(c => { const p = coinPrice(c.coin, map); if (p === null) return c; total += c.amount * p - c.usd; return { ...c, usd: c.amount * p }; });
  return { ...b, coins: coins.sort((x, y) => y.usd - x.usd), total, readAt: new Date(now) };
}

/** `changed`: the coins held are not what they were, so there is probably a new trade to read. */
export async function liveBalance(link: LiveLink, keys: Keys, hasFutures: boolean, request: typeof fetch = fetch, now = Date.now()): Promise<{ accounts: LiveAccount[]; ok: boolean; changed: boolean }> {
  for (const [id, k] of kept) if (now - k.seen > FORGET) kept.delete(id);
  const k: Kept = kept.get(link.id) ?? { at: 0, walletsAt: 0, triedAt: 0, seen: now, failed: false, held: "", parts: new Map(), busy: null };
  kept.set(link.id, k);
  k.seen = now;
  let changed = false;
  if (now - k.at >= every(link) && (!k.failed || now - k.triedAt >= RETRY)) {
    // Two open pages share one question.
    k.busy ??= (async () => {
      k.triedAt = now;
      try {
        const b = await fetchBalance({ exchange: link.exchange as ApiRequest["exchange"], market: link.market as ApiRequest["market"], ...keys }, request), account = accountOf(link.exchange, link.market);
        const held = b.coins.map(c => `${c.coin}:${c.amount}`).sort().join(), different = k.held !== "" && held !== k.held;
        k.parts.set(account, { ...b, exchange: link.exchange, account, readAt: new Date(now) });
        k.held = held || "nothing"; k.at = now; k.failed = false;
        if (link.exchange === "binance" && link.market === "spot" && now - k.walletsAt >= WALLETS_EVERY) {
          k.walletsAt = now;
          for (const w of await fetchBinanceWallets(keys, request)) {
            const futures = /^USD.*-M Futures$/i.test(w.name);
            if (futures && hasFutures) k.parts.delete("futures"); else k.parts.set(futures ? "futures" : w.name, { total: w.total, coins: w.coins, unpriced: w.unpriced, exchange: "binance", account: futures ? "futures" : w.name, readAt: new Date(now) });
          }
        }
        return different;
      } catch { k.failed = true; return false; } finally { k.busy = null; }
    })();
    changed = await k.busy;
  }
  let accounts = [...k.parts.values()];
  if (link.exchange === "binance" && link.market === "spot" && accounts.length && !k.failed) {
    try { const map = await livePrices(request, now); accounts = accounts.map(a => reprice(a, map, now)); } catch { /* the last prices stay */ }
  }
  return { accounts, ok: !k.failed, changed };
}
