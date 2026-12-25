import type { LinkHistory } from "@workspace/db";
import { YEAR, type FuturesKind } from "./binance-history.ts";

/** Which yearly history file to ask Binance for next (lib/exchange-older.ts does the asking). */
/** When each futures market opened: there is nothing older to ask for. */
export const OPENED: Record<FuturesKind, number> = { usdm: Date.UTC(2019, 8, 1), coinm: Date.UTC(2020, 7, 1) };
const TRIES = 3;

export type File = NonNullable<NonNullable<LinkHistory["files"]>[FuturesKind]>[number];
/** The next year to ask for, going back to the day the market opened. An empty year doesn't end it. */
export function nextYear(files: Pick<File, "to">[], newest: number, opened: number): { from: number; to: number } | null {
  if (files.some(f => !f.to)) return null; // this key can't ask for them at all
  const to = newest - files.length * (YEAR + 1);
  return to <= opened ? null : { from: Math.max(to - YEAR, opened), to };
}

const month = (t: number) => new Date(t).toISOString().slice(0, 7);
export const mayRetry = (f: File) => f.state === "refused" && !!f.to && (f.tries ?? 1) < TRIES;
/** Binance refused a file this month, so nothing more is asked before the next one. */
export const paused = (files: File[], now: number) => files.some(f => mayRetry(f) && !!f.at && month(Date.parse(f.at)) === month(now));
/** A refused file that may be asked for again. */
export const retry = (files: File[], now: number) => (paused(files, now) ? undefined : files.find(mayRetry));
/** Whether the ledger of the same year has a trade in it: "unread" while that is not known yet. */
export function traded(ledger: File[] | undefined, i: number): boolean | "unread" {
  const f = ledger?.[i];
  if (!f) return ledger?.some(x => !x.to) ? true : "unread";
  return f.state === "asked" ? "unread" : f.state === "refused" ? true : (f.trades ?? 1) > 0;
}
