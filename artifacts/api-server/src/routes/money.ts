import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { balanceDaysTable, db, exchangeLinksTable, type MtAccount } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { currentDisplay } from "../lib/display-currency";
import { dailyRates } from "../lib/fx-rates";
import { liveBalance, type LiveAccount } from "../lib/live-balance";
import { accountKey, accountOf } from "../lib/exchange-balance";
import { STOPPED, syncLink, unpackSecret } from "../lib/exchange-sync";
import { unlock } from "../lib/secret-box";

const router: IRouter = Router();
const day = (d: Date) => d.toISOString().slice(0, 10);
/** MetaTrader tells at least once a minute how it is; after this long it is closed, or offline. */
const MT_SILENT = 150_000;

/** GET /api/tba/live: what the connected accounts are worth now. Asked every few seconds by an open page. See lib/live-balance.ts. */
router.get("/tba/live", async (_req, res): Promise<void> => {
  const userId = currentUser(res), links = await db.select().from(exchangeLinksTable).where(eq(exchangeLinksTable.userId, userId));
  res.set("Cache-Control", "no-store");
  if (!links.length) { res.json({ connected: false, live: false, currency: currentDisplay(), accounts: [], readAt: null }); return; }
  const now = Date.now(), today = day(new Date(now)), currency = currentDisplay();
  let rate: number;
  try { rate = (await dailyRates(currency, today, today))[today]; } catch { res.status(503).json({ error: "Rates for this currency can't be read right now" }); return; }
  const seen = new Set<string>(), answers: { accounts: LiveAccount[]; ok: boolean }[] = await Promise.all(links.map(async link => {
    if (link.exchange === "metatrader") {
      const all = Object.entries(link.history ?? {}).flatMap(([k, a]) => (k.startsWith("mt:") ? [{ login: k.slice(3), ...(a as MtAccount) }] : [])), heard = all.filter(a => now - Date.parse(a.at) < MT_SILENT);
      return { ok: heard.length === all.length, accounts: heard.map(a => ({ exchange: link.exchange, account: a.login, total: a.equity, coins: [{ coin: "USD", amount: a.equity, usd: a.equity }], unpriced: [], readAt: new Date(a.at) })) };
    }
    const account = `${link.exchange}:${accountOf(link.exchange, link.market)}`;
    if (seen.has(account)) return { accounts: [], ok: true }; // Bybit and OKX: spot and futures are one account
    seen.add(account);
    const { secret, passphrase } = unpackSecret(unlock(link.apiSecret)), apiKey = unlock(link.apiKey);
    if (STOPPED.includes(link.status) || !apiKey || !secret) return { accounts: [], ok: false };
    const r = await liveBalance(link, { apiKey, apiSecret: secret, passphrase }, links.some(l => l.exchange === "binance" && l.market === "futures"));
    // Other coins than before: read the new trade now instead of at the next round.
    if (r.changed && link.market === "spot" && (!link.lastTryAt || now - link.lastTryAt.getTime() > 20_000)) void syncLink(link);
    return r;
  }));
  // Accounts that did not answer show their last saved reading, with its own time.
  const accounts = new Map(answers.flatMap(a => a.accounts).map(a => [accountKey(a), { ...a, live: true }]));
  const linked = new Set(links.map(l => l.exchange));
  if (answers.some(a => !a.ok) || !accounts.size) for (const b of await db.selectDistinctOn([balanceDaysTable.exchange, balanceDaysTable.account]).from(balanceDaysTable).where(eq(balanceDaysTable.userId, userId)).orderBy(balanceDaysTable.exchange, balanceDaysTable.account, desc(balanceDaysTable.day))) {
    if (linked.has(b.exchange) && !accounts.has(accountKey(b))) accounts.set(accountKey(b), { ...b, live: false });
  }
  const list = [...accounts].map(([id, a]) => ({ id, exchange: a.exchange, account: a.account, total: a.total * rate, coins: a.coins.map(c => ({ ...c, usd: c.usd * rate })), unpriced: a.unpriced, readAt: a.readAt, live: a.live }));
  res.json({ connected: true, live: list.length > 0 && list.every(a => a.live), currency, accounts: list, readAt: list.length ? new Date(Math.min(...list.map(a => +a.readAt))) : null });
});

export default router;
