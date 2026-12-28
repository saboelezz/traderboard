import { Router, type IRouter } from "express";
import healthRouter from "./health";
import importRouter from "./import";
import dataHealthRouter from "./data-health";
import accountRouter from "./account";
import feedbackRouter from "./feedback";
import newsRouter from "./news";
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
router.use(importRouter);
router.use(exchangeLinksRouter);
router.use(dataHealthRouter);
router.use(accountRouter);
router.use(feedbackRouter);
router.use(libraryRouter);
router.use(newsRouter);
router.use(moneyRouter);

export default router;
