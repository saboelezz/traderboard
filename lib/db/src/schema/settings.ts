import { pgTable, primaryKey, serial, text, real, boolean, jsonb, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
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
  /** "lite" or "advanced": how much of the site is shown. Null until it is first decided (trader-behavior/src/lib/view.ts). */
  view: text("view"),
  /** Getting-started guide: first time the behaviour report was opened with enough trades, and when the guide was hidden. */
  reportSeenAt: timestamp("report_seen_at", { withTimezone: true }),
  guideHiddenAt: timestamp("guide_hidden_at", { withTimezone: true }),
  /** Kinds of notifications switched off (artifacts/api-python/traderboard/notifications.py). */
  notificationsOff: text("notifications_off").array().notNull().default([]),
  /** Reports the customer saved: a name, and what the Reports page showed (artifacts/api-python/traderboard/reports.py). */
  savedReports: jsonb("saved_reports").$type<{ name: string; view: string }[]>().notNull().default([]),
  /** The strategy the customer chose, its rules as they set them, and since when (artifacts/api-python/traderboard/plan.py). */
  plan: jsonb("plan").$type<{ strategy: string; market: string; rules: Record<string, number>; since: string }>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [uniqueIndex("settings_user_idx").on(t.userId)]);

/** Notifications in the bell that were seen or put away. The notifications themselves are worked out from the customer's data. */
export const notificationMarksTable = pgTable("notification_marks", {
  userId: text("user_id").notNull(),
  /** What it is about, such as "liquidation:BTCUSDT:2026-12-18T12:49:00.000Z". */
  note: text("note").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.userId, t.note] })]);

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
