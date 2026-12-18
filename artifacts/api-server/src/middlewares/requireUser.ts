import { getAuth } from "@clerk/express";
import type { RequestHandler, Response } from "express";

/** Rejects requests without a signed-in user. Every route that touches user data sits behind this. */
export const requireUser: RequestHandler = (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Please sign in" });
    return;
  }
  res.locals.userId = userId;
  res.set("Cache-Control", "private, no-store");
  next();
};

/** The signed-in user's ID. Throws rather than ever running a query without an owner. */
export function currentUser(res: Response): string {
  const id: unknown = res.locals.userId;
  if (typeof id !== "string" || !id) throw new Error("This route must be behind requireUser");
  return id;
}
