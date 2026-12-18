import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { clerkClient } from "@clerk/express";
import {
  db, alertLogTable, alertSettingsTable, dayNotesTable, pushDevicesTable, settingsTable, tradeFillsTable, tradesTable,
} from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { logger } from "../lib/logger";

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
    for (const [table, owner] of [
      [tradeFillsTable, tradeFillsTable.userId], [tradesTable, tradesTable.userId], [dayNotesTable, dayNotesTable.userId],
      [settingsTable, settingsTable.userId], [alertSettingsTable, alertSettingsTable.userId],
      [pushDevicesTable, pushDevicesTable.userId], [alertLogTable, alertLogTable.userId],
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

export default router;
