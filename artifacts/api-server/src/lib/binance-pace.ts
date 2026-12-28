/**
 * Binance counts every request from this server's address together, whichever customer it is for, and blocks the
 * address (2 minutes up to 3 days) when it keeps asking after "too many requests". Each answer says how much of
 * the minute is used, so everyone who asks waits here for the next minute, or for as long as Binance says.
 */
const LIMIT: Record<string, number> = { "api.binance.com": 6000, "fapi.binance.com": 2400, "dapi.binance.com": 2400 };
/** Stop at this share: some requests are on their way already. */
const SHARE = 0.8, MINUTE = 60_000;
/** A longer rest is answered with "not now" instead of a page that keeps waiting. */
const LONGEST_WAIT = 65_000;
/** By host and first part of the path: /api and /sapi are counted apart. */
const restUntil = new Map<string, number>();

const place = (url: string) => { const u = new URL(url); return `${u.host}/${u.pathname.split("/")[1]}`; };
export const restLeft = (url: string): number => Math.max(0, (restUntil.get(place(url)) ?? 0) - Date.now());

/** Waits until this address may be asked again. False when that takes too long. */
export async function takeTurn(url: string): Promise<boolean> {
  for (let left = restLeft(url); left; left = restLeft(url)) {
    if (left > LONGEST_WAIT) return false;
    await new Promise(r => setTimeout(r, left));
  }
  return true;
}

export function noteAnswer(url: string, resp: Response, sentAt: number): void {
  const limit = LIMIT[new URL(url).host], at = place(url);
  if (!limit) return;
  let until = Number(resp.headers.get("x-mbx-used-weight-1m")) >= limit * SHARE ? (Math.floor(sentAt / MINUTE) + 1) * MINUTE + 1000 : 0;
  if (resp.status === 429 || resp.status === 418) until = Date.now() + (Number(resp.headers.get("retry-after")) || 60) * 1000;
  if (until > (restUntil.get(at) ?? 0)) restUntil.set(at, until);
}
