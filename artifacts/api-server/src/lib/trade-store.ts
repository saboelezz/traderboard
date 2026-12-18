import { db, tradesTable, tradeFillsTable } from "@workspace/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { buildRoundTrips, groupOf, type Fill, type TradeDraft } from "./round-trips";
import { openKey } from "./trade-file";

export interface StoredTrade extends TradeDraft { status: "new" | "update" | "duplicate" }

export interface StoreResult {
  trades: StoredTrade[];
  imported: number;
  updated: number;
  /** Rows of the source that were already in the account. */
  duplicates: number;
  /** Sells or closes whose opening is neither in this source nor in the account. */
  unmatched: { fill: Fill; quantity: number }[];
}

const CHUNK = 500;
function* chunks<T>(items: T[]): Generator<T[]> {
  for (let i = 0; i < items.length; i += CHUNK) yield items.slice(i, i + CHUNK);
}

/**
 * Adds fills and trades to a customer's account. Importing the same thing twice changes nothing.
 * With `save: false` it only works out what would happen.
 */
export async function storeTrades(userId: string, source: { fills: Fill[]; trades: TradeDraft[] }, save: boolean): Promise<StoreResult> {
  return db.transaction(async tx => {
    // Two imports at once for one customer would not see each other's rows.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"import:" + userId}))`);

    const result: StoreResult = { trades: [], imported: 0, updated: 0, duplicates: 0, unmatched: [] };
    const write: TradeDraft[] = [];
    const removeKeys: string[] = [];
    const renames: { from: string; to: string }[] = [];

    const add = (t: TradeDraft, status: StoredTrade["status"]) => {
      result.trades.push({ ...t, status });
      if (status === "new") result.imported++;
      if (status === "update") result.updated++;
      if (status !== "duplicate") write.push(t);
    };

    // ── fills: add the new ones, then rebuild the trades of each affected symbol ──
    if (source.fills.length) {
      const groups = [...new Set(source.fills.map(groupOf))];
      const sample = new Map(source.fills.map(f => [groupOf(f), f]));
      const stored = (await tx.select().from(tradeFillsTable).where(and(
        eq(tradeFillsTable.userId, userId),
        or(...groups.map(g => {
          const f = sample.get(g)!;
          return and(
            eq(tradeFillsTable.exchange, f.exchange), eq(tradeFillsTable.market, f.market),
            eq(tradeFillsTable.symbol, f.symbol), eq(tradeFillsTable.positionSide, f.positionSide),
          );
        })),
      )).orderBy(tradeFillsTable.executedAt, tradeFillsTable.id)) as (Fill & { id: number; userId: string })[];

      const known = new Set(stored.map(f => f.key));
      const fresh = source.fills.filter(f => !known.has(f.key));
      result.duplicates += source.fills.length - fresh.length;
      const touched = new Set(fresh.map(groupOf));

      if (fresh.length) {
        const { trades, unmatched } = buildRoundTrips([...stored, ...fresh].filter(f => touched.has(groupOf(f))));
        const freshKeys = new Set(fresh.map(f => f.key));
        result.unmatched = unmatched.filter(u => freshKeys.has(u.fill.key));

        const before = new Map<string, typeof tradesTable.$inferSelect>();
        for (const g of touched) {
          const rows = await tx.select().from(tradesTable).where(and(
            eq(tradesTable.userId, userId), sql`starts_with(${tradesTable.sourceKey}, ${g})`,
          ));
          for (const r of rows) before.set(r.sourceKey!, r);
        }
        const built = new Set(trades.map(t => t.key));
        for (const t of trades) {
          const old = before.get(t.key);
          before.delete(t.key);
          const open = t.key + ":open";
          if (!old && !built.has(open) && before.delete(open)) {
            renames.push({ from: open, to: t.key }); // fully closed since last time: same row, so tags stay
            add(t, "update");
          } else if (!old) add(t, "new");
          else if (!same(old, t)) add(t, "update");
        }
        removeKeys.push(...before.keys());
      }
      if (save) {
        for (const part of chunks(fresh)) {
          await tx.insert(tradeFillsTable).values(part.map(f => ({ ...f, userId }))).onConflictDoNothing();
        }
      }
    }

    // ── one row per trade ──
    if (source.trades.length) {
      const keys = new Set<string>();
      for (const part of chunks(source.trades.flatMap(t => (t.isOpen ? [t.key] : [t.key, openKey(t)])))) {
        const rows = await tx.select({ key: tradesTable.sourceKey }).from(tradesTable)
          .where(and(eq(tradesTable.userId, userId), inArray(tradesTable.sourceKey, part)));
        for (const r of rows) keys.add(r.key!);
      }
      for (const t of source.trades) {
        if (keys.has(t.key)) { result.duplicates++; add(t, "duplicate"); continue; }
        const open = openKey(t);
        if (!t.isOpen && keys.delete(open)) {
          renames.push({ from: open, to: t.key }); // it was open last time, now it is closed
          add(t, "update");
        } else add(t, "new");
      }
    }

    if (save) {
      for (const { from, to } of renames) {
        await tx.update(tradesTable).set({ sourceKey: to }).where(and(eq(tradesTable.userId, userId), eq(tradesTable.sourceKey, from)));
      }
      for (const part of chunks(removeKeys)) {
        await tx.delete(tradesTable).where(and(eq(tradesTable.userId, userId), inArray(tradesTable.sourceKey, part)));
      }
      for (const part of chunks(write)) {
        const excluded = (column: string) => sql.raw(`excluded.${column}`);
        await tx.insert(tradesTable).values(part.map(({ key, ...t }) => ({ ...t, sourceKey: key, userId })))
          .onConflictDoUpdate({
            target: [tradesTable.userId, tradesTable.sourceKey],
            // Remarks are left alone: the customer may have edited them. Tags hang on the row's id.
            set: {
              timestamp: excluded("timestamp"), closedAt: excluded("closed_at"), direction: excluded("direction"),
              positionSize: excluded("position_size"), entryPrice: excluded("entry_price"), exitPrice: excluded("exit_price"),
              fees: excluded("fees"), realizedPnl: excluded("realized_pnl"), leverage: excluded("leverage"),
              marginUsed: excluded("margin_used"), isOpen: excluded("is_open"),
            },
          });
      }
    }
    return result;
  });
}

/** Prices and amounts are stored with about seven digits, so compare with that in mind. */
function same(old: typeof tradesTable.$inferSelect, t: TradeDraft): boolean {
  const near = (a: number | null, b: number | null) =>
    a === b || (a !== null && b !== null && Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-5));
  return old.isOpen === t.isOpen && old.timestamp.getTime() === t.timestamp.getTime()
    && (old.closedAt?.getTime() ?? null) === (t.closedAt?.getTime() ?? null)
    && near(old.positionSize, t.positionSize) && near(old.entryPrice, t.entryPrice) && near(old.exitPrice, t.exitPrice)
    && near(old.fees, t.fees) && near(old.realizedPnl, t.realizedPnl);
}
