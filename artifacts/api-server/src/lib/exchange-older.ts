import { eq, gte, inArray, and, ne } from "drizzle-orm";
import { db, exchangeLinksTable, ledgerTotalsTable, tradeFillsTable, type ExchangeLink, type LinkHistory } from "@workspace/db";
import { ExchangeError, convertFills, fetchFills, marginFills, priceFills } from "./exchange-fills";
import { askFile, historyFills, readHistory, takeFile, type FuturesKind } from "./binance-history";
import { OPENED, mayRetry, nextYear, paused, retry, traded, type File } from "./older-years";
import { capitalFlows, fetchCapital, fetchForced, fetchLedger, fetchMargin, forcedFlows, ledgerFlows, ledgerTotals, readLedger, type LedgerRow } from "./binance-money";
import { allPairs } from "./dollar-price";
import { storeTrades } from "./trade-store";
import { BUILD_RULES } from "./round-trips";
import { autoSymbols, isAuto, newestPairs, symbolsOf, unpackSecret } from "./exchange-sync";
import { unlock } from "./secret-box";
import { logger } from "./logger";
import { otherOlderLeft, otherStep } from "./older-okx-kucoin";

/**
 * What a new Binance connection still has to fetch after the first quick read, a bit every minute:
 * - spot: every pair Binance ever had (Binance has no list of the pairs someone traded);
 * - futures: every year before the last three months, from the files Binance makes on request. Only a few
 *   files of trades are allowed a month, so the ledger (100 a month) is read first and years without a
 *   trade are skipped. When Binance refuses, the rest follows next month;
 * - both: money that moved without a trade, first the whole past and then every few minutes.
 */
const DAY = 86_400_000;
/** 20 of Binance's 6,000 points a minute each, so half is left for everything else. */
const PAIRS_A_MINUTE = 140;
/** Two questions of 10 points each, out of 12,000 a minute that margin has to itself. */
const MARGIN_A_MINUTE = 250;
const RECHECK = 7 * DAY;
/** Swaps made with Convert, older than the two years of the first read. */
const CONVERT_FROM = Date.UTC(2019, 0, 1), CONVERT_YOUNG = 729 * DAY, CONVERT_STEP = 300 * DAY;
/** Deposits and withdrawals: this far back, this much a minute (Binance allows few of these questions). */
export const MONEY_FROM = Date.UTC(2017, 6, 14), MONEY_STEP = 260 * DAY, MONEY_EVERY = 60 * 60_000, LEDGER_EVERY = 10 * 60_000;
const KINDS: FuturesKind[] = ["usdm", "coinm"];

export function nextPairs(all: { symbol: string; trading: boolean }[], pairs: LinkHistory["pairs"], now: number): { list: string[]; again: boolean } | null {
  const again = !!pairs?.doneAt;
  if (pairs?.doneAt && now - Date.parse(pairs.doneAt) < RECHECK) return null;
  // The weekly second look is for new trades, so pairs that no longer trade are left out.
  const second = again || !!pairs?.again;
  const after = again ? "" : pairs?.after ?? "";
  return { list: all.filter(p => p.symbol > after && (!second || p.trading)).map(p => p.symbol).sort().slice(0, PAIRS_A_MINUTE), again: second };
}

const newestOf = (link: Pick<ExchangeLink, "createdAt">) => link.createdAt.getTime() - 89 * DAY;

export const olderLeft = (link: Pick<ExchangeLink, "exchange" | "market" | "symbols" | "history" | "status" | "createdAt">) => {
  const h = link.history ?? {};
  if (link.exchange !== "binance") return otherOlderLeft(link);
  if (h.off) return null;
  if (link.market === "spot") {
    const m = h.marginPairs;
    if (m && !m.doneAt && (!isAuto(link) || h.pairs?.doneAt)) return { percent: m.total ? Math.min(99, Math.floor((m.read / m.total) * 100)) : 0 };
    if (!isAuto(link) || h.pairs?.again || h.pairs?.doneAt) return null;
    return { percent: h.pairs?.total ? Math.min(99, Math.floor((h.pairs.read / h.pairs.total) * 100)) : 0 };
  }
  if (h.filesDone && h.ledgerDone) return null;
  const all = [h.files, h.ledger].flatMap(f => Object.values(f ?? {})), now = new Date();
  const waits = !all.flat().some(f => f.state === "asked") && all.some(f => paused(f, +now));
  return { percent: null, ...(waits ? { waitsUntil: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString() } : {}) };
};

type Save = (more?: Partial<ExchangeLink>) => Promise<unknown>;
type Keys = { apiKey: string; apiSecret: string };

/** Deposits, withdrawals and payments: the last 18 months first, then one older part each minute, then the latest every hour. */
async function readMoney(link: ExchangeLink, h: LinkHistory, k: Keys, save: Save) {
  const now = Date.now(), until = h.moneyUntil ? Date.parse(h.moneyUntil) : 0;
  if (until && now - until < MONEY_EVERY) return;
  // Some are finished days after they began, so look a few days back again.
  const first = !h.off && !h.moneyFirst;
  const from = first ? now - 540 * DAY : until ? until - 4 * DAY : h.off ? link.createdAt.getTime() : MONEY_FROM;
  const to = first ? now : Math.min(from + MONEY_STEP, now);
  const { rows, refused } = await fetchCapital(from, to, k);
  await storeTrades(link.userId, { fills: [], trades: [], flows: await capitalFlows(rows) }, true, link);
  if (first) h.moneyFirst = true; else h.moneyUntil = new Date(to).toISOString();
  h.moneyRefused = refused;
  if (rows.length || refused.length) logger.info({ link: link.id, moves: rows.length, named: rows.filter(r => r.info?.who).length, payments: rows.filter(r => r.via === "pay").length, refused }, "Deposits and withdrawals read");
  await save();
}

/** Keeps the exchange's own results and fees, to compare the trades with. The days given replace what was there. */
async function keepTotals(userId: string, wallet: FuturesKind, source: string, rows: LedgerRow[], from: number) {
  const totals = await ledgerTotals(rows), t = ledgerTotalsTable;
  await db.transaction(async tx => {
    await tx.delete(t).where(and(eq(t.userId, userId), eq(t.exchange, "binance"), eq(t.wallet, wallet), eq(t.source, source), gte(t.day, new Date(from).toISOString().slice(0, 10))));
    for (let i = 0; i < totals.length; i += 500) await tx.insert(t).values(totals.slice(i, i + 500).map(x => ({ ...x, userId, exchange: "binance", wallet, source })));
  });
}

/** The futures ledger and forced closes: three months at first, then every few minutes. */
async function readLedgers(link: ExchangeLink, h: LinkHistory, k: Keys, save: Save) {
  const now = Date.now(), until = h.ledgerUntil ? Date.parse(h.ledgerUntil) : 0;
  if (until && h.proofFrom && now - until < LEDGER_EVERY) return;
  const first = !until;
  // Whole days, so each day's own total can be replaced. The first time everything Binance still lists.
  const proof = h.proofFrom ? Date.parse(h.proofFrom) : Math.max(now - 89 * DAY, h.off ? link.createdAt.getTime() : newestOf(link));
  const from = h.proofFrom && until ? Math.max(proof, Math.floor((until - 2 * 3_600_000) / DAY) * DAY) : proof;
  for (const kind of KINDS) {
    try {
      const ledger = await fetchLedger(kind, from, now, k), forced = await fetchForced(kind, from, now, k);
      const flows = [...await ledgerFlows(kind, ledger), ...forcedFlows(kind, forced)];
      await storeTrades(link.userId, { fills: [], trades: [], flows }, true, link);
      await keepTotals(link.userId, kind, "live", ledger, from);
      if (first && flows.length) logger.info({ link: link.id, kind, flows: flows.length, forced: forced.length }, "Futures ledger read");
    } catch (err) {
      // An account that never opened COIN-M has no ledger there.
      if (!(err instanceof ExchangeError) || kind === "usdm" || err.code === "rate_limited") throw err;
    }
  }
  h.ledgerUntil = new Date(now).toISOString();
  h.proofFrom = new Date(proof).toISOString();
  await save();
  return first;
}

/** Convert swaps older than the first read reached, one part a minute. */
async function readConverts(link: ExchangeLink, h: LinkHistory, k: Keys, save: Save) {
  const end = link.createdAt.getTime() - CONVERT_YOUNG, from = h.convertUntil ? Date.parse(h.convertUntil) : CONVERT_FROM;
  if (h.off || from >= end) return;
  const to = Math.min(from + CONVERT_STEP, end);
  try {
    const { rows } = await convertFills({ exchange: "binance", market: "spot", ...k, since: null, until: null, symbols: [] }, fetch, from, to);
    if (rows.length) {
      const { fills } = await priceFills({ exchange: "binance", market: "spot" }, { rows, checked: [], limitedDays: null }, fetch);
      const stored = await storeTrades(link.userId, { fills, trades: [] }, true, link);
      logger.info({ link: link.id, swaps: rows.length, trades: stored.imported }, "Older Convert swaps read");
    }
  } catch (err) {
    // No message means it did not get through: the same part again later.
    if (!(err instanceof ExchangeError) || err.code === "rate_limited" || !err.message) throw err;
    logger.warn({ link: link.id, message: err.message }, "Older Convert swaps refused");
  }
  h.convertUntil = new Date(to).toISOString();
  await save();
}

/** Margin trades: every pair once, then those with trades again each hour. */
async function readMargin(link: ExchangeLink, h: LinkHistory, k: Keys, save: Save) {
  if (h.off || !(h.margin?.cross || h.margin?.isolated)) return;
  const m = (h.marginPairs ??= { after: "", read: 0, total: 0, found: [] }), now = Date.now();
  if (m.doneAt && m.checkedAt && now - Date.parse(m.checkedAt) < MONEY_EVERY) return;
  // Once a month everything again: a pair may have become new to this customer.
  if (m.doneAt && now - Date.parse(m.doneAt) > 30 * DAY) { m.after = ""; m.read = 0; delete m.doneAt; }
  const all = isAuto(link) ? [...(await allPairs()).keys()].sort() : symbolsOf(link.symbols);
  const list = m.doneAt ? m.found : all.filter(s => s > m.after).slice(0, MARGIN_A_MINUTE);
  if (list.length) {
    const got = await marginFills(k, list);
    const stored = await storeTrades(link.userId, { fills: got.fills, trades: [] }, true, link);
    m.found = [...new Set([...m.found, ...got.found])].sort();
    if (got.fills.length || got.refused) logger.info({ link: link.id, fills: got.fills.length, trades: stored.imported, pairs: got.found.length, refused: got.refused }, "Margin trades read");
  }
  m.checkedAt = new Date(now).toISOString();
  if (!m.doneAt) {
    m.total = all.length; m.read += list.length; m.after = list.at(-1) ?? m.after;
    if (m.read >= m.total || !list.length) m.doneAt = m.checkedAt;
  }
  await save();
}

async function step(link: ExchangeLink): Promise<boolean> {
  const h: LinkHistory = structuredClone(link.history ?? {});
  const k = { apiKey: unlock(link.apiKey) ?? "", apiSecret: unpackSecret(unlock(link.apiSecret)).secret ?? "" };
  if (!k.apiKey || !k.apiSecret) return false;
  const save = (more: Partial<ExchangeLink> = {}) => db.update(exchangeLinksTable).set({ history: h, ...more }).where(eq(exchangeLinksTable.id, link.id));
  if (!h.whole && !h.off) {
    h.whole = true; h.filesDone = h.ledgerDone = false;
    delete h.moneyUntil;
    await save();
  }
  if ((h.built ?? 0) < BUILD_RULES) {
    const again = await db.selectDistinct({ exchange: tradeFillsTable.exchange, market: tradeFillsTable.market, symbol: tradeFillsTable.symbol }).from(tradeFillsTable)
      .where(and(eq(tradeFillsTable.userId, link.userId), eq(tradeFillsTable.exchange, link.exchange), link.market === "futures" ? eq(tradeFillsTable.market, "futures") : ne(tradeFillsTable.market, "futures")));
    for (const a of again) await storeTrades(link.userId, { fills: [], trades: [], again: [a] }, true, link);
    h.built = BUILD_RULES;
    await save();
  }
  if (link.market === "spot" && !h.details) { h.details = true; if (!h.off) delete h.moneyUntil; await save(); }
  if (link.market === "spot") {
    try {
      await readConverts(link, h, k, save);
      if (!h.margin) {
        const margin = await fetchMargin(k);
        logger.info({ link: link.id, margin }, "Margin accounts looked for");
        if (margin) { h.margin = margin; await save(); }
      }
      await readMargin(link, h, k, save);
    } catch (err) { logger.warn({ link: link.id, err: err instanceof ExchangeError ? err.code + " " + err.message : err }, "Older swaps: will try again"); }
  }
  // The first ledger read asks a lot of Binance, so the files wait for the next minute.
  try { if (await (link.market === "spot" ? readMoney : readLedgers)(link, h, k, save)) return true; }
  catch (err) { logger.warn({ link: link.id, err: err instanceof ExchangeError ? err.code + " " + err.message : err }, "Money moves: will try again"); }
  if (h.off) return false;

  if (link.market === "spot") {
    if (!isAuto(link)) return false;
    const all = [...await allPairs()].map(([symbol, p]) => ({ symbol, trading: p.trading }));
    const next = nextPairs(all, h.pairs, Date.now());
    if (!next) return false;
    const total = next.again ? all.filter(p => p.trading).length : all.length;
    const before = h.pairs?.doneAt ? 0 : h.pairs?.read ?? 0;
    if (!next.list.length) { h.pairs = { after: "", read: total, total, again: next.again, doneAt: new Date().toISOString() }; await save(); return true; }
    const found = await fetchFills({ exchange: "binance", market: "spot", ...k, since: null, until: new Date(), symbols: next.list });
    const stored = await storeTrades(link.userId, { fills: found.fills, trades: [] }, true, link);
    h.pairs = { after: next.list.at(-1)!, read: before + next.list.length, total, again: next.again };
    // The first quick read may have changed the list meanwhile, so take it fresh.
    const [now] = await db.select({ symbols: exchangeLinksTable.symbols }).from(exchangeLinksTable).where(eq(exchangeLinksTable.id, link.id));
    await save({ symbols: autoSymbols(...symbolsOf(now?.symbols ?? link.symbols), ...newestPairs(found.fills)), ...(stored.imported + stored.updated ? { lastAdded: stored.imported + stored.updated } : {}) });
    return true;
  }

  if (!h.recent) {
    // Connections made before COIN-M was read; for the others this finds nothing new.
    const found = await fetchFills({ exchange: "binance", market: "futures", ...k, since: null, until: new Date(), symbols: symbolsOf(link.symbols) });
    const stored = await storeTrades(link.userId, { fills: found.fills, trades: [] }, true, link);
    logger.info({ link: link.id, trades: stored.imported, pairs: found.checked.length }, "Recent futures trades read again");
    h.recent = true;
    await save(stored.imported ? { lastAdded: stored.imported } : {});
  }
  // Ledger files read before their totals were kept are opened once more. That uses none of the month's files.
  for (const f of Object.values(h.ledger ?? {}).flat()) if (f.state === "done" && f.id && !f.proof) { f.state = "asked"; h.ledgerDone = false; }
  for (const f of Object.values(h.files ?? {}).flat()) if (f.state === "done" && f.id && f.trades && !f.proof) { f.state = "asked"; h.filesDone = false; }
  if (h.filesDone && h.ledgerDone) return false;
  let worked = false;
  const asking = new Set<FuturesKind>(), now = Date.now(), newest = newestOf(link);
  const refuse = (f: File) => { f.state = "refused"; f.at = new Date(now).toISOString(); f.tries = (f.tries ?? 0) + 1; };
  /** Asks for the next year, or again for one that was refused in an earlier month. */
  const ask = async (kind: FuturesKind, files: File[], of: "trade" | "income") => {
    const file: File | null = retry(files, now) ?? (y => y && { ...y, state: "asked" as const })(nextYear(files, newest, OPENED[kind]));
    if (!file) return;
    const id = await askFile(kind, file.from, file.to, k, fetch, of, (code, message) => logger.warn({ link: link.id, kind, of, code, message, from: new Date(file.from), to: new Date(file.to) }, "Binance refused a history file"));
    if (id) { file.id = id; file.state = "asked"; } else refuse(file);
    if (!files.includes(file)) files.push(file);
    await save(); // at once: asking twice would use up the month's files
  };
  h.files ??= {};
  for (const kind of KINDS) {
    const files = (h.files[kind] ??= []);
    const open = files.find(f => f.state === "asked");
    try {
      if (open) {
        const got = await takeFile(kind, open.id!, k);
        worked = true;
        if (got === "wait") continue;
        // Its trades are here already, and another file would use up the month's few.
        if (got === "gone" && open.trades !== undefined) { open.state = "done"; delete open.id; await save(); continue; }
        if (got === "gone") { refuse(open); continue; }
        const read = readHistory(got.text, kind);
        if (read.headers) logger.warn({ link: link.id, kind, headers: read.headers.slice(0, 30) }, "Binance history file has other columns than expected");
        const inside = read.rows.filter(r => r.time >= open.from && r.time <= open.to);
        const typed = symbolsOf(link.symbols);
        const { fills } = await historyFills(typed.length ? inside.filter(r => typed.includes(r.symbol)) : inside);
        const stored = await storeTrades(link.userId, { fills, trades: [], correct: open.trades !== undefined }, true, link);
        open.state = "done"; open.trades = inside.length; open.proof = true;
        logger.info({ link: link.id, kind, rows: read.rows.length, bad: read.bad, trades: stored.imported }, "Older futures trades read");
        await save(stored.imported ? { lastAdded: stored.imported } : {});
      } else {
        if (paused(files, now)) continue;
        if (!retry(files, now)) {
          // The newest year at once; before that only years with a trade in them.
          let year = nextYear(files, newest, OPENED[kind]);
          while (year && files.length && traded(h.ledger?.[kind], files.length) === false) { files.push({ ...year, state: "done", trades: 0 }); year = nextYear(files, newest, OPENED[kind]); }
          if (!year || (files.length && traded(h.ledger?.[kind], files.length) === "unread")) continue;
        }
        worked = true;
        asking.add(kind);
        await ask(kind, files, "trade");
      }
    } catch (err) {
      if (!(err instanceof ExchangeError)) throw err;
      worked = true;
      logger.warn({ link: link.id, kind, code: err.code }, "Older futures trades: will try again");
      // An account that never opened COIN-M can't ask for its file.
      if (err.code === "bad_key" && kind === "coinm" && h.files.usdm?.some(f => f.state !== "refused")) files.push({ from: 0, to: 0, state: "refused" });
    }
  }
  const done = (all: NonNullable<LinkHistory["files"]>) => KINDS.every(kind => all[kind] && !all[kind]!.some(f => f.state === "asked" || mayRetry(f)) && !nextYear(all[kind]!, newest, OPENED[kind]));
  if (done(h.files)) h.filesDone = true;

  h.ledger ??= {};
  for (const kind of KINDS) {
    if (asking.has(kind)) continue; // Binance takes two such requests a minute at most
    const files = (h.ledger[kind] ??= []), open = files.find(f => f.state === "asked");
    try {
      if (open) {
        const got = await takeFile(kind, open.id!, k, fetch, "income");
        if (got === "wait") continue;
        if (got === "gone" && open.trades !== undefined) {
          // Everything but the totals is here already: order the file again, and do without if that is refused.
          const id = await askFile(kind, open.from, open.to, k, fetch, "income");
          if (id) open.id = id; else { open.state = "done"; delete open.id; }
          await save();
          continue;
        }
        if (got === "gone") { refuse(open); continue; }
        const read = readLedger(got.text);
        if (read.headers) logger.warn({ link: link.id, kind, headers: read.headers.slice(0, 30) }, "Binance ledger file has other columns than expected");
        const inside = read.rows.filter(r => r.time >= open.from && r.time <= open.to), flows = await ledgerFlows(kind, inside);
        await keepTotals(link.userId, kind, String(open.from), inside, open.from);
        open.proof = true;
        await storeTrades(link.userId, { fills: [], trades: [], flows }, true, link);
        open.state = "done"; open.trades = read.rows.filter(r => /COMMISSION|FEE$|REALI[SZ]ED/i.test(r.type) && !/FUNDING/i.test(r.type)).length;
        const types: Record<string, number> = {};
        for (const r of read.rows) types[r.type] = (types[r.type] ?? 0) + 1;
        logger.info({ link: link.id, kind, bad: read.bad, flows: flows.length, types }, "Older futures ledger read");
        await save();
      } else {
        if (!paused(files, now)) await ask(kind, files, "income");
      }
    } catch (err) {
      if (!(err instanceof ExchangeError)) throw err;
      logger.warn({ link: link.id, kind, code: err.code }, "Older futures ledger: will try again");
      if (err.code === "bad_key" && kind === "coinm" && h.ledger.usdm?.some(f => f.state !== "refused")) files.push({ from: 0, to: 0, state: "refused" });
    }
  }
  if (done(h.ledger)) h.ledgerDone = true;
  await save();
  return worked;
}

/** Called every minute: one spot connection's next pairs, and each futures connection's next file. */
export async function readOlder(): Promise<void> {
  const links = await db.select().from(exchangeLinksTable).where(and(inArray(exchangeLinksTable.exchange, ["binance", "okx", "kucoin"]), inArray(exchangeLinksTable.status, ["ok"])));
  let spotDone = false;
  // OKX and KuCoin have limits of their own, for each customer, so they don't wait for Binance.
  const others = links.filter(l => l.exchange !== "binance").map(async link => {
    try { await otherStep(link); }
    catch (err) { logger.warn({ link: link.id, exchange: link.exchange, err: err instanceof ExchangeError ? `${err.code} ${err.message}` : err }, "Older trades: will try again"); }
  });
  for (const link of links) {
    if (link.exchange !== "binance") continue;
    if (link.market === "spot" && spotDone) continue;
    try {
      const worked = await step(link);
      if (link.market === "spot" && worked) spotDone = true;
    } catch (err) {
      if (link.market === "spot") spotDone = true;
      logger.warn({ link: link.id, err: err instanceof ExchangeError ? err.code : err }, "Older trades: will try again");
    }
  }
  await Promise.all(others);
}
