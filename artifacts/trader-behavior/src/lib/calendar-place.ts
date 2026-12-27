/** Which calendar was open last: kept on this device, so the page comes back the way it was left. */
export type View = "years" | "year" | "month";
/** `m` counts from 0. */
export interface Place { view: View; y: number; m: number }

// A new name since the calendar opens on the year (2026-12-27): a month kept before that was only where it used to start.
const STORE = "tb_calendar_place", VIEWS: readonly string[] = ["years", "year", "month"];
const whole = (n: unknown, low: number, high: number): n is number => Number.isInteger(n) && (n as number) >= low && (n as number) <= high;
const monthOf = (day: string) => ({ y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)) - 1 });
export const address = ({ view, y, m }: Place) => `/calendar?view=${view}&y=${y}&m=${m + 1}`;

/** The current month stays the current month: left on it in December, the page opens on January in January. */
export function read(kept: unknown, today: string): Place | null {
  const p = kept as (Place & { now?: boolean }) | null;
  if (!p || !VIEWS.includes(p.view)) return null;
  const now = monthOf(today);
  return p.now ? { view: p.view, ...now } : whole(p.y, 2009, now.y + 1) && whole(p.m, 0, 11) ? { view: p.view, y: p.y, m: p.m } : null;
}
export const kept = (p: Place, today: string) => { const now = monthOf(today); return { ...p, now: p.view === "years" || (p.y === now.y && (p.view === "year" || p.m === now.m)) }; };

export const leftAt = (today: string): Place | null => { try { return read(JSON.parse(localStorage.getItem(STORE) ?? "null"), today); } catch { return null; } };
export const leave = (p: Place, today: string): void => { try { localStorage.setItem(STORE, JSON.stringify(kept(p, today))); } catch { /* private mode */ } };
/** The calendar a day belongs to: the one it was opened from, else its month. */
export function backTo(day: string, left: Place | null): string {
  const own = monthOf(day);
  return address(left && (left.view === "years" || (left.view === "year" && left.y === own.y)) ? left : { view: "month", ...own });
}
