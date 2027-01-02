import type { accountFlowsTable, tradesTable } from "@workspace/db";
import { hash, type Exchange, type Fill } from "./round-trips.ts";

/**
 * A coin bought on spot can leave the account without a sale: into a futures wallet and lost there, to somebody, or sold in
 * another pair. No exchange calls that a close, so its trade stayed open for ever. When the records say where the coins
 * went, the trade ends there, at the price of that hour. When they don't, the customer is asked (close-left.ts).
 * It is kept as a "fill" named "left:…", so the trade stays closed however often it is built again, and a later purchase
 * of the same coin starts a new one.
 */
export interface Open { key: string; coin: string; size: number; openedAt: number }
export interface Reading { account: string; readAt: number; total: number; coins: { coin: string; amount: number }[]; unpriced: string[] }
/** Coins that went out and did not come back. "wallet": withdrawn to an address, which can be the customer's own. */
export interface Way { at: number; amount: number; /** Dollars for one coin. */ price: number | null; to: "futures" | "sent" | "wallet" | "sold" }

/** Less than this part of what was bought is what a sale leaves behind. */
const CRUMB = 0.01;
/** So much of a trade's coins must be found on their way out. The rest went in fees. */
const ENOUGH = 0.9;

/** The open trades whose coins are in none of the wallets. The same rule as kept_parts in api-python/traderboard/positions.py. */
export function goneOf(open: Open[], readings: Reading[]): Open[] {
  if (!readings.some(r => r.account !== "futures")) return []; // a key for futures only never saw the coins
  const first = Math.min(...readings.map(r => r.readAt)), have = new Map<string, number>(), unsure = new Set<string>();
  let blind = false; // a wallet holds money, but not all of its coins are named
  for (const r of readings) {
    for (const c of r.coins) for (const name of new Set([c.coin.toUpperCase(), c.coin.toUpperCase().replace(/^LD(?=.{2,})/, "")])) have.set(name, (have.get(name) ?? 0) + c.amount);
    r.unpriced.forEach(c => unsure.add(c.toUpperCase()));
    blind ||= r.coins.length >= 100 || (r.account !== "futures" && r.total >= 1 && !r.coins.length);
  }
  // What was bought first is taken to have left first.
  return [...open].sort((a, b) => b.openedAt - a.openedAt).filter(t => {
    if (t.openedAt >= first || unsure.has(t.coin) || (blind && !have.has(t.coin))) return false;
    const here = Math.max(0, Math.min(have.get(t.coin) ?? 0, t.size));
    have.set(t.coin, (have.get(t.coin) ?? 0) - here);
    return here < t.size * CRUMB;
  });
}

type FlowRow = Pick<typeof accountFlowsTable.$inferSelect, "wallet" | "kind" | "via" | "at" | "amount" | "usd">;
/** One coin's ways out, oldest first. What came back takes away what went out last. */
export function waysOut(flows: FlowRow[], sales: { fill: Fill; quantity: number }[] = []): Way[] {
  const out: Way[] = [];
  for (const f of [...flows].sort((a, b) => +a.at - +b.at)) {
    const futures = f.wallet !== "account";
    if (futures ? f.kind !== "transfer" || /^(COIN_SWAP|CROSS)/.test(f.via) : f.kind !== "withdrawal" && f.kind !== "deposit") continue;
    const gone = futures ? f.amount : -f.amount;
    if (gone > 0) { out.push({ at: +f.at, amount: gone, price: f.usd ? Math.abs(f.usd / f.amount) : null, to: futures ? "futures" : f.via === "crypto" ? "wallet" : "sent" }); continue; }
    let back = -gone;
    for (let i = out.length - 1; i >= 0 && back > 0; i--) if ((out[i].to === "futures") === futures) { const n = Math.min(back, out[i].amount); out[i].amount -= n; back -= n; }
  }
  for (const s of sales) out.push({ at: +s.fill.executedAt, amount: s.quantity, price: s.fill.price, to: "sold" });
  return out.filter(w => w.amount > 0).sort((a, b) => a.at - b.at);
}

/** Takes `size` coins off the oldest ways between two moments, and says which. */
function take(ways: Way[], size: number, from: number, until = Infinity): Way[] {
  const taken: Way[] = [];
  for (const w of ways) {
    const amount = w.at >= from && w.at <= until ? Math.min(size, w.amount) : 0;
    if (!(amount > 0)) continue;
    w.amount -= amount; size -= amount;
    taken.push({ ...w, amount });
  }
  return taken;
}

export interface Leaving { key: string; at: number; price: number; to: string }
/** When, at what price and where to each of these left, for those the records tell about. `closed`: what was found before. */
export function leavingOf(gone: Open[], ways: Way[], closed: { at: number; quantity: number }[] = []): Leaving[] {
  const left = ways.map(w => ({ ...w }));
  for (const c of closed) if (left.some(w => w.at === c.at)) take(left, c.quantity, 0, c.at);
  return [...gone].sort((a, b) => a.openedAt - b.openedAt).flatMap(t => {
    const taken = take(left, t.size, t.openedAt), sum = (of: (w: Way) => number) => taken.reduce((a, w) => a + of(w), 0), found = sum(w => w.amount);
    const share = (to: string) => sum(w => (w.to === to ? w.amount : 0));
    if (found < t.size * ENOUGH || share("wallet") > found / 2 || taken.some(w => w.price === null)) return [];
    const to = (["futures", "sold", "sent"] as const).reduce((a, b) => (share(b) > share(a) ? b : a));
    return [{ key: t.key, at: taken.at(-1)!.at, price: sum(w => w.amount * w.price!) / found, to }];
  });
}

export const leftFill = (t: Pick<typeof tradesTable.$inferSelect, "sourceKey" | "exchange" | "symbol" | "asset" | "positionSize">, l: { at: number; price: number; to: string }): Fill => ({
  key: `left:${l.to}:${hash(t.sourceKey, l.at, l.price)}`, exchange: t.exchange as Exchange, market: "spot", symbol: t.symbol, asset: t.asset, positionSide: "",
  executedAt: new Date(l.at), side: "sell", quantity: t.positionSize, price: l.price, fee: 0, feeInCoin: 0, pnl: null, closes: true, leverage: null,
});
