import { Router, type IRouter } from "express";
import { z } from "zod";
import { currentUser } from "../middlewares/requireUser";
import { isZone, requestClock, requestRange } from "../lib/user-time";
import { detectSource, FIELDS, readTradeFile, type Note, type RowIssue } from "../lib/trade-file";
import { isSettled, netPnl } from "../lib/trade-result";
import { storeTrades, type StoreResult } from "../lib/trade-store";
import { ExchangeError, fetchFills, priceFills } from "../lib/exchange-fills";
import { isMtReport, readMtReport, type MtReport } from "../lib/metatrader-report";
import { CURRENCIES, dailyRates } from "../lib/fx-rates";

const router: IRouter = Router();
const BROKER_ZONE = "Europe/Athens";

const FileBody = z.object({
  csvData: z.string().min(1),
  exchange: z.enum(["binance", "bybit", "okx", "bitget", "kucoin", "metatrader", "manual"]),
  instrumentType: z.enum(["spot", "futures", "options"]),
  /** The customer has seen what the file looks like and wants it read as chosen anyway. */
  asChosen: z.boolean().default(false),
  /** Work out the result without saving anything. */
  dryRun: z.boolean().default(false),
  timeZone: z.string().refine(isZone).optional(),
  dateOrder: z.enum(["dmy", "mdy"]).optional(),
  columns: z.record(z.enum(FIELDS), z.string()).optional(),
});

const ApiBody = z.object({
  exchange: z.enum(["binance", "bybit", "okx", "bitget", "kucoin"]),
  passphrase: z.string().max(200).default(""),
  instrumentType: z.enum(["all", "spot", "futures"]),
  apiKey: z.string().min(8).max(200),
  apiSecret: z.string().min(8).max(200),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  symbols: z.string().max(500).default(""),
});

export function respond(stored: StoreResult, rows: RowIssue[], notes: Note[], skipped: number) {
  const issues: RowIssue[] = [...rows, ...stored.unmatched.map(u => ({ row: 0, code: "no_opening", value: u.fill.symbol }))];
  const trades = stored.trades.filter(t => t.status !== "duplicate").sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  const closed = trades.filter(isSettled);
  return {
    imported: stored.imported, updated: stored.updated, duplicates: stored.duplicates, skipped,
    failed: issues.length, issues: issues.slice(0, 20), notes,
    preview: trades.slice(-50).reverse().map(({ key: _key, ...t }) => t),
    totals: {
      trades: trades.length, closed: closed.length,
      netPnl: closed.reduce((s, t) => s + netPnl(t), 0),
      from: trades[0]?.timestamp ?? null, to: trades.at(-1)?.timestamp ?? null,
    },
  };
}

// ── POST /trades/import ──────────────────────────────────────────────────────
router.post("/trades/import", async (req, res): Promise<void> => {
  const parsed = FileBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Some import settings are missing or wrong." }); return; }
  const b = parsed.data;
  // The file's own layout decides, not a menu left on its first choice: a Bybit file read as Binance
  // would be stored under the wrong name and market. The page says when that happened.
  const looksLike = isMtReport(b.csvData) ? { exchange: "metatrader" as const, market: b.instrumentType } : detectSource(b.csvData);
  const use = looksLike && (!b.asChosen || looksLike.exchange === "metatrader") ? looksLike : { exchange: b.exchange, market: b.instrumentType };
  if (use.exchange === "metatrader") {
    // Most MetaTrader brokers keep server time at GMT+2 in winter and GMT+3 in summer.
    await importMt(b.csvData, b.timeZone ?? BROKER_ZONE, b.dryRun, currentUser(res), res);
    return;
  }
  const read = (raw: boolean) => readTradeFile(b.csvData, {
    raw,
    exchange: use.exchange, market: use.market, userZone: requestClock(req).zone,
    zone: b.timeZone, dateOrder: b.dateOrder, columns: b.columns,
  });
  let file = read(true);
  if (file.raw.length) {
    try {
      const priced = await priceFills({ exchange: use.exchange as "binance" | "okx" | "kucoin", market: "spot" }, { rows: file.raw, checked: [], limitedDays: null }, fetch);
      file.skipped += file.raw.length - priced.fills.length;
      file.fills.push(...priced.fills); file.issues.push(...priced.issues); file.notes.push(...priced.notes);
    } catch (err) {
      if (!(err instanceof ExchangeError)) throw err;
      file = read(false); // no prices now: the pairs in dollars can still be read
    }
  }
  const about = {
    problem: file.problem, missing: file.missing, question: file.dateQuestion,
    headers: file.headers, mapping: file.mapping, timeZone: file.zone, looksLike,
  };
  if (file.problem || file.missing.length || file.dateQuestion) {
    res.json({ imported: 0, updated: 0, duplicates: 0, skipped: 0, failed: 0, issues: [], notes: [], preview: [], totals: null, ...about });
    return;
  }
  const stored = await storeTrades(currentUser(res), file, !b.dryRun);
  res.json({ ...respond(stored, file.issues, file.notes, file.skipped), ...about });
});

/**
 * A MetaTrader 4/5 HTML report. Money in the account's currency becomes dollars at each day's rate;
 * a cent account (USC) is divided by 100. A currency the site has no rate for stops the import.
 */
async function importMt(text: string, zone: string, dryRun: boolean, userId: string, res: import("express").Response) {
  const about = (problem: string | null) => ({ problem, missing: [], question: null, headers: [], mapping: {}, timeZone: { value: zone, fromFile: false }, looksLike: isMtReport(text) ? { exchange: "metatrader", market: "futures" } : null });
  const empty = { imported: 0, updated: 0, duplicates: 0, skipped: 0, failed: 0, issues: [], notes: [], preview: [], totals: null };
  if (!isMtReport(text)) { res.json({ ...empty, ...about("mt_not_report") }); return; }
  const r: MtReport = readMtReport(text, zone);
  if (!r.trades.length) { res.json({ ...empty, skipped: r.skipped, issues: r.issues, ...about("mt_no_trades") }); return; }
  const cur = r.currency === "USC" ? "USD" : r.currency;
  if (!CURRENCIES.some(c => c.code === cur)) { res.json({ ...empty, ...about("mt_currency"), currency: r.currency }); return; }
  const cents = r.currency === "USC" ? 100 : 1;
  if (cur !== "USD" || cents !== 1) {
    const days = r.trades.map(t => (t.closedAt ?? t.timestamp).toISOString().slice(0, 10)).sort();
    let rates: Record<string, number>;
    try { rates = await dailyRates(cur, days[0], days.at(-1)!); }
    catch { res.json({ ...empty, ...about("mt_rates") }); return; }
    for (const t of r.trades) {
      const perDollar = (rates[(t.closedAt ?? t.timestamp).toISOString().slice(0, 10)] ?? 1) * cents;
      t.fees /= perDollar;
      t.positionSize /= perDollar; // so that size × price is in dollars too
      if (t.realizedPnl != null) t.realizedPnl /= perDollar;
    }
  }
  const stored = await storeTrades(userId, { fills: [], trades: r.trades }, !dryRun);
  res.json({ ...respond(stored, r.issues, r.notes, r.skipped), ...about(null), metatrader: { version: r.version, account: r.account, currency: r.currency } });
}

// ── POST /tba/import/exchange-api ────────────────────────────────────────────
router.post("/tba/import/exchange-api", async (req, res): Promise<void> => {
  const parsed = ApiBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Check the exchange, market, key and secret." }); return; }
  const b = parsed.data;
  const range = requestRange(req, requestClock(req), { from: b.startDate, to: b.endDate });
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  try {
    const read = (market: "spot" | "futures") => fetchFills({
      exchange: b.exchange, market, apiKey: b.apiKey.trim(), apiSecret: b.apiSecret.trim(), passphrase: b.passphrase.trim(),
      since: range.start, until: range.end,
      symbols: [...new Set(b.symbols.toUpperCase().split(/[\s,;]+/).map(s => s.replace(/[^A-Z0-9]/g, "")).filter(Boolean))].slice(0, 20),
      converts: market === "spot" && !b.symbols.trim(),
    });
    const found = await read(b.instrumentType === "futures" ? "futures" : "spot");
    let leftOut: string | null = null;
    if (b.instrumentType === "all") {
      try {
        const f = await read("futures");
        found.fills.push(...f.fills); found.issues.push(...f.issues); found.notes.push(...f.notes); found.checked.push(...f.checked);
      } catch (err) { if (!(err instanceof ExchangeError)) throw err; leftOut = "futures_refused"; }
    }
    const stored = await storeTrades(currentUser(res), { fills: found.fills, trades: [] }, true);
    res.json({ ...respond(stored, found.issues, found.notes, 0), checked: found.checked, leftOut });
  } catch (err) {
    if (!(err instanceof ExchangeError)) throw err;
    res.status(502).json({ error: "The exchange refused the request", code: err.code });
  }
});

export default router;
