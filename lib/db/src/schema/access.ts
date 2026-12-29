import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

/** TraderBoard opens by invitation (artifacts/api-python/traderboard/invites.py). One row for everyone who signed up. */
export const accessTable = pgTable("access", {
  /** Clerk user ID. */
  userId: text("user_id").primaryKey(),
  askedAt: timestamp("asked_at", { withTimezone: true }).notNull().defaultNow(),
  /** Null while they wait. Both servers answer only people who are in. */
  letInAt: timestamp("let_in_at", { withTimezone: true }),
  /** Whose code they used. Null when the owner let them in, or when they were here before invitations. */
  invitedBy: text("invited_by"),
  /** The code they can give to others, made when they first need it, and how many people it still lets in. */
  code: text("code").unique(),
  invitesLeft: integer("invites_left").notNull().default(3),
  /** The language they waited in, for our e-mail. */
  language: text("language").notNull().default("en"),
});
