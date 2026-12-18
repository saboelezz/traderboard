import { Router, type IRouter } from "express";
import { z } from "zod";
import { currentUser } from "../middlewares/requireUser";
import { isZone, requestClock, requestRange } from "../lib/user-time";
import { FIELDS, readTradeFile, type Note, type RowIssue } from "../lib/trade-file";
import { isSettled, netPnl } from "../lib/trade-result";
import { storeTrades, type StoreResult } from "../lib/trade-store";
import { ExchangeError, fetchFills } from "../lib/exchange-fills";

const router: IRouter = Router();

const FileBody = z.object({
  csvData: z.string().min(1),
  exchange: z.enum(["binance", "bybit", "okx", "manual"]),
  instrumentType: z.enum(["spot", "futures", "options"]),
  /** Work out the result without saving anything. */
  dryRun: z.boolean().default(false),
  timeZone: z.string().refine(isZone).optional(),
  dateOrder: z.enum(["dmy", "mdy"]).optional(),
  columns: z.record(z.enum(FIELDS), z.string()).optional(),
});

const ApiBody = z.object({
  exchange: z.enum(["binance", "bybit"]),
  instrumentType: z.enum(["spot", "futures"]),
  apiKey: z.string().min(8).max(200),
  apiSecret: z.string().min(8).max(200),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  symbols: z.string().max(500).default(""),
});

function respond(stored: StoreResult, rows: RowIssue[], notes: Note[], skipped: number) {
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
  const file = readTradeFile(b.csvData, {
    exchange: b.exchange, market: b.instrumentType, userZone: requestClock(req).zone,
    zone: b.timeZone, dateOrder: b.dateOrder, columns: b.columns,
  });
  const about = {
    problem: file.problem, missing: file.missing, question: file.dateQuestion,
    headers: file.headers, mapping: file.mapping, timeZone: file.zone,
  };
  if (file.problem || file.missing.length || file.dateQuestion) {
    res.json({ imported: 0, updated: 0, duplicates: 0, skipped: 0, failed: 0, issues: [], notes: [], preview: [], totals: null, ...about });
    return;
  }
  const stored = await storeTrades(currentUser(res), file, !b.dryRun);
  res.json({ ...respond(stored, file.issues, file.notes, file.skipped), ...about });
});

// ── POST /tba/import/exchange-api ────────────────────────────────────────────
router.post("/tba/import/exchange-api", async (req, res): Promise<void> => {
  const parsed = ApiBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Check the exchange, market, key and secret." }); return; }
  const b = parsed.data;
  req.query = { from: b.startDate || undefined, to: b.endDate || undefined } as typeof req.query;
  const range = requestRange(req, requestClock(req));
  if (!range) { res.status(400).json({ error: "Dates must be YYYY-MM-DD" }); return; }
  try {
    const found = await fetchFills({
      exchange: b.exchange, market: b.instrumentType, apiKey: b.apiKey.trim(), apiSecret: b.apiSecret.trim(),
      since: range.start, until: range.end,
      symbols: [...new Set(b.symbols.toUpperCase().split(/[\s,;]+/).map(s => s.replace(/[^A-Z0-9]/g, "")).filter(Boolean))].slice(0, 20),
    });
    const stored = await storeTrades(currentUser(res), { fills: found.fills, trades: [] }, true);
    res.json({ ...respond(stored, found.issues, found.notes, 0), checked: found.checked });
  } catch (err) {
    if (!(err instanceof ExchangeError)) throw err;
    res.status(502).json({ error: "The exchange refused the request", code: err.code });
  }
});

export default router;
