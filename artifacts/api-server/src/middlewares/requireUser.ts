import { getAuth } from "@clerk/express";
import type { RequestHandler, Response } from "express";
import { freshExample } from "../lib/example-account";
import { EXAMPLES, exampleAnswer } from "../lib/example-trades";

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
  res.locals.userId = userId;
  next();
};

/** The signed-in user's ID. Throws rather than ever running a query without an owner. */
export function currentUser(res: Response): string {
  const id: unknown = res.locals.userId;
  if (typeof id !== "string" || !id) throw new Error("This route must be behind requireUser");
  return id;
}
