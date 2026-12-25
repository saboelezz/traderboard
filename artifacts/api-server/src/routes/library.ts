import { gzipSync } from "node:zlib";
import { Router, type IRouter } from "express";
import { clerkClient } from "@clerk/express";
import { currentUser } from "../middlewares/requireUser";
import { libraryStats, type Library } from "../lib/research-library";
import data from "../lib/research-library.json";
import { logger } from "../lib/logger";

const library = data as Library;

/** Open to everyone, signed in or not: the research library and its counts. */
export const publicLibraryRouter: IRouter = Router();

let packed: Buffer | null = null;
publicLibraryRouter.get("/library", (req, res) => {
  res.set("Cache-Control", "public, max-age=3600").vary("Accept-Encoding");
  if (!req.acceptsEncodings("gzip")) { res.json(library); return; }
  packed ??= gzipSync(JSON.stringify(library));
  res.set("Content-Encoding", "gzip").type("json").send(packed);
});

publicLibraryRouter.get("/library/stats", (_req, res) => {
  res.set("Cache-Control", "public, max-age=3600");
  const s = libraryStats(library);
  res.json({ built: s.built, total: s.total, core: s.core, withDoi: s.withDoi, crypto: s.crypto, streams: s.streams.map(x => ({ key: x.key, n: x.n })), kinds: s.kinds });
});

/**
 * Admins are listed on the server, never in the site: ADMIN_USER_IDS (sign-in ids) and
 * ADMIN_EMAILS (addresses of the sign-in account), both comma-separated.
 */
const list = (v: string | undefined) => (v ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
const known = new Map<string, { admin: boolean; until: number }>();

export async function isAdmin(userId: string): Promise<boolean> {
  if (list(process.env.ADMIN_USER_IDS).includes(userId.toLowerCase())) return true;
  const emails = list(process.env.ADMIN_EMAILS);
  if (emails.length === 0) return false;
  const hit = known.get(userId);
  if (hit && hit.until > Date.now()) return hit.admin;
  let admin = false;
  try {
    const user = await clerkClient.users.getUser(userId);
    // Only addresses the account has proved it owns.
    admin = user.emailAddresses.some(e => e.verification?.status === "verified" && emails.includes(e.emailAddress.toLowerCase()));
  } catch (err) {
    logger.warn({ err }, "could not read the account to check admin");
  }
  known.set(userId, { admin, until: Date.now() + 10 * 60_000 });
  return admin;
}

/** Behind requireUser. */
const router: IRouter = Router();

router.get("/admin/me", async (_req, res) => {
  res.json({ admin: await isAdmin(currentUser(res)) });
});

router.get("/admin/library", async (_req, res): Promise<void> => {
  if (!(await isAdmin(currentUser(res)))) { res.status(403).json({ error: "Admins only" }); return; }
  res.json(libraryStats(library));
});

export default router;
