import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, exchangeLinksTable, type ExchangeLink, type MtAccount } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { requestClock, requestRange } from "../lib/user-time";
import { ExchangeError, checkKeyAccess, fetchFills } from "../lib/exchange-fills";
import type { Note, RowIssue } from "../lib/trade-file";
import { storeTrades, type StoreResult } from "../lib/trade-store";
import { canStoreKeys, lock } from "../lib/secret-box";
import { autoSymbols, isAuto, newestPairs, packSecret, saveBalance, symbolsOf, syncLink } from "../lib/exchange-sync";
import { olderLeft } from "../lib/exchange-older";
import { serverAddress } from "../lib/server-address";
import { respond } from "./import";

const router: IRouter = Router();

/** What the site sees of a connection: never the key itself. */
const view = (l: ExchangeLink) => ({
  id: l.id, exchange: l.exchange, market: l.market, keyEnd: l.keyEnd, symbols: l.symbols, status: l.status,
  lastOkAt: l.lastOkAt, lastTryAt: l.lastTryAt, lastAdded: l.lastAdded, createdAt: l.createdAt,
  /** Set while older trades are still being collected. */
  older: olderLeft(l),
  /** The MetaTrader accounts that send with this code, and when each last did. */
  accounts: Object.entries(l.history ?? {}).flatMap(([k, a]) => (k.startsWith("mt:") ? [{ login: k.slice(3), at: (a as MtAccount).at }] : [])),
});

/** GET /api/exchange-links: the customer's connected exchanges, and whether this server can keep keys. */
router.get("/exchange-links", async (_req, res): Promise<void> => {
  const links = await db.select().from(exchangeLinksTable)
    .where(eq(exchangeLinksTable.userId, currentUser(res))).orderBy(asc(exchangeLinksTable.createdAt));
  res.set("Cache-Control", "no-store");
  res.json({ available: canStoreKeys(), links: links.map(view), address: await serverAddress() });
});

const LinkBody = z.object({
  exchange: z.enum(["binance", "bybit", "okx", "bitget", "kucoin"]),
  /** "all": spot and futures with the same key, as far as the key allows. */
  instrumentType: z.enum(["all", "spot", "futures"]),
  apiKey: z.string().min(8).max(200),
  apiSecret: z.string().min(8).max(200),
  passphrase: z.string().max(200).default(""),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  symbols: z.string().max(500).default(""),
});

/**
 * POST /api/exchange-links: checks that the key can only read, imports the trades so far,
 * then keeps the key (locked) so new trades keep arriving. Connecting the same exchange and
 * market again replaces the old key.
 */
router.post("/exchange-links", async (req, res): Promise<void> => {
  if (!canStoreKeys()) { res.status(503).json({ code: "sync_off" }); return; }
  const parsed = LinkBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ code: "failed" }); return; }
  const b = parsed.data;
  const apiKey = b.apiKey.trim(), apiSecret = b.apiSecret.trim(), passphrase = b.passphrase.trim();
  if (["okx", "bitget", "kucoin"].includes(b.exchange) && !passphrase) { res.status(400).json({ code: "needs_passphrase" }); return; }
  const range = requestRange(req, requestClock(req), { from: b.startDate });
  if (!range) { res.status(400).json({ code: "failed" }); return; }
  const userId = currentUser(res);
  const started = new Date();
  try {
    const access = await checkKeyAccess(b.exchange, apiKey, apiSecret, fetch, passphrase);
    if (!access.readOnly) { res.status(400).json({ code: "not_read_only", problems: access.problems }); return; }
    if (b.exchange === "binance" && b.instrumentType === "futures" && !access.canFutures) {
      res.status(400).json({ code: "needs_futures" });
      return;
    }
    // One connection for each market, all with the same key. With "all", a market the key can't read is left out.
    const total = { trades: [], imported: 0, updated: 0, duplicates: 0, unmatched: [] } as StoreResult;
    const issues: RowIssue[] = [], notes: Note[] = [], checked: string[] = [], read: string[] = [];
    let leftOut: string | null = null, refused: ExchangeError | null = null;
    for (const market of b.instrumentType === "all" ? (["spot", "futures"] as const) : [b.instrumentType]) {
      if (b.exchange === "binance" && market === "futures" && !access.canFutures) { leftOut = "futures_off"; continue; }
      const typed = symbolsOf(b.symbols), auto = isAuto({ exchange: b.exchange, market, symbols: typed.join(",") });
      try {
        const found = await fetchFills({
          exchange: b.exchange, market, apiKey, apiSecret, passphrase, since: range.start, until: started, symbols: typed, converts: auto,
        });
        const stored = await storeTrades(userId, { fills: found.fills, trades: [], flows: found.flows }, true);
        total.trades.push(...stored.trades); total.unmatched.push(...stored.unmatched);
        total.imported += stored.imported; total.updated += stored.updated; total.duplicates += stored.duplicates;
        // Older trades of these follow by themselves (lib/exchange-older.ts).
        const follows = b.exchange === "okx" || (b.exchange === "kucoin" && market === "spot") || (b.exchange === "binance" && !range.start);
        issues.push(...found.issues); notes.push(...found.notes.filter(n => !(n.code === "history_limit" && follows))); checked.push(...found.checked); read.push(market);
        const values = {
          userId, exchange: b.exchange, market, apiKey: lock(apiKey), apiSecret: lock(packSecret(apiSecret, passphrase)),
          keyEnd: apiKey.slice(-4), symbols: auto ? autoSymbols(...newestPairs(found.fills)) : typed.join(","), syncedUntil: started, lookedAt: started,
          lastTryAt: started, lastOkAt: new Date(), status: "ok", lastAdded: stored.imported + stored.updated,
          // OKX and KuCoin start again from the day of connecting; reading twice adds nothing twice. Binance's few files a month are kept.
          ...(b.exchange === "okx" || b.exchange === "kucoin" ? { history: range.start ? { from: range.start.toISOString() } : null, createdAt: started } : range.start ? { history: { off: true } } : {}),
        };
        await db.insert(exchangeLinksTable).values(values).onConflictDoUpdate({
          target: [exchangeLinksTable.userId, exchangeLinksTable.exchange, exchangeLinksTable.market],
          set: values,
        });
      } catch (err) {
        if (!(err instanceof ExchangeError) || b.instrumentType !== "all") throw err;
        refused = err;
        leftOut = market === "futures" ? "futures_refused" : "spot_refused";
      }
    }
    if (!read.length && refused) throw refused;
    let older = false;
    for (const link of await db.select().from(exchangeLinksTable).where(and(eq(exchangeLinksTable.userId, userId), eq(exchangeLinksTable.exchange, b.exchange)))) {
      older ||= !!olderLeft(link);
      if (read.includes(link.market)) await saveBalance(link, { apiKey, apiSecret, passphrase });
    }
    res.json({ ...respond(total, issues, notes, 0), checked, linked: true, read, leftOut, older });
  } catch (err) {
    if (!(err instanceof ExchangeError)) throw err;
    res.status(502).json({ error: "The exchange refused the request", code: err.code });
  }
});

/** POST /api/exchange-links/:id/sync: read this connection now instead of waiting for the timer. */
router.post("/exchange-links/:id/sync", async (req, res): Promise<void> => {
  const [link] = await db.select().from(exchangeLinksTable).where(and(
    eq(exchangeLinksTable.id, Number(req.params.id)), eq(exchangeLinksTable.userId, currentUser(res)),
  ));
  if (!link) { res.status(404).json({ code: "failed" }); return; }
  if (link.exchange === "metatrader" || (link.lastTryAt && Date.now() - link.lastTryAt.getTime() < 20_000)) {
    res.json({ link: view(link), added: 0 }); // read moments ago: nothing new to find yet; and MetaTrader sends by itself
    return;
  }
  const r = await syncLink(link);
  const [after] = await db.select().from(exchangeLinksTable).where(eq(exchangeLinksTable.id, link.id));
  res.json({ link: view(after ?? link), added: r.stored ? r.stored.imported + r.stored.updated : 0 });
});

/** DELETE /api/exchange-links/:id: forgets the key. Trades already imported stay. */
router.delete("/exchange-links/:id", async (req, res): Promise<void> => {
  await db.delete(exchangeLinksTable).where(and(
    eq(exchangeLinksTable.id, Number(req.params.id)), eq(exchangeLinksTable.userId, currentUser(res)),
  ));
  res.status(204).end();
});

export default router;
