import { Router, type IRouter } from "express";
import healthRouter from "./health";
import portfolioRouter from "./portfolio";
import tradesRouter from "./trades";
import positionsRouter from "./positions";
import insightsRouter from "./insights";
import exchangeRouter from "./exchange";
import settingsRouter from "./settings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(portfolioRouter);
router.use(tradesRouter);
router.use(positionsRouter);
router.use(insightsRouter);
router.use(exchangeRouter);
router.use(settingsRouter);

export default router;
