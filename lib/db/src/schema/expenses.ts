import { pgTable, serial, text, timestamp, doublePrecision, index } from "drizzle-orm/pg-core";

/** What the customer pays to run their trading, typed in or read from their sheet (artifacts/api-python/traderboard/expenses.py). */
export const expensesTable = pgTable("expenses", {
  id: serial("id").primaryKey(),
  /** Clerk user ID. */
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  /** One of CATEGORIES in expenses.py. */
  category: text("category").notNull(),
  /** Dollars, each time it is paid. */
  amount: doublePrecision("amount").notNull(),
  /** once, weekly, monthly, quarterly or yearly. */
  repeats: text("repeats").notNull().default("once"),
  /** The day it was first paid, and the last day it can be paid (null: it goes on). */
  firstDay: text("first_day").notNull(),
  lastDay: text("last_day"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("expenses_user_idx").on(t.userId, t.firstDay)]);

export type Expense = typeof expensesTable.$inferSelect;
