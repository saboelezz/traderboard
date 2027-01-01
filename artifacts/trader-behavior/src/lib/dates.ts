import { say, when } from "./say.ts";

/**
 * The dates a page looks at, chosen the same way everywhere (components/DateChooser.tsx).
 * lib/use-dates.ts keeps the choice from page to page.
 */
const NAMES = {
  today: "Today", yesterday: "Yesterday", last7: "Last 7 days", last30: "Last 30 days", last90: "Last 90 days", last365: "Last 12 months",
  week: "This week", lastWeek: "Last week", month: "This month", lastMonth: "Last month", quarter: "This quarter", lastQuarter: "Last quarter", year: "This year", lastYear: "Last year",
  all: "All time",
} as const;
export type DateKey = keyof typeof NAMES;
/** `preset` moves along with the calendar; "custom" dates stay where they are. */
export interface DateRange { from: string; to: string; preset: DateKey | "custom" }
export const DATE_KEYS = Object.keys(NAMES) as DateKey[];
export const dateKeyName = (k: DateKey): string => say(NAMES[k]);

/** Days are plain "2026-12-24" and are moved in UTC, so a clock change never adds or drops one. */
const ms = (day: string) => Date.parse(day + "T00:00:00Z");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(ms(day) + n * 86_400_000);
export const dayCount = (r: { from: string; to: string }) => Math.round((ms(r.to) - ms(r.from)) / 86_400_000) + 1;
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** "2026-12-30T09:05", as a field for a date and a time wants it. */
export const localMinute = (d: Date) => `${localDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
export const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(ms(d)) && iso(ms(d)) === d;
export const FIRST_DAY = "2000-01-01";

type Unit = "week" | "month" | "quarter" | "year";
/** First day of the week (Sunday, as on the whole site), month, quarter or year of a day, `n` of them later. */
export function startOf(unit: Unit, day: string, n = 0): string {
  if (unit === "week") return addDays(day, 7 * n - new Date(ms(day)).getUTCDay());
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)) - 1;
  if (unit === "month") return iso(Date.UTC(y, m + n, 1));
  if (unit === "quarter") return iso(Date.UTC(y, Math.floor(m / 3) * 3 + 3 * n, 1));
  return iso(Date.UTC(y + n, 0, 1));
}

export function datesOf(key: DateKey, today = localDay()): DateRange {
  const at = (from: string, to = today): DateRange => ({ from, to, preset: key });
  const last = (unit: Unit) => at(startOf(unit, today, -1), addDays(startOf(unit, today), -1));
  switch (key) {
    case "today": return at(today);
    case "yesterday": return at(addDays(today, -1), addDays(today, -1));
    case "last7": return at(addDays(today, -6));
    case "last30": return at(addDays(today, -29));
    case "last90": return at(addDays(today, -89));
    case "last365": return at(addDays(today, -364));
    case "week": case "month": case "quarter": case "year": return at(startOf(key, today));
    case "lastWeek": return last("week");
    case "lastMonth": return last("month");
    case "lastQuarter": return last("quarter");
    case "lastYear": return last("year");
    case "all": return at(FIRST_DAY);
  }
}

const UNIT: Partial<Record<DateKey, Unit>> = { week: "week", lastWeek: "week", month: "month", lastMonth: "month", quarter: "quarter", lastQuarter: "quarter", year: "year", lastYear: "year" };
/** The calendar period these dates are, if they are a whole one or one still running. */
function unitOf(r: DateRange, today: string): Unit | null {
  if (r.preset !== "custom") return UNIT[r.preset] ?? null;
  return (["month", "quarter", "year", "week"] as const).find(u => r.from === startOf(u, r.from) && r.to === addDays(startOf(u, r.from, 1), -1) && r.to <= today) ?? null;
}

/** Dates as the choice they match, so "1 – 31 October" picked by hand in November is "Last month". */
export function named(from: string, to: string, today = localDay()): DateRange {
  const order: DateKey[] = ["all", "month", "lastMonth", "week", "lastWeek", "quarter", "lastQuarter", "year", "lastYear", "today", "yesterday", "last7", "last30", "last90", "last365"];
  const key = order.find(k => { const d = datesOf(k, today); return d.from === from && d.to === to; });
  return { from, to, preset: key ?? "custom" };
}

/** The period before or after: the month before a month, else as many days. None after today, and none around "all time". */
export function step(r: DateRange, by: 1 | -1, today = localDay()): DateRange | null {
  if (r.preset === "all") return null;
  const unit = unitOf(r, today), n = dayCount(r);
  const from = unit ? startOf(unit, r.from, by) : addDays(r.from, by * n);
  const to = unit ? addDays(startOf(unit, r.from, by + 1), -1) : addDays(r.to, by * n);
  if (from > today || from < FIRST_DAY) return null;
  const end = to > today ? today : to;
  const key = unit && DATE_KEYS.find(k => UNIT[k] === unit && datesOf(k, today).from === from && datesOf(k, today).to === end);
  return key ? datesOf(key, today) : { from, to: end, preset: "custom" };
}

/**
 * The same kind of dates, moved to where `day` is: for a page with no trades in its own dates. A week stays a week and a month a month;
 * whole months stay whole ones, and any other dates end on that day.
 */
export function around(r: { from: string; to: string }, day: string, today = localDay()): DateRange {
  const n = dayCount(r), whole = (unit: Unit, back = 0) => { const end = addDays(startOf(unit, day, 1), -1); return named(startOf(unit, day, -back), end > today ? today : end, today); };
  if (n <= 7) return whole("week");
  if (n <= 31) return whole("month");
  if (r.from !== startOf("month", r.from)) return named(addDays(day, 1 - n), day, today);
  return whole("month", (Number(r.to.slice(0, 4)) - Number(r.from.slice(0, 4))) * 12 + Number(r.to.slice(5, 7)) - Number(r.from.slice(5, 7)));
}

/** Five dashboard cards, the first with `day` in it: months, else quarters, else years (`tile_range` in api-python/traderboard/periods.py). */
export function cardsUpTo(day: string, today = localDay()): string[] {
  const y = Number(day.slice(0, 4)), months = (Number(today.slice(0, 4)) - y) * 12 + Number(today.slice(5, 7)) - Number(day.slice(5, 7));
  const quarters = Math.floor((months + 2 - ((Number(today.slice(5, 7)) - 1) % 3)) / 3);
  const five = (id: (i: number) => string) => Array.from({ length: 5 }, (_, i) => id(i));
  const back = (unit: "month" | "quarter", last: string, n: number) => (n === 0 ? unit : n === 1 ? last : `${unit}-${n}`);
  if (months <= 8) return five(i => back("month", "lastMonth", months + i));
  if (quarters <= 8) return five(i => back("quarter", "lastQuarter", quarters + i));
  return five(i => `custom:${y - i}-01-01:${y - i}-12-31`);
}

const noon = (d: string) => d + "T12:00:00";
/** "Dec 1 – 24, 2026" */
export function daysText(r: { from: string; to: string }): string {
  const f = (d: string, o: Intl.DateTimeFormatOptions) => when(noon(d), o);
  if (r.from === r.to) return f(r.from, { dateStyle: "medium" });
  return r.from.slice(0, 4) === r.to.slice(0, 4) ? `${f(r.from, { month: "short", day: "numeric" })} – ${f(r.to, { dateStyle: "medium" })}` : `${f(r.from, { dateStyle: "medium" })} – ${f(r.to, { dateStyle: "medium" })}`;
}
/** What to call the dates: the choice, or "October 2026", "Q3 2026", "2025", or the days themselves. */
export function rangeName(r: DateRange, today = localDay()): string {
  if (r.preset !== "custom") return dateKeyName(r.preset);
  const unit = unitOf(r, today), year = r.from.slice(0, 4);
  if (unit === "month") return when(noon(r.from), { month: "long", year: "numeric" });
  if (unit === "quarter") return say("Q{q} {year}", { q: Math.floor((Number(r.from.slice(5, 7)) - 1) / 3) + 1, year });
  return unit === "year" ? year : daysText(r);
}

export const datesQuery = (r: DateRange): string => `from=${r.from}&to=${r.to}`;
