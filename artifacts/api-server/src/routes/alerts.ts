import crypto from "node:crypto";
import { Router, type IRouter } from "express";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { db, alertSettingsTable, dayNotesTable, pushDevicesTable, settingsTable } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { requestClock, requestZone } from "../lib/user-time";
import { isPushEndpoint, validDeviceKeys, vapidFromEnv } from "../lib/web-push";
import { asLang, testMessage } from "../lib/alert-messages";
import { moodInsight, planOf, runDueAlerts, sendToUser, todaysPatterns } from "../lib/alert-runner";

const MAX_DEVICES = 10;
const MOODS = ["focused", "confident", "neutral", "distracted", "anxious"] as const;
const SLEEPS = ["good", "average", "poor"] as const;

// ── Called by a scheduler, not by a signed-in user ──────────────────────────────────────────────

export const alertRunRouter: IRouter = Router();

/**
 * POST /api/alerts/run with header "x-alerts-secret: <ALERTS_RUN_SECRET>". A scheduler calls it
 * every few minutes, because a sleeping server cannot keep time on its own.
 */
alertRunRouter.post("/alerts/run", async (req, res): Promise<void> => {
  const secret = process.env["ALERTS_RUN_SECRET"] ?? "";
  const given = String(req.headers["x-alerts-secret"] ?? "");
  const same = secret.length >= 16 && given.length === secret.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  const vapid = vapidFromEnv();
  if (!same || !vapid) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(await runDueAlerts(vapid));
});

// ── The signed-in trader's own alerts ────────────────────────────────────────────────────────────

const router: IRouter = Router();

const Slot = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  days: z.number().int().min(0).max(127),
}).strict().refine(s => !s.time || s.days > 0, "An alert that is on needs at least one day.");
const PlanBody = z.object({ checkIn: Slot, pattern: Slot, importReminder: Slot }).strict();
const DeviceBody = z.object({
  endpoint: z.string().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
}).strip();

async function state(userId: string) {
  const vapid = vapidFromEnv();
  const [[row], [{ devices }]] = await Promise.all([
    db.select().from(alertSettingsTable).where(eq(alertSettingsTable.userId, userId)),
    db.select({ devices: count() }).from(pushDevicesTable).where(eq(pushDevicesTable.userId, userId)),
  ]);
  return { ready: !!vapid, publicKey: vapid?.publicKey ?? null, plan: planOf(row), timeZone: row?.timeZone ?? null, devices };
}

router.get("/alerts", async (_req, res): Promise<void> => {
  res.json(await state(currentUser(res)));
});

/** Saves the alert times. The time zone comes from the browser, so alerts follow the trader's clock. */
router.put("/alerts/settings", async (req, res): Promise<void> => {
  const parsed = PlanBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Times must be HH:MM or null, days 1 to 127." });
    return;
  }
  const userId = currentUser(res);
  const p = parsed.data;
  const values = {
    timeZone: requestZone(req),
    checkInTime: p.checkIn.time, checkInDays: p.checkIn.days,
    patternTime: p.pattern.time, patternDays: p.pattern.days,
    importTime: p.importReminder.time, importDays: p.importReminder.days,
  };
  await db.insert(alertSettingsTable).values({ userId, ...values })
    .onConflictDoUpdate({ target: alertSettingsTable.userId, set: values });
  res.json(await state(userId));
});

/** This browser agreed to receive alerts. */
router.post("/alerts/devices", async (req, res): Promise<void> => {
  const parsed = DeviceBody.safeParse(req.body);
  if (!parsed.success || !isPushEndpoint(parsed.data.endpoint) || !validDeviceKeys(parsed.data.keys.p256dh, parsed.data.keys.auth)) {
    res.status(400).json({ error: "This is not a browser push subscription." });
    return;
  }
  const userId = currentUser(res);
  const { endpoint, keys } = parsed.data;
  const [[{ devices }], [existing]] = await Promise.all([
    db.select({ devices: count() }).from(pushDevicesTable).where(eq(pushDevicesTable.userId, userId)),
    db.select({ userId: pushDevicesTable.userId }).from(pushDevicesTable).where(eq(pushDevicesTable.endpoint, endpoint)),
  ]);
  if (existing?.userId !== userId && devices >= MAX_DEVICES) {
    res.status(409).json({ error: `At most ${MAX_DEVICES} devices. Turn alerts off on one first.` });
    return;
  }
  // A browser belongs to whoever signed in on it last.
  await db.insert(pushDevicesTable).values({ userId, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({ target: pushDevicesTable.endpoint, set: { userId, p256dh: keys.p256dh, auth: keys.auth, createdAt: new Date() } });
  res.status(201).json(await state(userId));
});

router.delete("/alerts/devices", async (req, res): Promise<void> => {
  const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
  const userId = currentUser(res);
  await db.delete(pushDevicesTable).where(and(eq(pushDevicesTable.userId, userId), eq(pushDevicesTable.endpoint, endpoint)));
  res.json(await state(userId));
});

router.post("/alerts/test", async (_req, res): Promise<void> => {
  const vapid = vapidFromEnv();
  if (!vapid) {
    res.status(503).json({ error: "Alerts are not set up on this server yet." });
    return;
  }
  const userId = currentUser(res);
  const [settings] = await db.select({ language: settingsTable.language }).from(settingsTable).where(eq(settingsTable.userId, userId));
  res.json(await sendToUser(userId, testMessage(asLang(settings?.language)), vapid));
});

// ── Pre-trade check-in ──────────────────────────────────────────────────────────────────────────

const CheckInBody = z.object({ mood: z.enum(MOODS).nullable().optional(), sleep: z.enum(SLEEPS).nullable().optional() }).strict();

async function checkIn(userId: string, clock: ReturnType<typeof requestClock>) {
  const now = new Date();
  const date = clock.day(now);
  const [note] = await db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, userId), eq(dayNotesTable.date, date)));
  const mood = note?.emotionalState ?? null, sleep = note?.sleepQuality ?? null;
  const [insight, patterns] = await Promise.all([moodInsight(userId, clock, now, mood, sleep), todaysPatterns(userId, clock, now)]);
  return { date, mood, sleep, insight, patterns };
}

router.get("/check-in", async (req, res): Promise<void> => {
  res.json(await checkIn(currentUser(res), requestClock(req)));
});

/** Saves today's mood or sleep into today's day note, keeping everything else in it. */
router.post("/check-in", async (req, res): Promise<void> => {
  const parsed = CheckInBody.safeParse(req.body);
  if (!parsed.success || (parsed.data.mood === undefined && parsed.data.sleep === undefined)) {
    res.status(400).json({ error: "Send mood, sleep or both." });
    return;
  }
  const userId = currentUser(res);
  const clock = requestClock(req);
  const date = clock.day(new Date());
  const change = {
    ...(parsed.data.mood !== undefined && { emotionalState: parsed.data.mood }),
    ...(parsed.data.sleep !== undefined && { sleepQuality: parsed.data.sleep }),
    updatedAt: new Date(),
  };
  await db.insert(dayNotesTable).values({ userId, date, ...change })
    .onConflictDoUpdate({ target: [dayNotesTable.userId, dayNotesTable.date], set: change });
  res.json(await checkIn(userId, clock));
});

export default router;
