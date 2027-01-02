import { and, desc, eq, inArray, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { balanceDaysTable, db, exchangeLinksTable, type ExchangeLink } from "@workspace/db";
import { ExchangeError, fetchFills, type ApiRequest } from "./exchange-fills";
import { accountOf, fetchBalance, fetchBinanceWallets, type Balance } from "./exchange-balance";
import { LinkGone, storeTrades, type StoreResult } from "./trade-store";
import { unlock, canStoreKeys } from "./secret-box";
import { logger } from "./logger";
import { readOlder } from "./exchange-older";
import { closeLeft } from "./close-left";
import { noteLeverage } from "./leverage";
import { restLeft } from "./binance-pace";

/**
 * Keeps connected exchanges current: every couple of minutes, reads the trades made since the
 * last read (with some overlap, since importing the same trade twice changes nothing) and stores
 * them. Open pages then pick the new numbers up by themselves (site: components/LiveData.tsx).
 */
export const SYNC_EVERY_MS = 2 * 60_000;
/** After a refused or failed read, wait longer before trying again. */
export const RETRY_AFTER_MS = 15 * 60_000;
/** Re-read this much before the last read, for trades the exchange reported late. */
export const OVERLAP_MS = 2 * 60 * 60_000;
/**
 * New pairs and Convert swaps are looked for this often, back to the last look. With the overlap that stays under a
 * day, the most Binance answers in one question.
 */
export const LOOK_EVERY_MS = 21 * 60 * 60_000;
/**
 * shortcut: Binance's 6,000 points a minute are enough for about 30 spot customers with 20 pairs each every two minutes;
 * with more, everyone's turn comes later. Then ask the account first whether anything changed, or listen to Binance's stream.
 */
const PER_TICK = 25;
/** Balances are read less often than trades. */
export const BALANCE_EVERY_MS = 15 * 60_000;
/** Statuses that need the customer: no point trying again until they connect a new key. */
export const STOPPED = ["bad_key", "not_read_only", "reconnect"];

export const symbolsOf = (text: string) =>
  [...new Set(text.toUpperCase().split(/[\s,;]+/).map(s => s.replace(/[^A-Z0-9_]/g, "").replace(/_(?!(PERP|\d{6})$)/g, "")).filter(Boolean))].slice(0, 80);

/** Pairs we found ourselves are kept with a star in front, so we know to look for new ones; pairs the customer typed are not. */
export const isAuto = (link: Pick<ExchangeLink, "exchange" | "market" | "symbols">) => link.exchange === "binance" && link.market === "spot" && (link.symbols === "" || link.symbols.startsWith("*"));
/** The first 80 of these are read every two minutes; the others when new pairs are looked for. */
export const autoSymbols = (...pairs: string[]) => "*" + [...new Set(pairs)].slice(0, 80).join(",");
/** The pairs of these fills, the one traded last first. */
export const newestPairs = (fills: { symbol: string }[]) => fills.map(f => f.symbol).reverse();
const utcDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * OKX, Bitget and KuCoin keys come with a passphrase. It is locked together with the secret, on a second
 * line (secrets never hold a line break), so no new column is needed.
 */
export const packSecret = (secret: string, passphrase = "") => (passphrase ? `${secret}\n${passphrase}` : secret);
export function unpackSecret(packed: string | null): { secret: string | null; passphrase: string } {
  if (!packed) return { secret: null, passphrase: "" };
  const i = packed.indexOf("\n");
  return i < 0 ? { secret: packed, passphrase: "" } : { secret: packed.slice(0, i), passphrase: packed.slice(i + 1) };
}

/** Where the next read starts: null (everything the exchange keeps) the first time. */
export function nextSince(link: Pick<ExchangeLink, "syncedUntil">): Date | null {
  return link.syncedUntil ? new Date(link.syncedUntil.getTime() - OVERLAP_MS) : null;
}

/** Whether a link is due for a read at `now`. */
export function isDue(link: Pick<ExchangeLink, "status" | "lastTryAt">, now: number): boolean {
  if (STOPPED.includes(link.status)) return false;
  if (!link.lastTryAt) return true;
  const wait = link.status === "ok" || link.status === "waiting" ? SYNC_EVERY_MS : RETRY_AFTER_MS;
  return now - link.lastTryAt.getTime() >= wait - 5_000;
}

/**
 * Saves what the account is worth now, one row a day (the last reading of the day stays). A balance
 * that can't be read never stops the trades: some keys may read trades but not the account.
 */
const balanceTried = new Map<number, number>();
export async function saveBalance(link: Pick<ExchangeLink, "id" | "userId" | "exchange" | "market">, keys: { apiKey: string; apiSecret: string; passphrase: string }): Promise<void> {
  const now = Date.now();
  if (now - (balanceTried.get(link.id) ?? 0) < BALANCE_EVERY_MS) return;
  balanceTried.set(link.id, now);
  try {
    const account = accountOf(link.exchange, link.market);
    const mine = and(eq(balanceDaysTable.userId, link.userId), eq(balanceDaysTable.exchange, link.exchange), eq(balanceDaysTable.account, account));
    const [last] = await db.select({ readAt: balanceDaysTable.readAt }).from(balanceDaysTable).where(mine).orderBy(desc(balanceDaysTable.readAt)).limit(1);
    if (last && now - last.readAt.getTime() < BALANCE_EVERY_MS) return;
    const save = async (name: string, b: Balance) => {
      if (!(await db.select({ id: exchangeLinksTable.id }).from(exchangeLinksTable).where(eq(exchangeLinksTable.id, link.id))).length) return;
      const readAt = new Date();
      const values = { userId: link.userId, exchange: link.exchange, account: name, day: utcDay(readAt), total: b.total, coins: b.coins.slice(0, 100), unpriced: b.unpriced.slice(0, 100), readAt };
      await db.insert(balanceDaysTable).values(values).onConflictDoUpdate({
        target: [balanceDaysTable.userId, balanceDaysTable.exchange, balanceDaysTable.account, balanceDaysTable.day], set: values,
      });
    };
    await save(account, await fetchBalance({ exchange: link.exchange as ApiRequest["exchange"], market: link.market as ApiRequest["market"], ...keys }));
    if (link.exchange !== "binance" || link.market !== "spot") return;
    // The other wallets come with the spot connection. A connected futures account is read in more detail by itself.
    const [futures] = await db.select({ id: exchangeLinksTable.id }).from(exchangeLinksTable).where(and(
      eq(exchangeLinksTable.userId, link.userId), eq(exchangeLinksTable.exchange, "binance"), eq(exchangeLinksTable.market, "futures"))).limit(1);
    for (const w of await fetchBinanceWallets(keys)) {
      const isFutures = /^USD.*-M Futures$/i.test(w.name);
      if (!isFutures) await save(w.name, w); else if (!futures) await save("futures", w);
    }
  } catch (err) {
    logger.warn({ link: link.id, code: err instanceof ExchangeError ? err.code : "failed" }, "Balance could not be read");
  }
}

export interface SyncOutcome { status: string; stored: StoreResult | null }

/** Reads one connected exchange and stores what is new. Never throws for exchange problems. */
export async function syncLink(link: ExchangeLink, now = new Date()): Promise<SyncOutcome> {
  await db.update(exchangeLinksTable).set({ lastTryAt: now }).where(eq(exchangeLinksTable.id, link.id));
  const apiKey = unlock(link.apiKey);
  const { secret: apiSecret, passphrase } = unpackSecret(unlock(link.apiSecret));
  if (!apiKey || !apiSecret) {
    await db.update(exchangeLinksTable).set({ status: "reconnect" }).where(eq(exchangeLinksTable.id, link.id));
    return { status: "reconnect", stored: null };
  }
  try {
    // Pairs found by ourselves: the first time look everywhere, then about once a day for newly traded ones.
    const auto = isAuto(link), first = auto && link.symbols === "", known = symbolsOf(link.symbols);
    const look = auto && (first || !link.lookedAt || now.getTime() - link.lookedAt.getTime() >= LOOK_EVERY_MS);
    // Before the time of a look was kept, there was one at the start of each day.
    const lookedAt = link.lookedAt ?? (link.syncedUntil && new Date(utcDay(link.syncedUntil)));
    const since = first && !link.history?.off ? null : nextSince(look ? { syncedUntil: lookedAt } : link);
    const found = await fetchFills({
      exchange: link.exchange as ApiRequest["exchange"], market: link.market as ApiRequest["market"],
      apiKey, apiSecret, passphrase, since, until: now, symbols: look ? [] : known, known, converts: look,
    });
    if (auto) await db.update(exchangeLinksTable).set({ symbols: autoSymbols(...newestPairs(found.fills), ...known) }).where(eq(exchangeLinksTable.id, link.id));
    const stored = await storeTrades(link.userId, { fills: found.fills, trades: [], flows: found.flows }, true, link);
    await db.update(exchangeLinksTable).set({
      status: "ok", syncedUntil: now, ...(look ? { lookedAt: now } : {}), lastOkAt: new Date(), lastAdded: stored.imported + stored.updated,
    }).where(eq(exchangeLinksTable.id, link.id));
    await saveBalance(link, { apiKey, apiSecret, passphrase });
    // Neither may stop the trades.
    try {
      if ((link.exchange === "binance" || link.exchange === "bybit") && link.market === "futures") await noteLeverage(link.userId, link.exchange, { apiKey, apiSecret }, now.getTime());
      if (link.market === "spot") await closeLeft(link.userId, link.exchange);
    } catch (err) { logger.warn({ link: link.id, err: err instanceof ExchangeError ? err.code + " " + err.message : err }, "Leverage or coins that left: will try again"); }
    return { status: "ok", stored };
  } catch (err) {
    const status = err instanceof ExchangeError ? err.code : "exchange_error";
    if (!(err instanceof ExchangeError) && !(err instanceof LinkGone)) logger.error({ err, link: link.id }, "Exchange update failed");
    await db.update(exchangeLinksTable).set({ status }).where(eq(exchangeLinksTable.id, link.id));
    return { status, stored: null };
  }
}

/** Reads every connection that is due. Each one is claimed first, so two servers never read the same one. */
export async function runDueSyncs(now = new Date()): Promise<{ checked: number; added: number }> {
  const since = new Date(now.getTime() - SYNC_EVERY_MS + 5_000);
  const retry = new Date(now.getTime() - RETRY_AFTER_MS + 5_000);
  const due = await db.select().from(exchangeLinksTable).where(and(
    notInArray(exchangeLinksTable.status, STOPPED),
    ne(exchangeLinksTable.exchange, "metatrader"), // it sends by itself (routes/metatrader.ts)
    // While Binance wants a rest, its customers wait and the others go on.
    restLeft("https://api.binance.com/api") ? ne(exchangeLinksTable.exchange, "binance") : undefined,
    or(
      isNull(exchangeLinksTable.lastTryAt),
      and(inArray(exchangeLinksTable.status, ["ok", "waiting"]), lt(exchangeLinksTable.lastTryAt, since)),
      lt(exchangeLinksTable.lastTryAt, retry),
    ),
  )).orderBy(sql`${exchangeLinksTable.lastTryAt} asc nulls first`).limit(PER_TICK);

  let checked = 0, added = 0;
  for (const link of due) {
    const [claimed] = await db.update(exchangeLinksTable).set({ lastTryAt: now }).where(and(
      eq(exchangeLinksTable.id, link.id),
      link.lastTryAt ? eq(exchangeLinksTable.lastTryAt, link.lastTryAt) : isNull(exchangeLinksTable.lastTryAt),
    )).returning({ id: exchangeLinksTable.id });
    if (!claimed) continue;
    const r = await syncLink(link, now);
    checked++;
    added += r.stored ? r.stored.imported + r.stored.updated : 0;
  }
  return { checked, added };
}

let timer: NodeJS.Timeout | null = null;
let running = false;

/** Checks connected exchanges every minute while this server is awake. */
export function startSyncTimer() {
  if (timer || !canStoreKeys()) return;
  const tick = async () => {
    if (running) return; // a slow exchange must not stack reads on top of each other
    running = true;
    try { await runDueSyncs(); } catch (err) { logger.error({ err }, "Exchange update round failed"); } finally { running = false; }
  };
  // Older trades on a timer of their own, so a long read never delays the new ones.
  let older = false;
  const tickOlder = async () => {
    if (older) return;
    older = true;
    try { await readOlder(); } catch (err) { logger.error({ err }, "Reading older trades failed"); } finally { older = false; }
  };
  setInterval(() => void tickOlder(), 60_000).unref();
  setTimeout(() => void tickOlder(), 20_000).unref();
  timer = setInterval(() => void tick(), 60_000);
  timer.unref();
  void tick();
}
