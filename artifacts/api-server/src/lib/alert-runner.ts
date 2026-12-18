import { and, desc, eq, gte, inArray, isNotNull, or } from "drizzle-orm";
import { db, alertLogTable, alertSettingsTable, dayNotesTable, pushDevicesTable, settingsTable, tradesTable } from "@workspace/db";
import { clockFor, type Clock } from "./user-time";
import { isSettled, netPnl } from "./trade-result";
import {
  asLang, checkInMessage, compareDays, dueKinds, importMessage, localNow, patternFacts, patternMessage,
  type AlertKind, type AlertMessage, type AlertPlan, type FactTrade, type Lang,
} from "./alert-messages";
import { sendPush, type Vapid } from "./web-push";
import { logger } from "./logger";

const DAY_MS = 86_400_000;

export function planOf(row: typeof alertSettingsTable.$inferSelect | undefined): AlertPlan {
  return {
    checkIn: { time: row?.checkInTime ?? null, days: row?.checkInDays ?? 127 },
    pattern: { time: row?.patternTime ?? null, days: row?.patternDays ?? 127 },
    importReminder: { time: row?.importTime ?? null, days: row?.importDays ?? 64 },
  };
}

/** The trader's finished and open trades of the last `days` days, as the alert facts read them. */
export async function factTrades(userId: string, now: Date, days = 90): Promise<FactTrade[]> {
  const rows = await db.select().from(tradesTable)
    .where(and(eq(tradesTable.userId, userId), gte(tradesTable.timestamp, new Date(now.getTime() - days * DAY_MS))))
    .orderBy(tradesTable.timestamp);
  return rows.map(t => ({
    openedAt: t.timestamp, closedAt: t.closedAt, notional: Math.abs(t.entryPrice * t.positionSize),
    net: isSettled(t) ? netPnl(t) : null, fees: t.fees, gross: isSettled(t) ? t.realizedPnl : null,
  }));
}

/** This morning's pattern facts for one trader. */
export async function todaysPatterns(userId: string, clock: Clock, now: Date) {
  const today = clock.day(now);
  return patternFacts(await factTrades(userId, now), clock, today, clock.weekday(now));
}

/** How days with this mood and this sleep went, against the trader's other noted trading days (last 180 days). */
export async function moodInsight(userId: string, clock: Clock, now: Date, mood: string | null, sleep: string | null) {
  const since = clock.day(new Date(now.getTime() - 180 * DAY_MS));
  const [notes, trades] = await Promise.all([
    db.select().from(dayNotesTable).where(and(eq(dayNotesTable.userId, userId), gte(dayNotesTable.date, since),
      or(isNotNull(dayNotesTable.emotionalState), isNotNull(dayNotesTable.sleepQuality)))),
    factTrades(userId, now, 181),
  ]);
  const dayNet = new Map<string, number>();
  for (const t of trades) if (t.net != null) dayNet.set(clock.day(t.openedAt), (dayNet.get(clock.day(t.openedAt)) ?? 0) + t.net);
  // Today is still going: only finished days count.
  const today = clock.day(now);
  const days = notes.filter(n => n.date < today && dayNet.has(n.date))
    .map(n => ({ mood: n.emotionalState, sleep: n.sleepQuality, net: dayNet.get(n.date)! }));
  return { mood: compareDays(days, "mood", mood), sleep: compareDays(days, "sleep", sleep), notedDays: days.length };
}

export async function messageFor(kind: AlertKind, userId: string, lang: Lang, clock: Clock, now: Date): Promise<AlertMessage | null> {
  if (kind === "check_in") return checkInMessage(lang);
  if (kind === "pattern") return patternMessage(lang, await todaysPatterns(userId, clock, now));
  const [last] = await db.select({ at: tradesTable.createdAt }).from(tradesTable)
    .where(eq(tradesTable.userId, userId)).orderBy(desc(tradesTable.createdAt)).limit(1);
  return importMessage(lang, last?.at ?? null, now);
}

/** Sends to every device of a trader, forgetting devices whose browser has unsubscribed. */
export async function sendToUser(userId: string, message: AlertMessage, vapid: Vapid) {
  const devices = await db.select().from(pushDevicesTable).where(eq(pushDevicesTable.userId, userId));
  const results = await Promise.all(devices.map(async d => [d, await sendPush(d, message, vapid)] as const));
  const gone = results.filter(([, r]) => r === "gone").map(([d]) => d.id);
  const sent = results.filter(([, r]) => r === "sent").map(([d]) => d.id);
  if (gone.length) await db.delete(pushDevicesTable).where(inArray(pushDevicesTable.id, gone));
  if (sent.length) await db.update(pushDevicesTable).set({ lastSentAt: new Date() }).where(inArray(pushDevicesTable.id, sent));
  return { devices: devices.length, sent: sent.length, gone: gone.length, failed: results.length - sent.length - gone.length };
}

/**
 * Sends every alert that is due now. Safe to call often and from more than one server:
 * each alert is claimed in alert_log before it is sent.
 */
export async function runDueAlerts(vapid: Vapid, now = new Date()) {
  const rows = await db.select().from(alertSettingsTable).where(or(
    isNotNull(alertSettingsTable.checkInTime), isNotNull(alertSettingsTable.patternTime), isNotNull(alertSettingsTable.importTime),
  ));
  const summary = { checked: rows.length, sent: 0, skipped: 0 };
  for (const row of rows) {
    const kinds = dueKinds(planOf(row), row.timeZone, now);
    if (!kinds.length) continue;
    const [settings] = await db.select({ language: settingsTable.language }).from(settingsTable).where(eq(settingsTable.userId, row.userId));
    const lang = asLang(settings?.language);
    const clock = clockFor(row.timeZone);
    const date = localNow(row.timeZone, now).date;
    for (const kind of kinds) {
      const [claimed] = await db.insert(alertLogTable).values({ userId: row.userId, kind, localDate: date })
        .onConflictDoNothing().returning({ id: alertLogTable.id });
      if (!claimed) continue;
      try {
        const message = await messageFor(kind, row.userId, lang, clock, now);
        if (!message) {
          await db.update(alertLogTable).set({ delivered: -1 }).where(eq(alertLogTable.id, claimed.id));
          summary.skipped++;
          continue;
        }
        const r = await sendToUser(row.userId, message, vapid);
        await db.update(alertLogTable).set({ delivered: r.sent }).where(eq(alertLogTable.id, claimed.id));
        summary.sent += r.sent;
      } catch (err) {
        logger.error({ err, kind }, "Alert could not be sent");
      }
    }
  }
  return summary;
}

let timer: NodeJS.Timeout | null = null;

/** Checks for due alerts every minute while this server is awake. */
export function startAlertTimer(vapid: Vapid) {
  if (timer) return;
  const tick = () => runDueAlerts(vapid).catch(err => logger.error({ err }, "Alert check failed"));
  timer = setInterval(tick, 60_000);
  timer.unref();
  void tick();
}
