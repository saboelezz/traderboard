import type { Request } from "express";

/**
 * Stops one person or one script from using up the server for everyone else. Counts are kept in
 * memory: they start again when the server restarts, which is fine for this purpose.
 */
export function counter(max: number, windowMs: number, now: () => number = Date.now) {
  const seen = new Map<string, { n: number; until: number }>();
  /** 0 when allowed, otherwise the seconds to wait. */
  return (key: string): number => {
    const t = now();
    if (seen.size > 10_000) for (const [k, v] of seen) if (v.until <= t) seen.delete(k);
    const hit = seen.get(key);
    if (!hit || hit.until <= t) { seen.set(key, { n: 1, until: t + windowMs }); return 0; }
    hit.n++;
    return hit.n > max ? Math.ceil((hit.until - t) / 1000) : 0;
  };
}

/** The visitor's address behind the host's proxy. Good enough for limits, never for deciding who someone is. */
export function visitorAddress(req: Pick<Request, "headers" | "socket">): string {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.split(",")[0]?.trim();
  return one(req.headers["cf-connecting-ip"]) || one(req.headers["x-forwarded-for"]) || req.socket?.remoteAddress || "unknown";
}

/** Settings the live site can't run without, and those it runs poorly without. */
export function checkSettings(env: NodeJS.ProcessEnv = process.env): { missing: string[]; advice: string[] } {
  if (env.NODE_ENV !== "production") return { missing: [], advice: [] };
  const missing = ["DATABASE_URL", "CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"].filter(k => !env[k]?.trim());
  const advice: string[] = [];
  if (env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) advice.push("CLERK_PUBLISHABLE_KEY is a test key: use the live keys before inviting customers.");
  if (!env.CONTACT_EMAIL) advice.push("CONTACT_EMAIL is empty: the Contact page and the newsletter are closed, and messages don't reach your mailbox.");
  if (!env.ADMIN_EMAILS && !env.ADMIN_USER_IDS) advice.push("ADMIN_EMAILS is empty: nobody can read the customers' comments.");
  if (!env.SERVER_IPS) advice.push("SERVER_IPS is empty: Binance customers may be shown an incomplete address list.");
  return { missing, advice };
}
