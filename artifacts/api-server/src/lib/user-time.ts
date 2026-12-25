import type { Request } from "express";

/**
 * Days, months and hours in the customer's own time zone.
 *
 * The site stores the browser's zone in the `tb_tz` cookie, so every API request carries it.
 * Trades are stored as exact moments; only grouping and date ranges depend on the zone.
 */

export const ZONE_COOKIE = "tb_tz";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    formatters.set(zone, f);
  }
  return f;
}

export function isZone(zone: string): boolean {
  if (!/^[A-Za-z0-9_+\-/]{1,64}$/.test(zone)) return false;
  try {
    formatter(zone);
    return true;
  } catch {
    return false;
  }
}

/** Minutes the zone is ahead of UTC at this moment. */
function offsetMinutes(ms: number, zone: string): number {
  const p: Record<string, number> = {};
  for (const { type, value } of formatter(zone).formatToParts(new Date(ms))) {
    if (type !== "literal") p[type] = Number(value);
  }
  const local = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((local - Math.floor(ms / 1000) * 1000) / 60_000);
}

/** A wall-clock time (given as if it were UTC) in a zone, or at a fixed offset in minutes. */
export function wallToUtc(wallMs: number, zone: string | number): number {
  if (typeof zone === "number") return wallMs - zone * 60_000;
  const guess = wallMs - offsetMinutes(wallMs, zone) * 60_000;
  return wallMs - offsetMinutes(guess, zone) * 60_000;
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export interface Clock {
  zone: string;
  /** YYYY-MM-DD of this moment for the customer. */
  day(d: Date): string;
  hour(d: Date): number;
  /** 0 = Sunday. */
  weekday(d: Date): number;
  /** The Sunday that starts this moment's week. */
  weekStart(d: Date): string;
  /** First moment of a day. */
  startOfDay(day: string): Date;
  /** First moment after a day. Use with "less than", so midnight belongs to one day only. */
  endOfDay(day: string): Date;
}

export function clockFor(zone: string): Clock {
  const local = (d: Date) => new Date(d.getTime() + offsetMinutes(d.getTime(), zone) * 60_000);
  const midnight = (day: string, plusDays: number) =>
    new Date(wallToUtc(Date.parse(day + "T00:00:00Z") + plusDays * 86_400_000, zone));
  return {
    zone,
    day: d => iso(local(d).getTime()),
    hour: d => local(d).getUTCHours(),
    weekday: d => local(d).getUTCDay(),
    weekStart: d => {
      const l = local(d);
      return iso(l.getTime() - l.getUTCDay() * 86_400_000);
    },
    startOfDay: day => midnight(day, 0),
    endOfDay: day => midnight(day, 1),
  };
}

export function requestZone(req: Request): string {
  const raw = (req.headers.cookie ?? "").split(/;\s*/).find(c => c.startsWith(ZONE_COOKIE + "="));
  if (!raw) return "UTC";
  try {
    const zone = decodeURIComponent(raw.slice(ZONE_COOKIE.length + 1));
    return isZone(zone) ? zone : "UTC";
  } catch {
    return "UTC";
  }
}

export const requestClock = (req: Request): Clock => clockFor(requestZone(req));

const validDay = (v: unknown): v is string =>
  typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v)) && iso(Date.parse(v)) === v;

/**
 * Reads ?from=&to=, or the dates given (a form sends them in its body; Express does not allow changing
 * req.query). `end` is exclusive. Returns null when a date is malformed.
 */
export function requestRange(req: Pick<Request, "query">, clock: Clock, dates: { from?: unknown; to?: unknown } = req.query): { start: Date | null; end: Date | null } | null {
  const { from, to } = dates;
  if ((from && !validDay(from)) || (to && !validDay(to))) return null;
  return {
    start: validDay(from) ? clock.startOfDay(from) : null,
    end: validDay(to) ? clock.endOfDay(to) : null,
  };
}

/** First moment of the customer's current month, quarter or year. */
export function startOfPeriod(clock: Clock, period: string, now = new Date()): Date {
  const [year, month] = clock.day(now).split("-");
  const quarter = String(Math.floor((Number(month) - 1) / 3) * 3 + 1).padStart(2, "0");
  if (period === "all") return new Date(0);
  if (period === "year") return clock.startOfDay(`${year}-01-01`);
  return clock.startOfDay(`${year}-${period === "quarter" ? quarter : month}-01`);
}
