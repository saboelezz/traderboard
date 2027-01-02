import { accountFlowsTable, db, exchangeLinksTable, tradesTable, tradeFillsTable, tradeTagsTable } from "@workspace/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { buildRoundTrips, groupOf, type Fill, type TradeDraft } from "./round-trips";
import { applyFlows, type Flow } from "./trade-flows";
import { openKey } from "./trade-file";

/** "mt:" and the 24 signs of its position (metatrader-report.ts, mtKey). What follows says which part of the position it is. */
const POSITION = 27;
const isPosition = (key: string) => key.startsWith("mt:");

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

/** The customer disconnected, or deleted the account, while the exchange was being read. */
export class LinkGone extends Error {}

/**
 * Adds fills and trades to a customer's account. Importing the same thing twice changes nothing.
 * With `save: false` it only works out what would happen.
 * With `link`, nothing is saved once that connection is gone.
 */
export async function storeTrades(userId: string, source: { fills: Fill[]; trades: TradeDraft[]; flows?: Flow[]; /** The fees given are right: correct those stored. */ correct?: boolean; /** Build the trades of these again, though nothing is new. */ again?: { exchange: string; market: string; symbol: string }[]; /** Keys of fills to take out first; `again` names their symbol. */ drop?: string[] }, save: boolean, link?: { id: number }): Promise<StoreResult> {
  return db.transaction(async tx => {
    // Two imports at once for one customer would not see each other's rows.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"import:" + userId}))`);
    if (link && !(await tx.select({ id: exchangeLinksTable.id }).from(exchangeLinksTable).where(and(eq(exchangeLinksTable.id, link.id), eq(exchangeLinksTable.userId, userId)))).length) throw new LinkGone();

    const result: StoreResult = { trades: [], imported: 0, updated: 0, duplicates: 0, unmatched: [] };
    const write: TradeDraft[] = [];
    const removeKeys: string[] = [];
    const renames: { from: string; to: string }[] = [];
    /** A row that goes, and the row of the same trade that takes over what the customer wrote on it. */
    const carry: { from: typeof tradesTable.$inferSelect; to: string }[] = [];

    const add = (t: TradeDraft, status: StoredTrade["status"]) => {
      result.trades.push({ ...t, status });
      if (status === "new") result.imported++;
      if (status === "update") result.updated++;
      if (status !== "duplicate") write.push(t);
    };

    type Before = Map<string, typeof tradesTable.$inferSelect & { group: string }>;
    /** `trades` are all there is of these groups: what changed is written, and rows of them that are no longer there go. */
    const settle = (before: Before, trades: TradeDraft[]) => {
      const built = new Set(trades.map(t => t.key));
      for (const t of trades) {
        const old = before.get(t.key);
        before.delete(t.key);
        // Fully closed since last time, or its coins left the account (left-coins.ts): same row, so tags stay.
        const was = !old && [":open", ":left"].map(end => t.key.replace(/:(open|left)$/, "") + end).find(k => !built.has(k) && before.delete(k));
        if (was) {
          renames.push({ from: was, to: t.key });
          add(t, "update");
        } else if (!old) add(t, "new");
        else if (!same(old, t)) add(t, "update");
        else if (isPosition(t.key)) { result.duplicates++; add(t, "duplicate"); }
      }
      removeKeys.push(...before.keys());
      // The rest of a half closed trade was closed, or an older purchase of it was found: another row now covers that time.
      for (const row of before.values()) {
        const at = row.timestamp.getTime(), end = (t: TradeDraft) => (t.isOpen ? Infinity : (t.closedAt ?? t.timestamp).getTime());
        const [to] = trades.filter(t => t.key.startsWith(row.group) && t.timestamp.getTime() <= at && end(t) >= at)
          .sort((a, b) => +b.timestamp - +a.timestamp || Number(b.isOpen === row.isOpen) - Number(a.isOpen === row.isOpen));
        if (to) carry.push({ from: row, to: to.key });
      }
    };

    // ── fills: add the new ones, then rebuild the trades of each affected symbol ──
    // New funding and liquidations change the trades they belong to, so those are rebuilt as well.
    const newFlows: { exchange: string; symbol: string | null }[] = [];
    if (save) for (const part of chunks([...new Map((source.flows ?? []).map(f => [f.key, f])).values()])) {
      // A payment read before its details were kept gets them now; anything else already here stays as it is.
      newFlows.push(...await tx.insert(accountFlowsTable).values(part.map(f => ({ ...f, userId }))).onConflictDoUpdate({
        target: [accountFlowsTable.userId, accountFlowsTable.key], set: { info: sql`excluded.info` },
        setWhere: sql`${accountFlowsTable.info} is null and excluded.info is not null`,
      })
        .returning({ exchange: accountFlowsTable.exchange, symbol: accountFlowsTable.symbol }));
    }
    // Long and short of one symbol are rebuilt together: they share its funding.
    const symbolKey = (f: { exchange: string; market: string; symbol: string }) => `${f.exchange}|${f.market}|${f.symbol}`;
    const wanted = new Map<string, { exchange: string; market: string; symbol: string }>();
    for (const f of source.fills) wanted.set(symbolKey(f), f);
    for (const f of newFlows) if (f.symbol) { const w = { exchange: f.exchange, market: "futures", symbol: f.symbol }; wanted.set(symbolKey(w), w); }
    for (const f of source.again ?? []) wanted.set(symbolKey(f), f);
    if (source.drop?.length && save) await tx.delete(tradeFillsTable).where(and(eq(tradeFillsTable.userId, userId), inArray(tradeFillsTable.key, source.drop)));
    if (wanted.size) {
      const stored = (await tx.select().from(tradeFillsTable).where(and(
        eq(tradeFillsTable.userId, userId),
        or(...[...wanted.values()].map(f => and(
          eq(tradeFillsTable.exchange, f.exchange), eq(tradeFillsTable.market, f.market), eq(tradeFillsTable.symbol, f.symbol),
        ))),
      )).orderBy(tradeFillsTable.executedAt, tradeFillsTable.id)) as (Fill & { id: number; userId: string })[];

      const known = new Set(stored.map(f => f.key)), corrected: string[] = [];
      if (source.correct && save) {
        const right = new Map(source.fills.map(f => [f.key, f.fee]));
        for (const f of stored) {
          const fee = right.get(f.key);
          if (fee === undefined || Math.abs(fee - f.fee) <= 1e-9) continue;
          f.fee = fee;
          corrected.push(symbolKey(f));
          await tx.update(tradeFillsTable).set({ fee }).where(eq(tradeFillsTable.id, f.id));
        }
      }
      // Some exchanges tell an order's leverage only once the whole order is done, a little after its first trades.
      const told = new Map(source.fills.flatMap(f => (f.leverage ? [[f.key, f.leverage]] : [])));
      for (const f of stored) {
        const leverage = told.get(f.key);
        if (!leverage || f.leverage !== null) continue;
        f.leverage = leverage;
        corrected.push(symbolKey(f));
        if (save) await tx.update(tradeFillsTable).set({ leverage }).where(eq(tradeFillsTable.id, f.id));
      }
      const fresh = source.fills.filter(f => !known.has(f.key));
      result.duplicates += source.fills.length - fresh.length;
      const changed = new Set([...fresh.map(symbolKey), ...corrected, ...(source.again ?? []).map(symbolKey), ...newFlows.map(f => symbolKey({ exchange: f.exchange, market: "futures", symbol: f.symbol ?? "" }))]);
      const all = [...stored, ...fresh].filter(f => changed.has(symbolKey(f)));
      const touched = new Set(all.map(groupOf));

      if (all.length) {
        const { trades, unmatched } = buildRoundTrips(all);
        const futures = [...new Set(all.filter(f => f.market === "futures").map(f => f.symbol))];
        applyFlows(trades, futures.length ? await tx.select().from(accountFlowsTable).where(and(
          eq(accountFlowsTable.userId, userId), inArray(accountFlowsTable.symbol, futures), eq(accountFlowsTable.exchange, all[0].exchange),
          inArray(accountFlowsTable.kind, ["funding", "liquidation", "liquidation_fee"]),
        )) as Flow[] : []);
        const freshKeys = new Set(fresh.map(f => f.key));
        result.unmatched = unmatched.filter(u => freshKeys.has(u.fill.key));

        const before: Before = new Map();
        for (const g of touched) {
          const rows = await tx.select().from(tradesTable).where(and(
            eq(tradesTable.userId, userId), sql`starts_with(${tradesTable.sourceKey}, ${g})`,
          ));
          for (const r of rows) before.set(r.sourceKey!, { ...r, group: g });
        }
        settle(before, trades);
      }
      if (save) {
        for (const part of chunks(fresh)) {
          await tx.insert(tradeFillsTable).values(part.map(f => ({ ...f, userId }))).onConflictDoNothing();
        }
      }
    }

    // ── MetaTrader positions: each comes whole, from a report or live ──
    const positions = new Map<string, TradeDraft[]>();
    for (const t of source.trades) if (isPosition(t.key)) { const g = t.key.slice(0, POSITION), known = positions.get(g); if (known) known.push(t); else positions.set(g, [t]); }
    for (const part of chunks([...positions.keys()])) {
      const stored = new Map<string, Before>();
      for (const r of await tx.select().from(tradesTable).where(and(eq(tradesTable.userId, userId), inArray(sql`left(${tradesTable.sourceKey}, ${sql.raw(String(POSITION))})`, part)))) {
        const group = r.sourceKey!.slice(0, POSITION), rows = stored.get(group) ?? new Map();
        stored.set(group, rows.set(r.sourceKey!, { ...r, group }));
      }
      for (const g of part) {
        const trades = positions.get(g)!, before: Before = stored.get(g) ?? new Map();
        const closed = (list: Iterable<{ isOpen: boolean; lots?: number | null }>) => [...list].reduce((a, t) => a + (t.isOpen ? 0 : t.lots ?? 0), 0);
        // An older report, from before more of it was closed, must not open it again.
        if (closed(before.values()) > closed(trades) + 1e-6) for (const t of trades) { result.duplicates++; add(t, "duplicate"); }
        else settle(before, trades);
      }
    }

    // ── one row per trade ──
    const single = source.trades.filter(t => !isPosition(t.key));
    if (single.length) {
      const keys = new Set<string>();
      for (const part of chunks(single.flatMap(t => (t.isOpen ? [t.key] : [t.key, openKey(t)])))) {
        const rows = await tx.select({ key: tradesTable.sourceKey }).from(tradesTable)
          .where(and(eq(tradesTable.userId, userId), inArray(tradesTable.sourceKey, part)));
        for (const r of rows) keys.add(r.key!);
      }
      for (const t of single) {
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
      for (const part of chunks(write)) {
        const excluded = (column: string) => sql.raw(`excluded.${column}`);
        await tx.insert(tradesTable).values(part.map(({ key, ...t }) => ({ ...t, sourceKey: key, userId })))
          .onConflictDoUpdate({
            target: [tradesTable.userId, tradesTable.sourceKey],
            // Remarks are left alone: the customer may have edited them. Tags hang on the row's id.
            set: {
              timestamp: excluded("timestamp"), closedAt: excluded("closed_at"), direction: excluded("direction"),
              positionSize: excluded("position_size"), lots: excluded("lots"), entryPrice: excluded("entry_price"), exitPrice: excluded("exit_price"),
              fees: excluded("fees"), realizedPnl: excluded("realized_pnl"), leverage: excluded("leverage"),
              marginUsed: excluded("margin_used"), isOpen: excluded("is_open"),
              funding: excluded("funding"), liquidated: excluded("liquidated"),
              // "I still have it" was said about an open trade, and holds while it is open.
              leftTo: sql.raw(`coalesce(excluded.left_to, case when excluded.is_open and trades.left_to = 'mine' then 'mine' end)`),
            },
          });
      }
      const tags = carry.length ? await tx.select().from(tradeTagsTable).where(inArray(tradeTagsTable.tradeId, carry.map(c => c.from.id))) : [];
      for (const { from, to } of carry) {
        const theirs = tags.filter(t => t.tradeId === from.id).map(t => t.tag);
        if (!from.remarks && !from.mood && from.planFollowed === null && !theirs.length) continue;
        const [row] = await tx.select().from(tradesTable).where(and(eq(tradesTable.userId, userId), eq(tradesTable.sourceKey, to)));
        await tx.update(tradesTable).set({
          remarks: [...new Set([from.remarks, row.remarks].filter(Boolean))].join("\n") || null,
          mood: row.mood ?? from.mood, planFollowed: row.planFollowed ?? from.planFollowed,
        }).where(eq(tradesTable.id, row.id));
        const has = (await tx.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, row.id))).map(t => t.tag);
        const add = theirs.filter(t => !has.includes(t));
        if (add.length) await tx.insert(tradeTagsTable).values(add.map(tag => ({ tradeId: row.id, tag })));
      }
      for (const part of chunks(removeKeys)) {
        await tx.delete(tradesTable).where(and(eq(tradesTable.userId, userId), inArray(tradesTable.sourceKey, part)));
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
    && near(old.leverage, t.leverage) && near(old.fees, t.fees) && near(old.realizedPnl, t.realizedPnl)
    && near(old.funding, t.funding ?? 0) && old.liquidated === (t.liquidated ?? false);
}
