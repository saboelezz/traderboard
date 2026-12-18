import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { GetSettingsResponse, UpdateSettingsBody, UpdateSettingsResponse } from "@workspace/api-zod";

import { currentUser } from "../middlewares/requireUser";

const router: IRouter = Router();

async function getOrCreateSettings(userId: string) {
  await db.insert(settingsTable).values({ userId }).onConflictDoNothing();
  const [settings] = await db.select().from(settingsTable).where(eq(settingsTable.userId, userId));
  return settings;
}

router.get("/settings", async (_req, res): Promise<void> => {
  const settings = await getOrCreateSettings(currentUser(res));
  res.json(
    GetSettingsResponse.parse({
      language: settings.language,
      theme: settings.theme,
      currency: settings.currency,
      alertUnrealizedPnlThreshold: settings.alertUnrealizedPnlThreshold ?? null,
      alertFundingCostThreshold: settings.alertFundingCostThreshold ?? null,
      privacyMode: settings.privacyMode,
    })
  );
});

router.put("/settings", async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { id } = await getOrCreateSettings(currentUser(res));
  const [updated] = await db
    .update(settingsTable)
    .set({
      ...parsed.data,
      alertUnrealizedPnlThreshold: parsed.data.alertUnrealizedPnlThreshold ?? null,
      alertFundingCostThreshold: parsed.data.alertFundingCostThreshold ?? null,
    })
    .where(eq(settingsTable.id, id))
    .returning();

  res.json(
    UpdateSettingsResponse.parse({
      language: updated.language,
      theme: updated.theme,
      currency: updated.currency,
      alertUnrealizedPnlThreshold: updated.alertUnrealizedPnlThreshold ?? null,
      alertFundingCostThreshold: updated.alertFundingCostThreshold ?? null,
      privacyMode: updated.privacyMode,
    })
  );
});

export default router;
