import { pgTable, serial, text, timestamp, index } from "drizzle-orm/pg-core";

/** What customers write to us (artifacts/api-server/src/routes/feedback.ts), with our answer. */
export const feedbackTable = pgTable("feedback", {
  id: serial("id").primaryKey(),
  /** Clerk user ID. */
  userId: text("user_id").notNull(),
  /** idea, problem, question or praise. */
  kind: text("kind").notNull(),
  message: text("message").notNull(),
  /** The page they were on, without anything after "?". */
  page: text("page"),
  /** new, open or done. */
  status: text("status").notNull().default("new"),
  reply: text("reply"),
  repliedAt: timestamp("replied_at", { withTimezone: true }),
  /** When the customer saw the reply. */
  replySeenAt: timestamp("reply_seen_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("feedback_user_idx").on(t.userId, t.createdAt), index("feedback_status_idx").on(t.status, t.createdAt)]);

export type Feedback = typeof feedbackTable.$inferSelect;
