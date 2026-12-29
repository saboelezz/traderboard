import express, { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { clerkClient } from "@clerk/express";
import {
  db, accessTable, accountFlowsTable, ledgerTotalsTable, alertLogTable, alertSettingsTable, balanceDaysTable, dayNotesTable, exchangeLinksTable, expensesTable, feedbackTable, notificationMarksTable, pushDevicesTable, settingsTable, tradeFillsTable, tradesTable,
} from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { logger } from "../lib/logger";
import { bringIn } from "../lib/bring-in";
import { readPacked } from "../lib/packed-account";
import { isAdmin } from "./library";

const router: IRouter = Router();

/**
 * DELETE /api/account with body {"confirm": "DELETE"}: removes everything the customer stored, then
 * their sign-in. Trade tags go with their trades (ON DELETE CASCADE). Add any new per-customer table here.
 */
router.delete("/account", async (req, res): Promise<void> => {
  if (req.body?.confirm !== "DELETE") {
    res.status(400).json({ error: 'Send {"confirm": "DELETE"} to delete the account.' });
    return;
  }
  const userId = currentUser(res);
  await db.transaction(async tx => {
    // Waits for an import that is being saved, and stops later ones: they need the connection (trade-store.ts).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"import:" + userId}))`);
    for (const [table, owner] of [
      [exchangeLinksTable, exchangeLinksTable.userId], [feedbackTable, feedbackTable.userId],
      [tradeFillsTable, tradeFillsTable.userId], [tradesTable, tradesTable.userId], [dayNotesTable, dayNotesTable.userId],
      [settingsTable, settingsTable.userId], [alertSettingsTable, alertSettingsTable.userId],
      [pushDevicesTable, pushDevicesTable.userId], [alertLogTable, alertLogTable.userId],
      [balanceDaysTable, balanceDaysTable.userId], [accountFlowsTable, accountFlowsTable.userId],
      [ledgerTotalsTable, ledgerTotalsTable.userId], [notificationMarksTable, notificationMarksTable.userId],
      [expensesTable, expensesTable.userId], [accessTable, accessTable.userId],
    ] as const) {
      await tx.delete(table).where(eq(owner, userId));
    }
  });
  let signInDeleted = false;
  try {
    await clerkClient.users.deleteUser(userId);
    signInDeleted = true;
  } catch (err) {
    logger.error({ err }, "Data deleted, but the sign-in account could not be deleted");
  }
  res.json({ dataDeleted: true, signInDeleted });
});

/** POST /api/admin/bring-in with a packed account (lib/bring-in.ts) as the body: puts it in the admin's own account. */
router.post("/admin/bring-in", async (_req, res, next): Promise<void> => {
  if (await isAdmin(currentUser(res))) next();
  else res.status(403).json({ error: "Admins only" });
}, express.raw({ type: "application/gzip", limit: "30mb" }), async (req, res): Promise<void> => {
  const file = Buffer.isBuffer(req.body) ? await readPacked(req.body) : null;
  if (!file) { res.status(400).json({ error: "This file could not be read" }); return; }
  res.json({ added: await bringIn(currentUser(res), file) });
});

export default router;
