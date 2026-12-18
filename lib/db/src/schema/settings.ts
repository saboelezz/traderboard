import { pgTable, serial, text, real, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  /** Clerk user ID. Null only on rows saved before accounts were separated. */
  userId: text("user_id"),
  language: text("language").notNull().default("en"),
  theme: text("theme").notNull().default("dark"),
  currency: text("currency").notNull().default("USD"),
  alertUnrealizedPnlThreshold: real("alert_unrealized_pnl_threshold"),
  alertFundingCostThreshold: real("alert_funding_cost_threshold"),
  privacyMode: boolean("privacy_mode").notNull().default(false),
  /** Getting-started guide: first time the behaviour report was opened with enough trades, and when the guide was hidden. */
  reportSeenAt: timestamp("report_seen_at", { withTimezone: true }),
  guideHiddenAt: timestamp("guide_hidden_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [uniqueIndex("settings_user_idx").on(t.userId)]);

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
