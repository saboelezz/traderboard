import { and, eq } from "drizzle-orm";
import { db, exchangeLinksTable, type ExchangeLink, type LinkHistory } from "@workspace/db";
import { ExchangeError, asExchangeError, forcedAsFlows, priceFills, type RawFill } from "./exchange-fills";
import { MoreError } from "./exchange-okx-bitget";
import { unpack } from "./binance-history";
import { askOkxFile, okxContracts, okxFile, okxFunding, okxMoves, okxName, okxQuarters, readBills, type Funding, type Move } from "./okx";
import { KUCOIN_OPENED, WEEK, kucoinFunding, kucoinFutures, kucoinMoves, kucoinSpot } from "./kucoin";
import { flowsOf } from "./exchange-flows";
import { storeTrades } from "./trade-store";
import { symbolsOf, unpackSecret } from "./exchange-sync";
import { unlock } from "./secret-box";
import { logger } from "./logger";

/**
 * What a new OKX or KuCoin connection still has to fetch after the first quick read, a bit every minute:
 * - OKX: a file per quarter, back to February 2021. OKX makes them on request, some a day;
 * - KuCoin: a week at a time, back to when it opened in 2017;
 * - both: funding, deposits and withdrawals, first the whole past and then every hour.
 */
const DAY = 86_400_000, HOUR = 3_600_000;
/** How long one connection may take each minute, so that the others get their turn. */
const TURN = 20_000;
const MONEY_EVERY = HOUR, KUCOIN_MONEY_STEP = 360 * DAY;
type Keys = { apiKey: string; apiSecret: string; passphrase: string };
type Save = (more?: Partial<ExchangeLink>) => Promise<unknown>;
const newestOf = (link: Pick<ExchangeLink, "createdAt">) => link.createdAt.getTime() - 89 * DAY;
const startOf = (h: LinkHistory) => (h.from ? Date.parse(h.from) : 0);

export function otherOlderLeft(link: Pick<ExchangeLink, "exchange" | "market" | "history" | "createdAt">): { percent: number | null; files?: { read: number; total: number } } | null {
  const h = link.history ?? {};
  if (h.off) return null;
  if (link.exchange === "okx") {
    if (h.okx?.with || h.okx?.doneAt) return null;
    const total = okxQuarters(link.createdAt.getTime(), startOf(h)).length;
    return { percent: null, files: { read: (h.okx?.files ?? []).filter(f => f.state !== "asked").length, total } };
  }
  if (link.exchange === "kucoin" && link.market === "spot" && !h.kucoin?.doneAt) {
    const newest = link.createdAt.getTime(), oldest = Math.max(KUCOIN_OPENED, startOf(h)), until = h.kucoin?.until ? Date.parse(h.kucoin.until) : newest;
    return { percent: Math.min(99, Math.max(0, Math.floor(((newest - until) / Math.max(1, newest - oldest)) * 100))) };
  }
  return null;
}

async function store(link: ExchangeLink, rows: RawFill[], market: "spot" | "futures", more: Parameters<typeof storeTrades>[1]["flows"] = []) {
  const typed = symbolsOf(link.symbols), plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(SWAP|PERP)$/, "");
  const wanted = typed.length ? rows.filter(r => typed.some(s => plain(s) === plain(r.symbol))) : rows;
  const { fills, issues } = await priceFills({ exchange: link.exchange as "okx" | "kucoin", market }, { rows: wanted, checked: [], limitedDays: null }, fetch);
  const stored = await storeTrades(link.userId, { fills, trades: [], flows: more }, true, link);
  return { added: stored.imported + stored.updated, left: issues.map(i => i.value) };
}

const saveMoney = async (link: ExchangeLink, moves: Move[], funding: Funding[]) => {
  const flows = await flowsOf(link.exchange as "okx" | "kucoin", moves, funding);
  if (!flows.length) return;
  await storeTrades(link.userId, { fills: [], trades: [], flows }, true, link);
  logger.info({ link: link.id, moves: moves.length, funding: funding.length }, "Money moves read");
};

// ── OKX ──────────────────────────────────────────────────────────────────────

async function okx(link: ExchangeLink, h: LinkHistory, k: Keys, save: Save, others: ExchangeLink[]) {
  const o = (h.okx ??= { files: [] }), now = Date.now();
  // One file holds spot and futures, so of two connections with the same key only the first asks for it.
  if (!o.markets && !o.with) {
    const first = others.find(l => l.id < link.id && l.keyEnd === link.keyEnd && l.history?.okx?.markets?.includes(link.market));
    if (first) o.with = first.id;
    else o.markets = [link.market, ...others.filter(l => l.id > link.id && l.keyEnd === link.keyEnd && !l.history?.okx).map(l => l.market)];
    await save();
  }
  if (!o.moneyUntil || now - Date.parse(o.moneyUntil) > MONEY_EVERY) {
    const since = o.moneyUntil ? Date.parse(o.moneyUntil) - 4 * DAY : h.off ? link.createdAt.getTime() : startOf(h);
    if (link.market === "futures") await saveMoney(link, [], (await okxFunding(k, Math.max(since, now - 89 * DAY), now)).map(f => ({ ...f, symbol: okxName(f.symbol) })));
    if (link.market === "spot" || !others.some(l => l.market === "spot")) await saveMoney(link, await okxMoves(k, since), []);
    o.moneyUntil = new Date(now).toISOString();
    await save();
  }
  if (h.off || o.with || o.doneAt || (o.pausedUntil && Date.parse(o.pausedUntil) > now)) return;

  const newest = newestOf(link), oldest = startOf(h), contracts = await okxContracts(k), at = new Date(now).toISOString();
  for (const q of okxQuarters(link.createdAt.getTime(), oldest)) {
    if (Date.now() - now > TURN) return;
    let f = o.files.find(x => x.quarter === q);
    if (f && f.state !== "asked") continue;
    if (f?.lookedAt && now - Date.parse(f.lookedAt) < 5 * 60_000) continue;
    const got = await okxFile(k, q);
    if (got === null) {
      // Never asked for, or OKX failed to make it. A file can take three hours.
      if (f && now - Date.parse(f.at) < 4 * HOUR) { f.lookedAt = at; await save(); continue; }
      if (f && f.tries >= 3) { f.state = "refused"; logger.warn({ link: link.id, quarter: q }, "OKX did not make a history file"); await save(); continue; }
      try { await askOkxFile(k, q); }
      catch (err) {
        if (!(err instanceof MoreError) || err.code === "bad_key") throw err;
        logger.info({ link: link.id, quarter: q, code: err.code, message: err.message }, "OKX takes no more file requests for now");
        o.pausedUntil = new Date(now + HOUR / 2).toISOString();
        await save();
        return;
      }
      if (f) { f.at = at; f.tries++; delete f.lookedAt; } else o.files.push({ quarter: q, state: "asked", at, tries: 1 });
      await save(); // at once: asking twice would use up the day's requests
      continue;
    }
    if (!f) o.files.push(f = { quarter: q, state: "asked", at, tries: 0 });
    if (got === "wait") { f.lookedAt = at; await save(); continue; }
    const answer = await fetch(got.url, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (!answer?.ok) { f.lookedAt = at; await save(); continue; }
    const read = readBills(unpack(Buffer.from(await answer.arrayBuffer())), contracts, oldest, newest);
    if (read.headers) logger.warn({ link: link.id, quarter: q, headers: read.headers.slice(0, 40) }, "OKX history file has other columns than expected");
    let added = 0;
    const left: unknown[] = [...read.unknown];
    for (const market of o.markets ?? [link.market]) {
      const forced = market === "futures" ? forcedAsFlows("okx", read.forced) : [];
      const funding = market === "futures" ? await flowsOf("okx", [], read.funding.map(x => ({ ...x, symbol: okxName(x.symbol) }))) : [];
      const r = await store(link, market === "futures" ? read.futures : read.spot, market === "futures" ? "futures" : "spot", [...forced, ...funding]);
      added += r.added; left.push(...r.left);
    }
    f.state = "done"; f.trades = read.spot.length + read.futures.length;
    logger.info({ link: link.id, quarter: q, entries: read.total, bad: read.bad, spot: read.spot.length, futures: read.futures.length, funding: read.funding.length, trades: added, guessed: read.guessed, left }, "Older OKX trades read");
    await save(added ? { lastAdded: added } : {});
  }
  const quarters = okxQuarters(link.createdAt.getTime(), oldest);
  if (quarters.every(q => o.files.some(f => f.quarter === q && f.state !== "asked"))) { o.doneAt = at; await save(); }
}

// ── KuCoin ───────────────────────────────────────────────────────────────────

async function kucoin(link: ExchangeLink, h: LinkHistory, k: Keys, save: Save) {
  const c = (h.kucoin ??= { symbols: [] }), now = Date.now(), end = now + TURN;
  const until = c.moneyUntil ? Date.parse(c.moneyUntil) : 0;
  if (!until || now - until > MONEY_EVERY) {
    const start = until ? until - 4 * DAY : h.off ? link.createdAt.getTime() : Math.max(startOf(h), Date.UTC(2019, 1, 1));
    if (link.market === "futures") {
      // Funding is listed by contract, so first which contracts were traded.
      const traded = await kucoinFutures(k, until ? start : now - 89 * DAY, now);
      c.symbols = [...new Set([...c.symbols, ...traded.symbols])];
      await saveMoney(link, [], await kucoinFunding(k, c.symbols, start, now));
      c.moneyUntil = new Date(now).toISOString();
    } else {
      const to = Math.min(start + KUCOIN_MONEY_STEP, now);
      await saveMoney(link, await kucoinMoves(k, start, to), []);
      c.moneyUntil = new Date(to).toISOString();
    }
    await save();
  }
  if (h.off || c.doneAt || link.market !== "spot") return;
  const oldest = Math.max(KUCOIN_OPENED, startOf(h));
  while (Date.now() < end) {
    // The first read covered the last week, up to the moment of connecting.
    const to = c.until ? Date.parse(c.until) : link.createdAt.getTime() - WEEK + HOUR;
    if (to <= oldest) { c.doneAt = new Date().toISOString(); await save(); logger.info({ link: link.id, trades: c.trades ?? 0, pairs: c.symbols.length }, "Older KuCoin trades: all read"); return; }
    const from = Math.max(oldest, to - WEEK);
    const got = await kucoinSpot(k, from, to, c.symbols.slice(0, 15));
    const r = got.rows.length ? await store(link, got.rows, "spot") : { added: 0, left: [] };
    c.symbols = [...new Set([...c.symbols, ...got.symbols])].slice(0, 200);
    c.trades = (c.trades ?? 0) + got.rows.length;
    c.until = new Date(from).toISOString();
    if (got.rows.length || got.refused.length || got.bad) logger.info({ link: link.id, from: new Date(from), fills: got.rows.length, rebuilt: got.rebuilt, bad: got.bad, trades: r.added, left: r.left, refused: got.refused }, "Older KuCoin trades read");
    await save(r.added ? { lastAdded: r.added } : {});
  }
}

/** One turn for one connection. Throws an ExchangeError when the exchange refuses. */
export async function otherStep(link: ExchangeLink): Promise<void> {
  const h: LinkHistory = structuredClone(link.history ?? {}), { secret, passphrase } = unpackSecret(unlock(link.apiSecret));
  const k = { apiKey: unlock(link.apiKey) ?? "", apiSecret: secret ?? "", passphrase };
  if (!k.apiKey || !k.apiSecret) return;
  const save: Save = (more = {}) => db.update(exchangeLinksTable).set({ history: h, ...more }).where(eq(exchangeLinksTable.id, link.id));
  if (link.exchange === "kucoin") { await asExchangeError(() => kucoin(link, h, k, save)); return; }
  const others = (await db.select().from(exchangeLinksTable).where(and(eq(exchangeLinksTable.userId, link.userId), eq(exchangeLinksTable.exchange, "okx")))).filter(l => l.id !== link.id);
  await asExchangeError(() => okx(link, h, k, save, others));
}
export { ExchangeError };
