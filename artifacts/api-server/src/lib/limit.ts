import type { RequestHandler, Response } from "express";
import { EXAMPLE_USER } from "./example-account";
import { counter, visitorAddress } from "./guards";

/** Behind requireUser: counts per account. Everyone shares the example account, so there it counts per address. */
export function limit(max: number, windowMs: number): RequestHandler {
  const count = counter(max, windowMs);
  return (req, res: Response, next) => {
    const user = res.locals.userId as string | undefined;
    const wait = count(!user || user === EXAMPLE_USER ? visitorAddress(req) : user);
    if (!wait) { next(); return; }
    res.set("Retry-After", String(wait)).status(429).json({ error: "Too many requests. Please try again shortly.", code: "too_many" });
  };
}
