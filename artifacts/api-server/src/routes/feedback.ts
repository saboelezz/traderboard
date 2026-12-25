import { Router, type IRouter } from "express";
import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { clerkClient } from "@clerk/express";
import { z } from "zod/v4";
import { db, feedbackTable } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { limit } from "../lib/limit";
import { logger } from "../lib/logger";
import { isAdmin } from "./library";

/** Customers write to us from any page; admins read and answer on the Admin page. */
const router: IRouter = Router();

const NewBody = z.object({
  kind: z.enum(["idea", "problem", "question", "praise"]),
  message: z.string().trim().min(3).max(3000),
  page: z.string().max(200).nullish(),
});
const AnswerBody = z.object({
  status: z.enum(["new", "open", "done"]).optional(),
  reply: z.string().trim().max(3000).optional(),
}).refine(b => b.status !== undefined || b.reply !== undefined);
const Id = z.coerce.number().int().positive().max(2_147_483_647);

const mine = { id: feedbackTable.id, kind: feedbackTable.kind, message: feedbackTable.message, page: feedbackTable.page, status: feedbackTable.status, reply: feedbackTable.reply, repliedAt: feedbackTable.repliedAt, createdAt: feedbackTable.createdAt };

/** What the button in the top bar shows: unread answers, and for admins the comments nobody has opened. */
router.get("/feedback/count", async (_req, res): Promise<void> => {
  const userId = currentUser(res);
  const [[{ unread }], admin] = await Promise.all([
    db.select({ unread: count() }).from(feedbackTable).where(and(eq(feedbackTable.userId, userId), isNotNull(feedbackTable.reply), isNull(feedbackTable.replySeenAt))),
    isAdmin(userId),
  ]);
  const waiting = admin ? (await db.select({ n: count() }).from(feedbackTable).where(eq(feedbackTable.status, "new")))[0].n : 0;
  res.json({ unread, waiting });
});

router.get("/feedback", async (_req, res): Promise<void> => {
  res.json(await db.select(mine).from(feedbackTable).where(eq(feedbackTable.userId, currentUser(res))).orderBy(desc(feedbackTable.createdAt)).limit(100));
});

router.post("/feedback", limit(20, 3_600_000), async (req, res): Promise<void> => {
  const body = NewBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Write at least a few words, and at most 3,000 characters." }); return; }
  const { kind, message, page } = body.data;
  const [row] = await db.insert(feedbackTable).values({ userId: currentUser(res), kind, message, page: page?.split(/[?#]/)[0] || null }).returning(mine);
  res.status(201).json(row);
});

/** The customer has the answers on screen. */
router.post("/feedback/seen", async (_req, res): Promise<void> => {
  await db.update(feedbackTable).set({ replySeenAt: new Date() }).where(and(eq(feedbackTable.userId, currentUser(res)), isNotNull(feedbackTable.reply), isNull(feedbackTable.replySeenAt)));
  res.status(204).end();
});

router.delete("/feedback/:id", async (req, res): Promise<void> => {
  const id = Id.safeParse(req.params.id);
  const [gone] = id.success ? await db.delete(feedbackTable).where(and(eq(feedbackTable.id, id.data), eq(feedbackTable.userId, currentUser(res)))).returning({ id: feedbackTable.id }) : [];
  if (!gone) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).end();
});

// ── Admins ──────────────────────────────────────────────────────────────────────────────────────

/** Who wrote, from the sign-in service. The comments are shown without it when it can't be asked. */
async function writers(ids: string[]): Promise<Map<string, { name: string | null; email: string | null }>> {
  const known = new Map<string, { name: string | null; email: string | null }>();
  if (!ids.length) return known;
  try {
    const { data } = await clerkClient.users.getUserList({ userId: ids, limit: ids.length });
    for (const u of data) known.set(u.id, { name: [u.firstName, u.lastName].filter(Boolean).join(" ") || null, email: u.primaryEmailAddress?.emailAddress ?? null });
  } catch (err) { logger.warn({ err }, "The names of who wrote could not be read"); }
  return known;
}

router.get("/admin/feedback", async (req, res): Promise<void> => {
  if (!(await isAdmin(currentUser(res)))) { res.status(403).json({ error: "Admins only" }); return; }
  const status = z.enum(["new", "open", "done"]).safeParse(req.query.status);
  const [rows, totals] = await Promise.all([
    db.select().from(feedbackTable).where(status.success ? eq(feedbackTable.status, status.data) : undefined).orderBy(desc(feedbackTable.createdAt)).limit(100),
    db.select({ status: feedbackTable.status, n: count() }).from(feedbackTable).groupBy(feedbackTable.status),
  ]);
  const who = await writers([...new Set(rows.map(r => r.userId))]);
  res.json({ totals: Object.fromEntries(totals.map(t => [t.status, t.n])), items: rows.map(r => ({ ...r, from: who.get(r.userId) ?? null })) });
});

router.put("/admin/feedback/:id", async (req, res): Promise<void> => {
  if (!(await isAdmin(currentUser(res)))) { res.status(403).json({ error: "Admins only" }); return; }
  const id = Id.safeParse(req.params.id), body = AnswerBody.safeParse(req.body);
  if (!id.success || !body.success) { res.status(400).json({ error: "Choose a status or write a reply." }); return; }
  const { status, reply } = body.data;
  const [row] = await db.update(feedbackTable).set({
    ...(status ? { status } : {}),
    ...(reply === undefined ? {} : { reply: reply || null, repliedAt: reply ? new Date() : null, replySeenAt: null }),
  }).where(eq(feedbackTable.id, id.data)).returning();
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row);
});

// ── Pages that failed in a customer's browser ───────────────────────────────────────────────────

const Crash = z.object({ message: z.string().max(500), page: z.string().max(200), where: z.string().max(3000).optional() });
router.post("/site-errors", limit(10, 60_000), (req, res) => {
  const body = Crash.safeParse(req.body);
  if (body.success) logger.error({ page: body.data.page.split(/[?#]/)[0], message: body.data.message, where: body.data.where }, "A page failed in a browser");
  res.status(204).end();
});

export default router;
