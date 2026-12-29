import { getAuth } from "@clerk/express";
import type { RequestHandler, Response } from "express";
import { and, eq, isNotNull } from "drizzle-orm";
import { accessTable, db } from "@workspace/db";
import { freshExample } from "../lib/example-account";
import { EXAMPLES, exampleAnswer } from "../lib/example-trades";

/** Everyone found to be in, so it is asked once. */
const inside = new Set<string>();
/** TraderBoard opens by invitation (api-python/traderboard/invites.py): signing up alone opens nothing. */
export async function isIn(userId: string): Promise<boolean> {
  if (inside.has(userId)) return true;
  const [row] = await db.select({ id: accessTable.userId }).from(accessTable).where(and(eq(accessTable.userId, userId), isNotNull(accessTable.letInAt)));
  if (row) inside.add(userId);
  return !!row;
}

/**
 * Rejects requests without a signed-in user. Every route that touches user data sits behind this.
 * A request for the example account reads that account only, whoever sends it, and can never write.
 */
export const requireUser: RequestHandler = async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  const example = exampleAnswer(req.headers["x-example"], req.method, req.path);
  if (example === "yes") {
    res.locals.userId = EXAMPLES[req.headers["x-example"] as string];
    await freshExample(res.locals.userId);
    next();
    return;
  }
  if (example !== "no") {
    res.status(403).json({ error: example === "read_only" ? "The example account can't be changed" : "Not part of the example account" });
    return;
  }
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Please sign in" });
    return;
  }
  // Someone still waiting can leave again, with everything about them.
  if (!(req.method === "DELETE" && req.path === "/account") && !(await isIn(userId))) {
    res.status(403).json({ error: "Your place isn't ready yet", code: "waiting" });
    return;
  }
  res.locals.userId = userId;
  next();
};

/** The signed-in user's ID. Throws rather than ever running a query without an owner. */
export function currentUser(res: Response): string {
  const id: unknown = res.locals.userId;
  if (typeof id !== "string" || !id) throw new Error("This route must be behind requireUser");
  return id;
}
