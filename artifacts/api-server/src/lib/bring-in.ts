import { eq, getTableColumns, sql } from "drizzle-orm";
import {
  db, accountFlowsTable, alertSettingsTable, balanceDaysTable, dayNotesTable, expensesTable, ledgerTotalsTable, notificationMarksTable, settingsTable, tradeFillsTable, tradeTagsTable, tradesTable,
} from "@workspace/db";
import type { Packed } from "./packed-account";

/**
 * Moves one account from another TraderBoard database into this one: the file is made by
 * artifacts/api-python/scripts/pack_account.py. Connected exchanges are not in it, since their keys are locked
 * with the other server's own secret; connecting again adds only what is missing.
 */
const TABLES = {
  trades: tradesTable, trade_fills: tradeFillsTable, account_flows: accountFlowsTable, ledger_totals: ledgerTotalsTable, balance_days: balanceDaysTable,
  day_notes: dayNotesTable, settings: settingsTable, alert_settings: alertSettingsTable, notification_marks: notificationMarksTable, expenses: expensesTable,
} as const;

/** Replaces what this account holds by what the file holds, all of it or nothing. The rows get this account's id, whatever the file says. */
export async function bringIn(userId: string, file: Packed): Promise<Record<string, number>> {
  const added: Record<string, number> = {};
  await db.transaction(async tx => {
    // The same lock as an import that is being saved (trade-store.ts).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"import:" + userId}))`);
    const trades = file.trades ?? [];
    const ids = await tx.execute<{ id: string }>(sql`select nextval(pg_get_serial_sequence('trades', 'id')) as id from generate_series(1, ${trades.length}::int)`);
    const newId = new Map(trades.map((t, i) => [t["id"], Number(ids.rows[i]!.id)]));
    for (const [name, table] of Object.entries(TABLES) as [keyof typeof TABLES, (typeof TABLES)[keyof typeof TABLES]][]) {
      // Files packed before there were expenses don't have them: those typed in here stay.
      if (name === "expenses" && !file[name]) continue;
      await tx.delete(table).where(eq(table.userId, userId));
      const rows = (file[name] ?? []).map(r => (name === "trades" ? { ...r, id: newId.get(r["id"]) } : r));
      added[name] = rows.length;
      if (!rows.length) continue;
      const columns = Object.values(getTableColumns(table)).map(c => c.name).filter(c => c !== "user_id" && (c !== "id" || name === "trades") && c in rows[0]!);
      const list = sql.join(columns.map(c => sql.identifier(c)), sql`, `);
      await tx.execute(sql`insert into ${table} (user_id, ${list}) select ${userId}, ${list} from jsonb_populate_recordset(null::${table}, ${JSON.stringify(rows)}::jsonb)`);
    }
    const tags = (file.trade_tags ?? []).flatMap(t => (newId.has(t["trade_id"]) ? [{ trade_id: newId.get(t["trade_id"]), tag: t["tag"] }] : []));
    added["trade_tags"] = tags.length;
    if (tags.length) await tx.execute(sql`insert into ${tradeTagsTable} (trade_id, tag) select trade_id, tag from jsonb_populate_recordset(null::${tradeTagsTable}, ${JSON.stringify(tags)}::jsonb)`);
  });
  return added;
}
