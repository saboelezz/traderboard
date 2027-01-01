import { randomBytes, timingSafeEqual } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { balanceDaysTable, db, exchangeLinksTable, type MtAccount } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { counter, visitorAddress } from "../lib/guards";
import { FeedBody, readFeed } from "../lib/metatrader-feed";
import { inDollars, perDollar } from "../lib/metatrader-report";
import { canStoreKeys, lock, unlock } from "../lib/secret-box";
import { LinkGone, storeTrades } from "../lib/trade-store";
import type { Flow } from "../lib/trade-flows";

/**
 * MetaTrader brokers have no keys that can only read, so the customer's own MetaTrader sends its trades here: an add-on
 * (trader-behavior/public/metatrader/TraderBoard.mq5) with a personal code. The code can only add to that customer's account; it opens
 * nothing. One code serves all of their MetaTrader accounts.
 */
const mine = (userId: string) => and(eq(exchangeLinksTable.userId, userId), eq(exchangeLinksTable.exchange, "metatrader"));
const day = (d: Date) => d.toISOString().slice(0, 10);

const router: IRouter = Router();

/** POST /api/metatrader/code: the customer's code, made the first time. With {"renew": true} a new one, and the old one stops working. */
router.post("/metatrader/code", async (req, res): Promise<void> => {
  if (!canStoreKeys()) { res.status(503).json({ code: "sync_off" }); return; }
  const userId = currentUser(res), secret = () => randomBytes(16).toString("hex");
  const made = secret();
  // Asking twice at once must not make two.
  await db.insert(exchangeLinksTable).values({ userId, exchange: "metatrader", market: "futures", apiKey: lock(made), apiSecret: "", keyEnd: made.slice(-4) }).onConflictDoNothing();
  let [link] = await db.select().from(exchangeLinksTable).where(mine(userId));
  let known = link && unlock(link.apiKey);
  if (link && (!known || req.body?.renew === true)) {
    known = secret();
    [link] = await db.update(exchangeLinksTable).set({ apiKey: lock(known), keyEnd: known.slice(-4) }).where(eq(exchangeLinksTable.id, link.id)).returning();
  }
  if (!link || !known) { res.status(500).json({ code: "failed" }); return; }
  res.json({ code: `TB-${link.id}-${known}` });
});

export default router;

/** The connection a code belongs to. */
async function linkOf(code: string) {
  const [, id, secret] = /^TB-(\d{1,9})-([0-9a-f]{32})$/.exec(code.trim()) ?? [];
  if (!id || !secret) return null;
  const [link] = await db.select().from(exchangeLinksTable).where(and(eq(exchangeLinksTable.id, Number(id)), eq(exchangeLinksTable.exchange, "metatrader")));
  const right = link && unlock(link.apiKey);
  return right && timingSafeEqual(Buffer.from(right), Buffer.from(secret)) ? link : null;
}

/** With open trades the add-on tells every few seconds how they are doing, otherwise once a minute that it is still there. */
const NEXT_OPEN = 10, NEXT_IDLE = 60, BALANCE_EVERY_MS = 15 * 60_000;
const perAddress = counter(300, 60_000), perCode = counter(240, 60_000);

/** POST /api/metatrader/feed: from the add-on, without a sign-in. The code says whose it is. */
export const metatraderFeed: IRouter = Router();
metatraderFeed.post("/metatrader/feed", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const wait = perAddress(visitorAddress(req));
  if (wait) { res.set("Retry-After", String(wait)).status(429).json({ code: "too_many" }); return; }
  const link = await linkOf(String(req.headers["x-traderboard-code"] ?? ""));
  if (!link) { res.status(401).json({ code: "unknown_code" }); return; }
  if (perCode(String(link.id))) { res.status(429).json({ code: "too_many" }); return; }
  const parsed = FeedBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ code: "unreadable" }); return; }
  const f = parsed.data, now = new Date(), found = readFeed(f, now.getTime()), currency = f.currency.toUpperCase();

  let rate: ((day: string) => number) | null;
  try {
    rate = await perDollar(currency, [day(now), ...found.flows.map(m => day(m.at))]);
    if (rate) await inDollars(found.trades, currency);
  } catch { res.status(503).json({ code: "rates" }); return; } // the add-on sends the same again
  if (!rate) {
    await db.update(exchangeLinksTable).set({ status: "mt_currency", lastTryAt: now }).where(eq(exchangeLinksTable.id, link.id));
    res.status(422).json({ code: "currency" });
    return;
  }
  const each = rate, units = each(day(now)), flows: Flow[] = found.flows.map(m => ({ ...m, coin: currency === "USC" ? "USD" : currency, amount: currency === "USC" ? m.amount / 100 : m.amount, usd: m.amount / each(day(m.at)) }));
  let added = 0;
  if (found.trades.length || flows.length) try {
    const stored = await storeTrades(link.userId, { fills: [], trades: found.trades, flows }, true, link);
    added = stored.imported + stored.updated;
  } catch (err) {
    if (!(err instanceof LinkGone)) throw err;
    res.status(401).json({ code: "unknown_code" });
    return;
  }

  const name = `mt:${f.login}` as const, before = link.history?.[name];
  const account: MtAccount = {
    at: now.toISOString(), until: Math.max(f.until, before?.until ?? 0), mt: f.mt, balance: (f.balance + f.credit) / units, equity: f.equity / units,
    open: f.open ? Object.fromEntries(Object.entries(found.open).map(([key, [price, result]]) => [key, [price, result / units]])) : before?.open ?? {},
  };
  // Only this account's part is written: another MetaTrader may be sending its own at the same moment.
  await db.update(exchangeLinksTable).set({
    status: "ok", lastTryAt: now, lastOkAt: now, ...(added ? { lastAdded: added } : {}), ...(added || flows.length ? { syncedUntil: now } : {}),
    history: sql`coalesce(${exchangeLinksTable.history}, '{}'::jsonb) || ${JSON.stringify({ [name]: account })}::jsonb`,
  }).where(eq(exchangeLinksTable.id, link.id));

  // Not in the middle of a long history, when the balance is not explained yet.
  if (account.until) {
    const values = {
      userId: link.userId, exchange: "metatrader", account: f.login, day: day(now), total: account.equity, unpriced: [], readAt: now,
      // What open trades stand at is the difference to the total (api-python/traderboard/balance.py).
      coins: account.balance ? [{ coin: "USD", amount: account.balance, usd: account.balance }] : [],
    };
    await db.insert(balanceDaysTable).values(values).onConflictDoUpdate({
      target: [balanceDaysTable.userId, balanceDaysTable.exchange, balanceDaysTable.account, balanceDaysTable.day], set: values,
      ...(added || flows.length ? {} : { setWhere: sql`${balanceDaysTable.readAt} < ${new Date(now.getTime() - BALANCE_EVERY_MS)}` }),
    });
  }
  res.json({ ok: true, since: account.until, next: f.open?.length ? NEXT_OPEN : NEXT_IDLE });
});
