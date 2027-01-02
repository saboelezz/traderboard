import type { DayEntry } from "./calendar-days.ts";

/** GET a JSON endpoint. Throws on an error reply, so an expired login never reaches a page as data. */
export async function getJson(url: string, headers?: Record<string, string>) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
  return r.json();
}

/** A year's days as the calendar shows them. An example asks for them while the calendar's file is still on its way. */
export const yearOfDays = (year: number) => ({ queryKey: ["tba-calendar-year", year], queryFn: (): Promise<{ days: DayEntry[] }> => getJson(`/api/tba/calendar-year?year=${year}`) });

/** Sends JSON to an endpoint. Throws on an error reply. */
export async function sendJson(url: string, method: "POST" | "PUT" | "DELETE", body?: unknown) {
  const r = await fetch(url, { method, ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
}
