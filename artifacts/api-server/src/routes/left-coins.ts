import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, tradesTable } from "@workspace/db";
import { currentUser } from "../middlewares/requireUser";
import { answerLeft } from "../lib/close-left";
import { dollarPrices } from "../lib/dollar-price";
import { requestClock } from "../lib/user-time";

const router: IRouter = Router();
const Body = z.union([
  z.object({ to: z.literal("mine") }),
  /** Dollars for one coin. Without it, the market's price of that day. */
  z.object({ to: z.enum(["sold", "sent"]), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d => !Number.isNaN(Date.parse(d))), price: z.number().finite().positive().nullish() }),
]);

/** PUT /api/trades/:id/left: what became of coins that were bought and are not in the account, in the customer's words (lib/close-left.ts). */
router.put("/trades/:id/left", async (req, res): Promise<void> => {
  const body = Body.safeParse(req.body), id = Number(req.params.id);
  if (!body.success || !Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) { res.status(400).json({ code: "failed" }); return; }
  const [t] = await db.select().from(tradesTable).where(and(eq(tradesTable.id, id), eq(tradesTable.userId, currentUser(res))));
  if (!t) { res.status(404).json({ code: "failed" }); return; }
  // Only coins bought on spot, from an exchange's own records, and not sold there.
  if (t.instrumentType !== "spot" || !t.sourceKey?.startsWith("fill:") || !(t.isOpen || t.sourceKey.endsWith(":left"))) { res.status(409).json({ code: "failed" }); return; }
  if (body.data.to === "mine") { res.json({ id: await answerLeft(t, { to: "mine" }) }); return; }
  const { to, day } = body.data, clock = requestClock(req), now = Date.now(), from = clock.startOfDay(day).getTime(), until = clock.endOfDay(day).getTime(), opened = t.timestamp.getTime();
  if (from > now) { res.status(400).json({ code: "future" }); return; }
  if (until <= opened + 1000) { res.status(400).json({ code: "before" }); return; }
  const at = Math.min(now, Math.max(opened + 1000, (from + until) / 2));
  let price = body.data.price ?? null;
  if (price === null) try { price = (await dollarPrices([{ coin: t.asset.toUpperCase(), time: at }], fetch, "1h"))(t.asset.toUpperCase(), at); } catch { /* asked for below */ }
  if (price === null) { res.status(400).json({ code: "no_price" }); return; }
  res.json({ id: await answerLeft(t, { to, at, price }) });
});

export default router;
