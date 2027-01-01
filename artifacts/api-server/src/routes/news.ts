import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { and, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { currentUser } from "../middlewares/requireUser";
import { readNews } from "../lib/news";

const router: IRouter = Router();

const newsLang = z.enum(["en", "ar", "tr", "es", "zh", "ru", "ko", "fr", "pt"]).catch("en");

router.get("/tba/news", async (req, res): Promise<void> => {
  const lang = newsLang.parse(req.query["lang"]);
  const recentTrades = await db
    .select({ asset: tradesTable.asset, symbol: tradesTable.symbol })
    .from(tradesTable)
    .where(and(eq(tradesTable.userId, currentUser(res)), gte(tradesTable.timestamp, new Date(Date.now() - 90 * 86400000))))
    .catch(() => []);
  const activeAssets = [...new Set(recentTrades.map(t => (t.asset ?? t.symbol ?? "").toUpperCase().replace(/USDT$|USD$|BUSD$|PERP$/i, "")).filter(Boolean))];
  const { articles, ...about } = await readNews(lang, activeAssets);
  if (articles.length === 0) { res.status(502).json({ error: "No news source answered" }); return; }
  res.json({ articles, ...about, activeAssets, now: Date.now() });
});

export default router;

