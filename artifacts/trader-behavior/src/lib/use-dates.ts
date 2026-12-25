import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearch } from "wouter";
import { DATE_KEYS, datesOf, isDay, named, type DateKey, type DateRange } from "./dates.ts";

/**
 * The dates chosen on one page are kept for the others while the site is open,
 * unless Settings says each page keeps its own.
 */
const KEY = "tb_dates", OWN = "tb_dates_own";
const watchers = new Set<() => void>();
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const read = (): DateRange | null => {
  try {
    const r = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return r && isDay(r.from) && isDay(r.to) && r.from <= r.to && (r.preset === "custom" || DATE_KEYS.includes(r.preset)) ? r : null;
  } catch { return null; }
};
let shared: DateRange | null = read();
/** What every page of results starts with, so a total is the same from page to page. Lists (Trades, Money In & Out) start with everything, and
 * Behavior with a year: with fewer trades most habits cannot be judged. */
export const START: DateKey = "last90";
/** Whether every page looks at the same dates. */
export const sameDates = (): boolean => { try { return localStorage.getItem(OWN) !== "1"; } catch { return true; } };
export function setSameDates(on: boolean): void {
  try { if (on) localStorage.removeItem(OWN); else localStorage.setItem(OWN, "1"); } catch { /* private mode */ }
  if (!on) rememberDates(null);
}
/** Tells the other pages about a choice. */
export function rememberDates(r: DateRange | null): void {
  shared = r && sameDates() ? r : null;
  try { if (shared) sessionStorage.setItem(KEY, JSON.stringify(shared)); else sessionStorage.removeItem(KEY); } catch { /* private mode */ }
  watchers.forEach(f => f());
}

/** Draws again at midnight, so "last 30 days" moves along on a page left open. */
function useNewDay() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const next = () => redraw(n => n + 1);
    window.addEventListener("tb:new-day", next);
    return () => window.removeEventListener("tb:new-day", next);
  }, []);
}
const current = (r: DateRange): DateRange => (r.preset === "custom" ? r : datesOf(r.preset));
/** The dates chosen on any page, or null when none were chosen yet. */
export function useSharedDates(): DateRange | null {
  const r = useSyncExternalStore(watch, () => shared);
  useNewDay();
  return r && current(r);
}

/** Dates a link asks for: ?from=&to= or ?range=all. */
function asked(search: string): DateRange | null {
  const q = new URLSearchParams(search), from = q.get("from"), to = q.get("to"), key = DATE_KEYS.find(k => k === q.get("range"));
  return isDay(from) && isDay(to) && from <= to ? named(from, to) : key ? datesOf(key) : null;
}

/**
 * A page's dates and how to change them: those its link asked for, else those chosen on another page, else the page's usual ones.
 * `alone` starts with the usual ones whatever was chosen elsewhere.
 */
export function useDates(usual: DateKey = START, alone = false): [DateRange, (r: DateRange) => void] {
  const others = useSharedDates(), search = useSearch();
  const [own, setOwn] = useState<DateRange | null>(() => asked(search) ?? (alone ? datesOf(usual) : null));
  // A link followed on the page itself.
  useEffect(() => { const r = asked(search); if (r) setOwn(r); }, [search]);
  const set = (r: DateRange) => { setOwn(sameDates() ? null : r); rememberDates(r); };
  return [current(own ?? others ?? datesOf(usual)), set];
}
