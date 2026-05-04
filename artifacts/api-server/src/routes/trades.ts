import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { eq, and, gte, lte, desc } from "drizzle-orm";
import {
  GetTradesQueryParams,
  GetTradesResponse,
  CreateTradeBody,
  DeleteTradeParams,
  ImportTradesBody,
  ImportTradesResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/trades", async (req, res): Promise<void> => {
  const parsed = GetTradesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { exchange, instrumentType, asset, dateFrom, dateTo, page = 1, limit = 50 } = parsed.data;

  const conditions = [];
  if (exchange) conditions.push(eq(tradesTable.exchange, exchange));
  if (instrumentType) conditions.push(eq(tradesTable.instrumentType, instrumentType));
  if (asset) conditions.push(eq(tradesTable.asset, asset.toUpperCase()));
  if (dateFrom) conditions.push(gte(tradesTable.timestamp, new Date(dateFrom)));
  if (dateTo) conditions.push(lte(tradesTable.timestamp, new Date(dateTo)));

  const offset = (page - 1) * limit;

  const [trades, countResult] = await Promise.all([
    db
      .select()
      .from(tradesTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(tradesTable.timestamp))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: tradesTable.id })
      .from(tradesTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined),
  ]);

  const result = GetTradesResponse.parse({
    trades: trades.map((t) => ({
      ...t,
      timestamp: t.timestamp.toISOString(),
    })),
    total: countResult.length,
    page,
    limit,
  });

  res.json(result);
});

router.post("/trades", async (req, res): Promise<void> => {
  const parsed = CreateTradeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const [trade] = await db
    .insert(tradesTable)
    .values({
      timestamp: new Date(data.timestamp),
      exchange: data.exchange,
      instrumentType: data.instrumentType,
      asset: data.asset.toUpperCase(),
      symbol: data.symbol.toUpperCase(),
      direction: data.direction,
      positionSize: data.positionSize,
      entryPrice: data.entryPrice,
      exitPrice: data.exitPrice ?? null,
      fees: data.fees,
      fundingRate: data.fundingRate ?? null,
      realizedPnl: data.realizedPnl ?? null,
      remarks: data.remarks ?? null,
      leverage: data.leverage ?? 1,
      marginUsed: data.marginUsed ?? null,
      isOpen: data.exitPrice == null,
      expiry: data.expiry ?? null,
      strikePrice: data.strikePrice ?? null,
      optionType: data.optionType ?? null,
    })
    .returning();

  res.status(201).json({
    ...trade,
    timestamp: trade.timestamp.toISOString(),
  });
});

router.delete("/trades/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const parsed = DeleteTradeParams.safeParse({ id: raw });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [deleted] = await db
    .delete(tradesTable)
    .where(eq(tradesTable.id, parsed.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/trades/import", async (req, res): Promise<void> => {
  const parsed = ImportTradesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { csvData, exchange, instrumentType } = parsed.data;
  const lines = csvData.trim().split("\n");
  if (lines.length < 2) {
    res.json(ImportTradesResponse.parse({ imported: 0, failed: 0, errors: ["CSV has no data rows"] }));
    return;
  }

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  let imported = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    try {
      const values = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => { row[h] = values[idx] ?? ""; });

      const timestamp = row["timestamp"] || row["date"] || row["time"] || new Date().toISOString();
      const asset = (row["asset"] || row["coin"] || row["symbol"] || "").toUpperCase().replace(/USDT?$/, "").replace(/USD$/, "");
      const symbol = (row["symbol"] || row["pair"] || `${asset}USDT`).toUpperCase();
      const direction = (row["direction"] || row["side"] || row["type"] || "buy").toLowerCase();
      const positionSize = parseFloat(row["quantity"] || row["amount"] || row["position_size"] || "0");
      const entryPrice = parseFloat(row["entry_price"] || row["price"] || row["open_price"] || "0");
      const exitPrice = row["exit_price"] || row["close_price"] ? parseFloat(row["exit_price"] || row["close_price"]) : null;
      const fees = parseFloat(row["fees"] || row["fee"] || row["commission"] || "0");
      const realizedPnl = row["realized_pnl"] || row["pnl"] ? parseFloat(row["realized_pnl"] || row["pnl"]) : null;
      const remarks = row["remarks"] || row["notes"] || null;
      const leverage = row["leverage"] ? parseFloat(row["leverage"]) : 1;
      const marginUsed = row["margin_used"] || row["margin"] ? parseFloat(row["margin_used"] || row["margin"]) : null;

      if (!asset || isNaN(positionSize) || isNaN(entryPrice)) {
        errors.push(`Row ${i}: Missing required fields (asset, quantity, entry_price)`);
        failed++;
        continue;
      }

      await db.insert(tradesTable).values({
        timestamp: new Date(timestamp),
        exchange,
        instrumentType,
        asset,
        symbol,
        direction,
        positionSize,
        entryPrice,
        exitPrice,
        fees,
        realizedPnl,
        remarks,
        leverage: isNaN(leverage) ? 1 : leverage,
        marginUsed: marginUsed != null && !isNaN(marginUsed) ? marginUsed : null,
        isOpen: exitPrice == null,
      });

      imported++;
    } catch (err) {
      errors.push(`Row ${i}: ${err instanceof Error ? err.message : "Parse error"}`);
      failed++;
    }
  }

  res.json(ImportTradesResponse.parse({ imported, failed, errors }));
});

export default router;
