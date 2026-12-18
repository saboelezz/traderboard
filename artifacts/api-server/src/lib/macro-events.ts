/**
 * Published dates of the US releases that move crypto markets.
 *
 * Only official dates belong here; nothing is calculated or estimated. Add the next year when
 * the agencies publish it (usually in the second half of the year before).
 *
 * Checked 16 December 2026 against:
 *   https://www.bls.gov/schedule/news_release/empsit.htm, cpi.htm and ppi.htm
 *   https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm (tentative dates)
 */
const RELEASES = [
  {
    event: "US Non-Farm Payrolls", impact: "high",
    dates: ["2026-12-04", "2027-01-08", "2027-02-05", "2027-03-05", "2027-04-02", "2027-05-07", "2027-06-04",
      "2027-07-02", "2027-08-06", "2027-09-03", "2027-10-08", "2027-11-05", "2027-12-03"],
  },
  {
    event: "US CPI Release", impact: "high",
    dates: ["2026-12-10", "2027-01-13", "2027-02-11", "2027-03-10", "2027-04-13", "2027-05-12", "2027-06-10",
      "2027-07-14", "2027-08-11", "2027-09-14", "2027-10-14", "2027-11-10", "2027-12-10"],
  },
  {
    event: "US PPI Release", impact: "medium",
    dates: ["2026-12-15", "2027-01-14", "2027-02-12", "2027-03-12", "2027-04-14", "2027-05-13", "2027-06-11",
      "2027-07-15", "2027-08-10", "2027-09-10", "2027-10-15", "2027-11-12", "2027-12-15"],
  },
  {
    // The second day of each meeting, when the decision is announced.
    event: "FOMC Rate Decision", impact: "high",
    dates: ["2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-11-17", "2028-01-26"],
  },
] as const;

export interface MacroEvent { date: string; event: string; impact: "high" | "medium" | "low" }

/** Events from today (US date) to `days` ahead, soonest first. */
export function upcomingEvents(now: Date, days: number): MacroEvent[] {
  const usDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);
  const from = usDay(now), to = usDay(new Date(now.getTime() + days * 86_400_000));
  return RELEASES
    .flatMap(r => r.dates.map(date => ({ date, event: r.event, impact: r.impact })))
    .filter(e => e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
}
