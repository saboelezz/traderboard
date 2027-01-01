import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import router from "./routes";
import { displayCurrency, installDisplayCurrency } from "./lib/display-currency";
import { logger } from "./lib/logger";
import { serveSite } from "./lib/site";
import { answerErrors, safeHeaders } from "./lib/safety";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";

const app: Express = express();
app.disable("x-powered-by");
app.use(safeHeaders);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

// The site and the API share one domain, so no other site may read responses.
app.use(cors({ origin: false }));
// Trade files are larger than any other request.
app.use("/api/trades/import", express.json({ limit: "6mb" }));
app.use("/api/metatrader/feed", express.json({ limit: "2mb" }));
app.use(express.json());

// Only the API asks who is signed in. The pages themselves must open even when the sign-in service
// has a problem; in the browser, Clerk's own code looks after the session.
app.use(
  "/api",
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

// Pages read trades in the customer's display currency (lib/display-currency.ts).
installDisplayCurrency();
app.use("/api", displayCurrency);
app.use("/api", router);
app.use("/api", (_req, res) => { res.status(404).json({ error: "Not found" }); });

// The website, when it is deployed together with the API (SITE_DIR, see Dockerfile).
if (process.env.SITE_DIR && !serveSite(app, process.env.SITE_DIR)) {
  logger.warn({ dir: process.env.SITE_DIR }, "SITE_DIR has no index.html; only the API is served");
}

app.use(answerErrors);

export default app;
