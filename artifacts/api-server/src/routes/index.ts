import { Router, type IRouter } from "express";
import healthRouter from "./health";
import portfolioRouter from "./portfolio";
import tradesRouter from "./trades";
import importRouter from "./import";
import positionsRouter from "./positions";
import insightsRouter from "./insights";
import exchangeRouter from "./exchange";
import settingsRouter from "./settings";
import guideRouter from "./guide";
import reviewRouter from "./review";
import alertsRouter, { alertRunRouter } from "./alerts";
import accountRouter from "./account";
import riskRouter from "./risk";
import backtestRouter from "./backtest";
import diagnosticsRouter from "./diagnostics";
import tbaRouter from "./tba";
import { requireUser } from "../middlewares/requireUser";

const router: IRouter = Router();

router.use(healthRouter);
// Called by a scheduler with its own secret, not by a signed-in user.
router.use(alertRunRouter);

// Everything below needs a signed-in user.
router.use(requireUser);
router.use(portfolioRouter);
router.use(tradesRouter);
router.use(importRouter);
router.use(positionsRouter);
router.use(insightsRouter);
router.use(exchangeRouter);
router.use(settingsRouter);
router.use(guideRouter);
router.use(reviewRouter);
router.use(alertsRouter);
router.use(accountRouter);
router.use(riskRouter);
router.use(backtestRouter);
router.use(diagnosticsRouter);
router.use(tbaRouter);

export default router;
