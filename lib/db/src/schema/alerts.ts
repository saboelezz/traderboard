import { pgTable, serial, text, integer, boolean, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";

/**
 * Phone alerts (artifacts/api-python/traderboard/alerts.py). Times are "HH:MM" in the trader's
 * own time zone; null means that alert is off. Days are a bit mask, bit 0 = Sunday.
 */
export const alertSettingsTable = pgTable("alert_settings", {
  /** Clerk user ID. */
  userId: text("user_id").primaryKey(),
  timeZone: text("time_zone").notNull().default("UTC"),
  checkInTime: text("check_in_time"),
  checkInDays: integer("check_in_days").notNull().default(127),
  patternTime: text("pattern_time"),
  patternDays: integer("pattern_days").notNull().default(127),
  importTime: text("import_time"),
  importDays: integer("import_days").notNull().default(64),
  /** Once per futures trade open longer than nine in ten of the trader's winners. Has no set time. */
  longOpen: boolean("long_open").notNull().default(false),
  /** Once per trade and rule, when a trade goes past the customer's own plan. Has no set time. */
  planDrift: boolean("plan_drift").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

/** Browsers that agreed to receive alerts. The endpoint is the push service's address for that browser. */
export const pushDevicesTable = pgTable("push_devices", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
}, (t) => [uniqueIndex("push_devices_endpoint_idx").on(t.endpoint), index("push_devices_user_idx").on(t.userId)]);

/** One row per alert per local day, written before sending, so an alert never goes out twice. */
export const alertLogTable = pgTable("alert_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  localDate: text("local_date").notNull(),
  /** Devices reached; -1 when there was nothing worth sending that day. */
  delivered: integer("delivered").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("alert_log_once_idx").on(t.userId, t.kind, t.localDate)]);

export type AlertSettings = typeof alertSettingsTable.$inferSelect;
export type PushDevice = typeof pushDevicesTable.$inferSelect;
