import { Router, type IRouter } from "express";
import healthRouter from "./health";
import portfolioRouter from "./portfolio";
import importRouter from "./import";
import positionsRouter from "./positions";
import insightsRouter from "./insights";
import exchangeRouter from "./exchange";
import accountRouter from "./account";
import riskRouter from "./risk";
import feedbackRouter from "./feedback";
import tbaRouter from "./tba";
import moneyRouter from "./money";
import exchangeLinksRouter from "./exchange-links";
import libraryRouter, { publicLibraryRouter } from "./library";
import { requireUser } from "../middlewares/requireUser";
import { limit } from "../lib/limit";

const router: IRouter = Router();

router.use(healthRouter);
// The research library is public.
router.use(publicLibraryRouter);

// Everything below needs a signed-in user.
router.use(requireUser);
// Far above what a person clicking through the site needs.
router.use(limit(600, 60_000));
// Reading files and asking exchanges is the heaviest work.
router.post(["/trades/import", "/tba/import/exchange-api", "/exchange-links"], limit(40, 10 * 60_000));
router.use(portfolioRouter);
router.use(importRouter);
router.use(exchangeLinksRouter);
router.use(positionsRouter);
router.use(insightsRouter);
router.use(exchangeRouter);
router.use(accountRouter);
router.use(riskRouter);
router.use(feedbackRouter);
router.use(libraryRouter);
router.use(tbaRouter);
router.use(moneyRouter);

export default router;
